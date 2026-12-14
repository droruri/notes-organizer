import { expect, test } from '@playwright/test';
import { loadOfflineChunks, signIn, unique } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const banner = (page: import('@playwright/test').Page) =>
  page
    .getByRole('status')
    .filter({ hasText: /אין חיבור|השרת לא עונה/ })
    .first();

test('with the server up a save is not queued and no offline banner shows', async ({ page }) => {
  const body = unique('online evidence e2e');
  await signIn(page);
  await page.getByRole('button', { name: 'פתק חדש' }).first().click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  // The draft review replaces the compose form: its save button appears once the suggestion lands.
  await expect(page.getByRole('button', { name: 'שמירה', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'הצע סיווג' })).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'טקסט' })).toHaveValue(body);
  await page.waitForTimeout(800); // a toast, if one were coming, would be up by now
  await expect(page.getByText('נשמר במכשיר')).toBeHidden();
  await expect(banner(page)).toBeHidden();
  await page.screenshot({ path: '/tmp/e2e-shots/online-draft-review.png' });
});

test('offline a save is queued with a toast and banner, and the outbox offers it on reconnect', async ({
  page,
  context,
}) => {
  const body = unique('offline evidence e2e');
  await signIn(page);
  await loadOfflineChunks(page);
  await page.getByRole('button', { name: 'פתק חדש' }).first().click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible({ timeout: 15_000 });
  await expect(banner(page)).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/e2e-shots/offline-saved.png' });

  await context.setOffline(false);
  await page.reload();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(body)).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/e2e-shots/outbox-dialog.png' });
});
