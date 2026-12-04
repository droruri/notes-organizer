import { expect, test, type Page } from '@playwright/test';
import { unique } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

async function signInAndExpire(page: Page) {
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
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    if (!key) throw new Error('no stored session');
    const session = JSON.parse(localStorage.getItem(key) ?? '{}');
    session.expires_at = Math.floor(Date.now() / 1000) - 86_400;
    localStorage.setItem(key, JSON.stringify(session));
  });
}

test('an expired token with a hanging refresh still opens on the saved notes', async ({ page }) => {
  await signInAndExpire(page);
  await page.route('**/auth/v1/token*', () => new Promise(() => {}));
  await page.route(`**/localhost:${process.env.E2E_API_PORT ?? '3000'}/**`, async (route) => {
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

test('a failed refresh keeps the saved notes and the session', async ({ page }) => {
  test.setTimeout(90_000);
  await signInAndExpire(page);
  await page.route('**/auth/v1/token*', (route) => route.abort());
  await page.reload();
  await page.waitForTimeout(30_000);
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'כניסת פיתוח' })).toHaveCount(0);
  await page.unroute('**/auth/v1/token*');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'כניסת פיתוח' })).toHaveCount(0);
});

test('a failed background refresh keeps the saved categories, so the next open skips the spinner', async ({
  page,
}) => {
  await signInAndExpire(page);
  const api = `**/localhost:${process.env.E2E_API_PORT ?? '3000'}/**`;
  // Every refetch fails; the failed state must not erase the saved queries.
  let aborted = 0;
  await page.route(api, (route) => {
    aborted += 1;
    return route.abort();
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect.poll(() => aborted).toBeGreaterThan(0);
  await page.waitForTimeout(500); // let the failed state be persisted
  await page.unroute(api);
  await page.route(api, () => new Promise(() => {}));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible({
    timeout: 1000,
  });
  await expect(page.getByText('מתחבר…')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-saw-loading', 'true');
});

test('a note saved while the token cannot refresh is queued, then sent once', async ({ page }) => {
  test.setTimeout(90_000);
  await signInAndExpire(page);
  await page.route('**/auth/v1/token*', (route) => route.abort());
  let posts = 0;
  await page.route('**/notes', (route) => {
    if (route.request().method() === 'POST') posts += 1;
    return route.continue();
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  const body = unique('expired token note');
  await page.getByRole('button', { name: 'פתק חדש' }).click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible({ timeout: 30_000 });
  expect(posts).toBe(0);
  // Reachable again: the outbox dialog offers the note and it is sent exactly once.
  await page.unroute('**/auth/v1/token*');
  await page.reload();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByText(body).click();
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(posts).toBe(1);
});
