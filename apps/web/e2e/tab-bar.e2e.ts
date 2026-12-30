import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('the five tab targets are at least 44px, with no chat tab', async ({ page }) => {
    await signIn(page);
    const tabs = page.getByRole('navigation').getByRole('button');
    await expect(tabs).toHaveCount(5);
    await expect(tabs.nth(2)).toHaveAccessibleName('פתק חדש');
    await expect(page.getByRole('navigation').getByRole('button', { name: 'שאלה' })).toHaveCount(0);
    for (const tab of await tabs.all()) {
      const box = await tab.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    // The "+" is the only new-note button on the phone.
    await expect(page.getByRole('button', { name: 'פתק חדש' })).toHaveCount(1);
  });

  test('"+" on Today opens a new note, and closing it returns to Today', async ({ page }) => {
    await signIn(page);
    await page.goto('/?view=today');
    const add = page.getByRole('navigation').getByRole('button', { name: 'פתק חדש' });
    const text = page.getByRole('textbox', { name: 'טקסט' });
    for (const close of ['button', 'browser'] as const) {
      await add.click();
      await expect(page).toHaveURL(/\/new\?view=today$/);
      await expect(text).toBeVisible();
      if (close === 'button') await page.getByRole('button', { name: 'חזרה' }).click();
      else await page.goBack();
      await expect(page).toHaveURL(/\/\?view=today$/);
      await expect(text).toHaveCount(0);
    }
  });

  test('the header button still opens the chat', async ({ page }) => {
    await signIn(page);
    await page.getByRole('button', { name: 'שאלה' }).click();
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.getByRole('dialog', { name: 'שאלות על הפתקים' })).toBeVisible();
  });
});

test('the desktop sidebar keeps new note, notes, today, chat and workspaces', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  const sidebar = page.getByRole('complementary');
  for (const name of [/^פתק חדש$/, /^הפתקים$/, /^היום/, /^שאלה$/, /^מרחבי עבודה$/])
    await expect(sidebar.getByRole('button', { name })).toBeVisible();
});
