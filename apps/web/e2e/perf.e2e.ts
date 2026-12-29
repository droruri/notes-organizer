import { expect, test, type Page } from '@playwright/test';
import { signIn, noteCards, NOTE_CARDS } from './helpers';

// Interaction timings on ~300 notes (docs/performance.md § Interaction timings). Ceilings are about
// 3x the recorded baseline, so a slow runner does not flake but a real regression still fails.
test.use({ viewport: { width: 1280, height: 800 } });

const NOTE_COUNT = 300;
const NEEDLE = 'zqxvbnmkjh'; // 10 characters, in exactly one seeded note
const CEILING_MS = { list: 1100, lcp: 1000, search: 800, open: 120, add: 120 };

const apiUrl = `http://localhost:${process.env.E2E_API_PORT ?? '3000'}`;

/** Tops the dev user's notes up to NOTE_COUNT through the API; returns nothing, re-runnable. */
async function seedNotes(page: Page) {
  await page.evaluate(
    async ({ api, total, needle }) => {
      const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
      const token = key ? JSON.parse(localStorage.getItem(key) ?? '{}').access_token : '';
      const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
      const listed = await (await fetch(`${api}/notes`, { headers })).json();
      const notes: { body: string }[] = Array.isArray(listed) ? listed : (listed.notes ?? []);
      const have = notes.length;
      const today = new Date().toISOString().slice(0, 10);
      const make = async (i: number) => {
        const body =
          i === 0
            ? `פתק חיפוש ${needle}`
            : `פתק ביצועים ${i}: תיאור קצר של משימה מספר ${i} עם מעט טקסט`;
        const created = await fetch(`${api}/notes`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ body, clientId: crypto.randomUUID(), today, locale: 'he' }),
        });
        if (!created.ok) throw new Error(`seed POST /notes failed: ${created.status}`);
        const { note } = await created.json();
        if (typeof note?.id !== 'string') throw new Error('seed POST /notes: no note id');
        await fetch(`${api}/notes/${note.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ status: 'todo' }),
        });
      };
      const hasNeedle = notes.some((n) => n.body.includes(needle));
      const missing = Math.max(0, total - have);
      const ids = Array.from({ length: missing }, (_, i) => (hasNeedle ? i + 1 : i));
      for (let i = 0; i < ids.length; i += 10) {
        await Promise.all(ids.slice(i, i + 10).map((n) => make(n + (hasNeedle ? 1000 : 0))));
      }
    },
    { api: apiUrl, total: NOTE_COUNT, needle: NEEDLE },
  );
}

const report = (name: string, ms: number) => {
  test.info().annotations.push({ type: name, description: `${ms.toFixed(0)} ms` });
  console.log(`perf ${name}: ${ms.toFixed(0)} ms`);
};

test('interaction timings on ~300 notes', async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await seedNotes(page);

  // Notes list: navigation start → first card painted, and the LCP entry.
  await page.reload();
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length > 0, NOTE_CARDS, {
    polling: 'raf',
  });
  const list = await page.evaluate(() => performance.now());
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length >= 50, NOTE_CARDS);
  // Resolves with the last LCP entry's start time, or null if the browser reported none in the window.
  const lcp = await page.evaluate(
    () =>
      new Promise<number | null>((resolve) => {
        let last: number | null = null;
        new PerformanceObserver((l) => {
          last = l.getEntries().at(-1)?.startTime ?? last;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => resolve(last), 1000);
      }),
  );
  if (lcp === null) throw new Error('no largest-contentful-paint entry recorded');
  report('notes-list-first-card', list);
  report('notes-list-lcp', lcp);
  expect(list).toBeLessThan(CEILING_MS.list);
  expect(lcp).toBeLessThan(CEILING_MS.lcp);

  // Search: first keystroke → exactly one card shown. t0 is the keydown's own timestamp.
  const search = page.getByRole('combobox', { name: 'חיפוש בפתקים' });
  await page.evaluate(() => {
    document.addEventListener(
      'keydown',
      (e) => (document.documentElement.dataset.t0 = String(e.timeStamp)),
      {
        capture: true,
        once: true,
      },
    );
  });
  await search.pressSequentially(NEEDLE, { delay: 20 });
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, NOTE_CARDS, {
    polling: 'raf',
  });
  const searchMs = await page.evaluate(
    () => performance.now() - Number(document.documentElement.dataset.t0),
  );
  report('search-10-chars', searchMs);
  expect(searchMs).toBeLessThan(CEILING_MS.search);

  // Open a note: click → the detail pane shows the note's text.
  const card = noteCards(page).first();
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      (e) => (document.documentElement.dataset.t0 = String(e.timeStamp)),
      {
        capture: true,
        once: true,
      },
    );
  });
  await card.getByRole('button').first().click();
  await page.waitForFunction(
    (needle) => document.querySelector('[data-slot="detail"]')?.textContent?.includes(needle),
    NEEDLE,
    { polling: 'raf' },
  );
  const openMs = await page.evaluate(
    () => performance.now() - Number(document.documentElement.dataset.t0),
  );
  report('open-note', openMs);
  expect(openMs).toBeLessThan(CEILING_MS.open);

  // Add-note screen: click → the text field can take focus.
  await page.goto('/');
  await page.getByRole('heading', { name: 'כללי', exact: true }).waitFor();
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      (e) => (document.documentElement.dataset.t0 = String(e.timeStamp)),
      {
        capture: true,
        once: true,
      },
    );
  });
  await page.getByRole('button', { name: 'פתק חדש' }).first().click();
  await page.waitForFunction(
    () => {
      const field = document.querySelector<HTMLElement>('textarea');
      field?.focus();
      return !!field && document.activeElement === field;
    },
    null,
    { polling: 'raf' },
  );
  const addMs = await page.evaluate(
    () => performance.now() - Number(document.documentElement.dataset.t0),
  );
  report('add-note-focusable', addMs);
  expect(addMs).toBeLessThan(CEILING_MS.add);
});
