import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { composeNote, signIn, unique } from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

for (const viewport of [
  { width: 360, height: 800 },
  { width: 1440, height: 900 },
]) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport });

    test('Export copies and downloads exactly the shown note, also offline', async ({
      page,
      context,
    }) => {
      await signIn(page);
      const body = unique('export');
      await composeNote(page, body);
      await page.getByRole('button', { name: 'שמירה' }).click();
      await expect(page.locator('li', { hasText: body })).toBeVisible();
      // Other specs add notes for the same user in parallel, so narrow the list to this one.
      await page.getByRole('combobox').fill(body);
      await page.keyboard.press('Escape');
      await expect(page.locator('ul.gap-3 > li')).toHaveCount(1);
      await context.setOffline(true);

      await page.getByRole('button', { name: 'ייצוא', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'ייצוא פתקים' });
      await expect(dialog.getByText(/^פתק אחד, כ־/)).toBeVisible();
      await dialog.getByRole('button', { name: 'העתקת טקסט' }).click();
      await expect(dialog.getByRole('button', { name: 'הועתק' })).toBeVisible();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain('Notes: 1\n');
      expect(copied).toContain(body);

      const downloading = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'הורדת קובץ' }).click();
      const file = await downloading;
      expect(file.suggestedFilename()).toMatch(/^notes-\d{4}-\d{2}-\d{2}\.md$/);
      expect(await readFile(await file.path(), 'utf8')).toBe(copied);
    });
  });
}
