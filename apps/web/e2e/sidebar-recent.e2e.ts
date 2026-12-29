import { expect, test } from '@playwright/test';
import { composeNote, noteCards, signIn, unique } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('sidebar Recent: newest opened first, up to 5, without done or snoozed notes', async ({
  page,
}) => {
  await signIn(page);
  const section = page.getByRole('complementary').getByRole('region', { name: 'אחרונים' });
  const recent = section.getByRole('button');
  await expect(section).toHaveCount(0);

  const names: string[] = [];
  for (let i = 0; i < 7; i++) {
    const name = unique(`recent${i}`);
    await composeNote(page, name);
    await page.getByRole('button', { name: 'שמירה', exact: true }).click();
    await expect(noteCards(page, name)).toBeVisible();
    names.push(name);
  }
  for (const name of names) {
    await noteCards(page, name).getByRole('button', { name }).click();
    // The open is recorded once the note page renders, not when the URL changes.
    await expect(page.getByRole('button', { name: 'עריכה', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  }
  const newestFirst = [...names].reverse();
  await expect(recent).toHaveText(newestFirst.slice(0, 5));

  await noteCards(page, newestFirst[0] ?? '')
    .getByRole('button', { name: 'סמן כהושלם' })
    .click();
  await noteCards(page, newestFirst[1] ?? '')
    .getByRole('button', { name: 'דחייה' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /מחר/ })
    .click();
  await expect(recent).toHaveText(newestFirst.slice(2, 7));

  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.getByRole('region', { name: 'המשך מאיפה שעצרת' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('region', { name: 'המשך מאיפה שעצרת' })).toBeHidden();
});
