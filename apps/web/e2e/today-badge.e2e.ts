import { expect, test, type Page } from '@playwright/test';
import { composeNote, openWorkspaces, signIn, unique } from './helpers';

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('en-CA');
};

async function seed(page: Page, body: string, dueDate: string) {
  await composeNote(page, body);
  await page.getByLabel('תאריך יעד').fill(dueDate);
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(page.locator('ul.gap-3 > li', { hasText: body })).toBeVisible();
}

for (const [label, viewport] of [
  ['phone', { width: 360, height: 800 }],
  ['desktop', { width: 1280, height: 800 }],
] as const) {
  test(`Today item shows the due count, drops on done and follows the workspace (${label})`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await signIn(page);
    const ws = unique('badge');
    // Switched to at the end. Not the default workspace: other specs' notes, and those of every
    // deleted workspace, end up there, so its due count is anyone's guess.
    const empty = unique('empty');
    await openWorkspaces(page);
    const dialog = page.getByRole('dialog', { name: 'מרחבי עבודה' });
    const created: string[] = [];

    try {
      for (const name of [empty, ws]) {
        await dialog.getByRole('textbox', { name: 'שם מרחב חדש' }).fill(name);
        await dialog.getByRole('button', { name: 'הוספה' }).click();
        await expect(dialog.getByRole('radio', { name })).toBeVisible();
        created.push(name);
        // The field clears after the save; filling the next name before that would lose it.
        await expect(dialog.getByRole('textbox', { name: 'שם מרחב חדש' })).toHaveValue('');
      }
      await dialog.getByRole('radio', { name: ws }).click();
      await expect(page.getByRole('heading', { name: ws, exact: true })).toBeVisible();

      const today = page.getByRole('button', { name: /^היום/ });
      await expect(today).toHaveAccessibleName('היום');

      const late = unique('late');
      await seed(page, late, day(-1));
      await seed(page, unique('now'), day(0));
      await seed(page, unique('later'), day(5));
      await expect(today).toHaveAccessibleName('היום, 2 משימות');
      await expect(today).toContainText('2');

      const card = page.locator('ul.gap-3 > li', { hasText: late });
      // Done notes move into the collapsed "הושלם" section, so the card leaves the list.
      await card.getByRole('button', { name: 'סמן כהושלם' }).click();
      await expect(card).toHaveCount(0);
      await expect(today).toHaveAccessibleName('היום, משימה אחת');

      await openWorkspaces(page);
      await dialog.getByRole('radio', { name: empty }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('heading', { name: empty, exact: true })).toBeVisible();
      await expect(today).toHaveAccessibleName('היום');
    } finally {
      // Delete the workspaces so later specs still see a single one, even when an assertion failed.
      if (!(await dialog.isVisible())) await openWorkspaces(page);
      for (const name of created) {
        await dialog.getByRole('button', { name: `פעולות עבור ${name}` }).click();
        await dialog.getByRole('button', { name: 'מחיקה' }).click();
        await dialog.getByRole('button', { name: 'מחיקה' }).click();
        await expect(dialog.getByRole('radio', { name })).toHaveCount(0);
      }
    }
  });
}
