import { expect, test } from '@playwright/test';
import { composeNote, signIn, unique } from './helpers';

test.use({ viewport: { width: 360, height: 800 } });

test('Compact turns cards into rows, survives a reload, and the note view can snooze', async ({
  page,
}) => {
  await signIn(page);
  const tag = unique('c');
  await composeNote(page, `dense ${tag}`);
  await page.getByRole('button', { name: 'שמירה' }).click();
  const item = page.locator('li', { hasText: `dense ${tag}` });
  await expect(item).toBeVisible();
  await page.getByRole('button', { name: /^סינון/ }).click();
  await page.getByRole('radio', { name: 'צפוף' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'הרחבה' })).toHaveCount(0);
  const box = await item.boundingBox();
  expect(box?.height).toBeLessThanOrEqual(48);
  await page.reload();
  await expect(item).toBeVisible();
  await expect(page.getByRole('button', { name: 'הרחבה' })).toHaveCount(0);
  await item.getByRole('button', { name: new RegExp(`dense ${tag}`) }).click();
  await page.getByRole('button', { name: 'דחייה' }).click();
  await expect(page.getByRole('button', { name: 'מחר' })).toBeVisible();
});
