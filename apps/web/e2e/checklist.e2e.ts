import { expect, test } from '@playwright/test';
import { composeNote, signIn, unique, noteCards } from './helpers';

for (const [label, viewport] of [
  ['390', { width: 390, height: 844 }],
  ['desktop', { width: 1280, height: 800 }],
] as const) {
  test(`checklist: make, tick, progress survives reload (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await signIn(page);
    const head = unique('רשימה');
    await composeNote(page, `${head}\nחלב\nלהתקשר לדן\nלשלם חשבון`);
    await page.getByRole('button', { name: /הפיכה לרשימה/ }).click();
    await page.getByRole('button', { name: 'שמירה', exact: true }).click();
    const card = noteCards(page, head);
    // Desktop ticks in the expanded card; phone cards have no arrow, so they tick in the note.
    const wide = viewport.width >= 1024;
    if (wide) await card.getByRole('button', { name: 'הרחבה' }).click();
    else {
      // The card's full-tap overlay sits on the progress text, so tap the card's title button.
      await expect(card.getByText('2/4').or(card.getByText('0/4'))).toBeVisible();
      await card.getByRole('button', { name: head }).click();
    }
    const boxes = wide ? card : page;
    await boxes.getByRole('checkbox', { name: 'חלב' }).click();
    await expect(boxes.getByRole('checkbox', { name: 'חלב' })).toBeChecked();
    await boxes.getByRole('checkbox', { name: 'להתקשר לדן' }).click();
    await expect(boxes.getByRole('checkbox', { name: 'להתקשר לדן' })).toBeChecked();
    if (!wide) await page.getByRole('button', { name: 'חזרה' }).click();
    await expect(card.getByText('2/4')).toBeVisible();
    await page.reload();
    await expect(noteCards(page, head).getByText('2/4')).toBeVisible();
  });
}
