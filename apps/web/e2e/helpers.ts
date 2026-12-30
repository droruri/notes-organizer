import { expect, type Page } from '@playwright/test';

/** Signs in as the seeded dev user (supabase/seed.sql) and waits for the notes list. */
export async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
}

/** A body that is unique per run, so specs can share the dev user's database. */
export const unique = (label: string) =>
  `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/** Writes a text note and asks for a suggestion; leaves the page on the draft review. */
export async function composeNote(page: Page, body: string) {
  await page.getByRole('button', { name: 'פתק חדש' }).first().click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByRole('textbox', { name: 'טקסט' })).toHaveValue(body);
}

/** The note cards in `NoteList` (not the outbox's, not compact rows), by a hook that does not depend on styling. */
export const NOTE_CARDS = '[data-testid="note-list"] > li';

/** The note cards, optionally only those that contain `text`. */
export const noteCards = (page: Page, text?: string | RegExp) =>
  page.locator(NOTE_CARDS, text === undefined ? {} : { hasText: text });

/** Texts of the note cards, in the order shown. */
export const cardTexts = (page: Page) => noteCards(page).allInnerTexts();

/** Opens the form settings sheet from the app menu (#179) and returns its dialog. */
export async function openFormSettings(page: Page) {
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'הגדרות', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'הגדרות', exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens the More menu: the More tab below 1024px; on desktop the sidebar already shows its items. */
export async function openMenu(page: Page) {
  const tab = page.getByRole('button', { name: 'תפריט' });
  if (await tab.isVisible()) await tab.click();
}

/** Opens the workspaces sheet: the Workspaces tab below 1024px, the sidebar's heading above. */
export async function openWorkspaces(page: Page) {
  await page.getByRole('button', { name: 'מרחבי עבודה' }).click();
}

/**
 * Loads the editor and outbox chunks (lazy since #296) while the network is up. The dev server has
 * no service worker to precache them, and a dynamic import that fails offline stays failed.
 */
export async function loadOfflineChunks(page: Page) {
  await page.evaluate(
    (urls) => Promise.all(urls.map((url) => import(url))).then(() => undefined),
    ['/src/features/notes/NoteEditor.tsx', '/src/features/offline/OutboxDialog.tsx'],
  );
}

/** Calls the API as the signed-in page's user. */
export async function apiAs(page: Page) {
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    return String(JSON.parse(localStorage.getItem(key ?? '') ?? '{}').access_token);
  });
  const base = `http://localhost:${process.env.E2E_API_PORT || '3000'}`;
  return async (method: 'post' | 'patch' | 'delete', path: string, data?: object) => {
    const res = await page.request[method](`${base}${path}`, {
      headers: { authorization: `Bearer ${token}` },
      ...(data && { data }),
    });
    expect(res.ok(), `${method} ${path}: ${res.status()}`).toBeTruthy();
    return res.status() === 204 ? undefined : res.json();
  };
}

/** A category with three tags, for cards that overflow the two-tag limit. */
export async function seedCategory(api: Awaited<ReturnType<typeof apiAs>>, name: string) {
  const category = await api('post', '/categories', { name });
  const tagIds: string[] = [];
  for (const tag of ['alpha', 'beta', 'gamma']) {
    tagIds.push((await api('post', `/categories/${category.id}/tags`, { name: tag })).id);
  }
  return { id: String(category.id), tagIds };
}

/** Creates a note (the fake AI drafts it), submits it with `edit`, then moves it to `status`. */
export async function seedNote(
  api: Awaited<ReturnType<typeof apiAs>>,
  body: string,
  { status, ...edit }: { status?: 'in_progress' | 'done'; [field: string]: unknown },
): Promise<string> {
  const today = new Date().toLocaleDateString('en-CA');
  const { note } = await api('post', '/notes', {
    body,
    clientId: crypto.randomUUID(),
    today,
    locale: 'he',
  });
  try {
    await api('patch', `/notes/${note.id}`, {
      status: 'todo',
      newCategories: [],
      newTags: [],
      ...edit,
    });
    // A draft can only be submitted as `todo`.
    if (status) await api('patch', `/notes/${note.id}`, { status });
  } catch (error) {
    // Don't leave a half-seeded note behind in the shared test DB.
    await api('delete', `/notes/${note.id}`);
    throw error;
  }
  return String(note.id);
}
