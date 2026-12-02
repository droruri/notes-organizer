import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('a reload shows the saved notes while /me is still pending', async ({ page }) => {
  // Watch every document load for the loading text, so a flash before the notes is caught too.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('מתחבר…')) {
        document.documentElement.dataset.sawLoading = 'true';
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  // Let the persister flush the notes to IndexedDB before reloading.
  await page.waitForTimeout(1500);

  await page.route('**/me', async (route) => {
    await new Promise((r) => setTimeout(r, 30_000));
    await route.continue().catch(() => undefined);
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible({
    timeout: 1000,
  });
  await expect(page.getByText('מתחבר…')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-saw-loading', 'true');
});

test('a reload shows the saved notes while the saved categories are missing and /taxonomy is pending', async ({
  page,
}) => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('בודק את השרת')) {
        document.documentElement.dataset.sawChecking = 'true';
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  // Let the persister flush the notes and the query cache to IndexedDB.
  await page.waitForTimeout(1500);

  // Drop only the persisted taxonomy from the query cache; the notes live in their own store.
  const dropped = await page.evaluate(
    () =>
      new Promise<boolean>((resolve, reject) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const store = db.transaction('keyval', 'readwrite').objectStore('keyval');
          const read = store.get('notes-query-cache-v1');
          read.onerror = () => reject(read.error);
          read.onsuccess = () => {
            const saved = read.result as { clientState: { queries: { queryKey: unknown[] }[] } };
            const before = saved.clientState.queries.length;
            saved.clientState.queries = saved.clientState.queries.filter(
              (q) => q.queryKey[0] !== 'taxonomy',
            );
            const write = store.put(saved, 'notes-query-cache-v1');
            write.onerror = () => reject(write.error);
            write.onsuccess = () => resolve(saved.clientState.queries.length < before);
          };
        };
      }),
  );
  expect(dropped).toBe(true);

  await page.route('**/taxonomy', async (route) => {
    await new Promise((r) => setTimeout(r, 30_000));
    await route.continue().catch(() => undefined);
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible({
    timeout: 1000,
  });
  await expect(page.getByText('בודק את השרת…')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-saw-checking', 'true');
});
