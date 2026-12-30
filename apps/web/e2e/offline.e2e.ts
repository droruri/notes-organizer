import { expect, test, type Locator } from '@playwright/test';
import { unique, noteCards } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test('a note added offline from a cold start is queued, then sent on reconnect', async ({
  page,
}) => {
  const body = unique('offline e2e note');
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();

  // Cut the API (the dev server still serves the shell), then cold-start the screen.
  const cut = (route: import('@playwright/test').Route) => route.abort('internetdisconnected');
  // Every API request is cut: a request the server still answered would end the offline window.
  const apiOnly = (url: URL) => url.origin !== new URL(page.url()).origin;
  await page.route(apiOnly, cut);
  await page.reload();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /אין חיבור|השרת לא עונה/ })
      .first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'פתק חדש' }).click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();

  // Back online: reload with the API reachable; the outbox dialog offers the note.
  await page.unroute(apiOnly, cut);
  await page.reload();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByText(body).click();
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  // The dialog renders only while the outbox has entries, so it closing means the send worked.
  await expect(page.getByRole('dialog')).toBeHidden();
  // The sent note opens in its review; saving it lands on the list.
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(noteCards(page, body)).toBeVisible();
});

test('saved notes show offline after a reload, with the waiting section', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  const countText = page.getByText(/^(\d+ פתקים|פתק אחד)$/).first();
  const count = await countText.textContent();
  // Let the persister flush to IndexedDB, then go offline and cold-start.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open('keyval-store');
            open.onerror = () => resolve(false);
            open.onsuccess = () => {
              const db = open.result;
              if (!db.objectStoreNames.contains('keyval')) {
                db.close();
                resolve(false);
                return;
              }
              const get = db
                .transaction('keyval', 'readonly')
                .objectStore('keyval')
                .get('notes-query-cache-v1');
              get.onerror = () => {
                db.close();
                resolve(false);
              };
              get.onsuccess = () => {
                db.close();
                resolve(JSON.stringify(get.result ?? '').includes('"workspaces"'));
              };
            };
          }),
      ),
    )
    .toBe(true);
  // The dev server has no service worker to serve the shell offline, so cut everything but it.
  await page.route(
    (url) => url.origin !== new URL(page.url()).origin,
    (route) => route.abort('internetdisconnected'),
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(countText).toHaveText(count ?? '');

  await page.getByRole('button', { name: 'פתק חדש' }).click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill('waiting e2e note');
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  await expect(page.getByText('ממתינים לשליחה (1)')).toBeVisible();
  await expect(page.getByText('waiting e2e note')).toBeVisible();

  // Back online: the list refetches from the API and the waiting section goes away.
  const refetch = page.waitForRequest(/\/notes\/changes(\?|$)/);
  await page.unrouteAll();
  // The browser never went offline (only requests were cut), so react-query needs the full
  // offline -> online transition to refetch.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
  });
  await refetch;
  await expect(page.getByText('ממתינים לשליחה (1)')).toBeHidden();
});

test('saved notes refresh by themselves once the API answers again', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await page.waitForTimeout(1500); // let the persister flush
  const cut = (route: import('@playwright/test').Route) => route.abort('internetdisconnected');
  const apiOnly = (url: URL) => url.origin !== new URL(page.url()).origin;
  await page.route(apiOnly, cut);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /אין חיבור|השרת לא עונה/ })
      .first(),
  ).toBeVisible();
  await page.unroute(apiOnly, cut);
  // No user action: the 30 s offline window ends and the failed queries refetch.
  await expect(page.getByRole('status').filter({ hasText: /אין חיבור|השרת לא עונה/ })).toHaveCount(
    0,
    { timeout: 35_000 },
  );
});

test('waiting notes can be deleted, undone and deleted all', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  const cut = (route: import('@playwright/test').Route) => route.abort('internetdisconnected');
  const apiOnly = (url: URL) => url.origin !== new URL(page.url()).origin;
  await page.route(apiOnly, cut);
  await page.reload();
  const first = unique('delete e2e one');
  const second = unique('delete e2e two');
  for (const body of [first, second]) {
    await page.getByRole('button', { name: 'פתק חדש' }).click();
    await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
    await page.getByRole('button', { name: 'הצע סיווג' }).click();
    await expect(page.getByText('נשמר במכשיר')).toBeVisible();
  }
  await expect(page.getByText('ממתינים לשליחה (2)')).toBeVisible();

  // Delete one, then undo: it is back.
  await page.getByRole('button', { name: /^מחיקת delete e2e one/ }).click();
  await expect(page.getByText('ממתינים לשליחה (1)')).toBeVisible();
  await page.getByRole('button', { name: 'ביטול' }).click();
  await expect(page.getByText('ממתינים לשליחה (2)')).toBeVisible();

  // Delete all, then reload online: nothing is left to offer.
  await page.getByRole('button', { name: 'מחיקת הכול' }).click();
  await expect(page.getByText('ממתינים לשליחה')).toBeHidden();
  await page.unroute(apiOnly, cut);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('on desktop the offline banner sits above the panes and the filter panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  const list = page.locator('[data-panes] > [data-slot="list"]');
  await expect(list).toBeVisible();
  const top = async (l: Locator) => (await l.boundingBox())?.y;
  await expect.poll(() => top(list)).toBe(0);

  await page.route(
    (url) => url.origin !== new URL(page.url()).origin,
    (route) => route.abort('internetdisconnected'),
  );
  await page.reload();
  const banner = page.locator('[data-docked-banner]');
  await expect(banner).toBeVisible();
  const box = await banner.boundingBox();
  const bottom = (box?.y ?? 0) + (box?.height ?? 0);
  expect(box?.y).toBe(0);
  expect(bottom).toBeGreaterThan(0);
  await expect.poll(() => top(list)).toBe(bottom);

  await page.getByRole('button', { name: /^סינון/ }).click();
  const panel = page.getByRole('dialog', { name: /סינון/ });
  await expect(panel).toBeVisible();
  await expect.poll(() => top(panel)).toBe(bottom);
});
