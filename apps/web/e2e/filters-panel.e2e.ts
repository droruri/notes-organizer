import { expect, test, type Locator, type Page } from '@playwright/test';
import { composeNote, noteCards, signIn, unique } from './helpers';

const filterButton = (page: Page) => page.getByRole('button', { name: /^סינון/ });
const panel = (page: Page) => page.getByRole('dialog', { name: 'סינון ומיון' });

// Search for the note: other specs seed hundreds, and the list only renders its first page.
async function search(page: Page, text: string) {
  const box = page.getByRole('combobox', { name: 'חיפוש בפתקים' });
  await box.fill(text);
  await box.press('Tab'); // close the suggestions, so Esc is not theirs
}

async function addNote(page: Page, body: string, urgency?: string) {
  await composeNote(page, body);
  if (urgency) await page.getByLabel('דחיפות').selectOption({ label: urgency });
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(page).toHaveURL(/\/$/); // the save's navigation would close the panel
  await search(page, body);
  await expect(noteCards(page, body)).toBeVisible();
}

async function openPanel(page: Page) {
  await filterButton(page).click();
  await expect(panel(page)).toBeFocused();
}

/** The gap between the panel and the list column's inline-end edge, in px (RTL). */
const edgeGap = async (page: Page) => {
  const list = await page.locator('[data-panes] > [data-slot="list"]').boundingBox();
  await expect
    .poll(async () => {
      const box = await panel(page).boundingBox();
      return box && list ? Math.abs(box.x + box.width - list.x) : null;
    })
    .toBeLessThan(1);
};

/** The element's center is what a click there would hit: nothing lies over it. */
async function expectUncovered(target: Locator) {
  await expect
    .poll(() =>
      target.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const y = box.top + Math.min(box.height / 2, 20);
        return el.contains(document.elementFromPoint(box.left + box.width / 2, y));
      }),
    )
    .toBe(true);
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a filter updates the list while the panel stays open; no history entry', async ({
    page,
  }) => {
    await signIn(page);
    const stamp = unique('pair');
    const hot = `${stamp} hot`;
    const calm = `${stamp} calm`;
    await addNote(page, hot, 'דחוף');
    await addNote(page, calm, 'לא קריטי');
    await search(page, stamp);
    await expect(noteCards(page, stamp)).toHaveCount(2);
    const before = await page.evaluate(() => history.length);
    const url = page.url();
    await openPanel(page);
    await expect(panel(page)).not.toHaveAttribute('aria-modal', 'true');
    await panel(page).getByRole('button', { name: 'דחוף', exact: true }).click();
    await expect(noteCards(page, calm)).toHaveCount(0);
    await expect(noteCards(page, hot)).toBeVisible();
    await expect(panel(page)).toBeVisible();
    expect(await page.evaluate(() => history.length)).toBe(before);
    expect(page.url()).toBe(url);
  });

  test('an unsaved edit survives; focus returns; Esc and opening a note close', async ({
    page,
  }) => {
    await signIn(page);
    const stamp = unique('edit');
    const first = `${stamp} first`;
    const second = `${stamp} second`;
    await addNote(page, first);
    await addNote(page, second);
    await search(page, stamp);
    const open = (body: string) =>
      noteCards(page, body).getByRole('button', { name: body }).click();
    await open(first);
    await page.getByRole('button', { name: 'עריכה', exact: true }).click();
    const field = page.getByRole('textbox', { name: 'טקסט', exact: true });
    await field.fill(`${first} unsaved`);

    await openPanel(page);
    await expect(page.locator('[data-slot="detail"]')).toHaveAttribute('inert', '');
    await panel(page).getByRole('button', { name: 'סגירה' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(filterButton(page)).toBeFocused();
    await expect(field).toHaveValue(`${first} unsaved`);
    await expect(page.locator('[data-slot="detail"]')).not.toHaveAttribute('inert', '');

    await openPanel(page);
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(filterButton(page)).toBeFocused();
    await expect(field).toHaveValue(`${first} unsaved`);

    // Another note, then the already selected one.
    await openPanel(page);
    await open(second);
    await expect(panel(page)).toHaveCount(0);
    await expect(noteCards(page, second)).toHaveAttribute('aria-current', 'true');
    await openPanel(page);
    await open(second);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator('[data-slot="detail"]')).not.toHaveAttribute('inert', '');
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
  });

  for (const width of [1024, 1280]) {
    test(`at ${width}px the panel starts at the list column edge`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await signIn(page);
      const body = `${unique('edge')} ${'x'.repeat(150)}`;
      await addNote(page, body);
      await openPanel(page);
      await edgeGap(page);
      await page.keyboard.press('Escape');
      await noteCards(page, body).getByRole('button').first().click();
      await openPanel(page);
      await edgeGap(page);
    });
  }

  for (const width of [1024, 1280]) {
    test(`at ${width}px on the board the panel covers neither the buttons nor a column`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await signIn(page);
      const body = unique('board-panel');
      await addNote(page, body);
      await page.goto('/?view=board');
      const list = page.locator('[data-panes] > [data-slot="list"]');
      const padding = () => list.evaluate((el) => getComputedStyle(el).paddingInlineEnd);
      const before = await padding();
      await openPanel(page);
      // RTL: the inline end is the left edge; the panel slides in.
      await expect.poll(async () => (await panel(page).boundingBox())?.x).toBe(0);
      for (const name of [/^סינון/, /^שאלה/, /^הקלטה/, /^ייצוא/]) {
        const button = page.getByRole('button', { name }).filter({ visible: true }).first();
        await expectUncovered(button);
      }
      for (const status of ['לביצוע', 'בתהליך', 'הושלם']) {
        // A narrow board shows one column at a time, picked by the status switch.
        const tab = page.getByRole('radio', { name: new RegExp(`^${status}`) });
        if (await tab.isVisible()) await tab.click();
        const column = page.getByRole('region', { name: status, exact: true });
        await column.scrollIntoViewIfNeeded();
        await expectUncovered(column);
      }
      await panel(page).getByRole('button', { name: 'סגירה' }).click();
      await expect(panel(page)).toHaveCount(0);
      expect(await padding()).toBe(before);
    });
  }

  test('Esc on a snooze sheet above the panel closes only the sheet', async ({ page }) => {
    await signIn(page);
    const body = unique('nap');
    await addNote(page, body);
    await openPanel(page);
    await noteCards(page, body).getByRole('button', { name: 'דחייה' }).click();
    const sheet = page.getByRole('dialog', { name: 'לא עכשיו' });
    await expect(sheet).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(filterButton(page)).toBeFocused();
  });
});

for (const width of [360, 1280]) {
  test(`at ${width}px every filter control is there`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await signIn(page);
    await addNote(page, unique('controls'));
    await filterButton(page).click();
    const dialog = panel(page);
    await expect(dialog.getByRole('radio', { name: 'צפוף' })).toBeAttached();
    for (const group of ['סטטוס', 'חשיבות', 'דחיפות']) {
      await expect(dialog.getByRole('group', { name: group })).toBeAttached();
    }
    for (const name of ['נדחו', 'נקה סינון', 'הצגת תוצאות']) {
      await expect(dialog.getByRole('button', { name, exact: true })).toBeAttached();
    }
    await expect(dialog.getByRole('button', { name: /ברירת מחדל/ })).toBeAttached();
    await expect(dialog.locator('input[type="date"]')).toHaveCount(4);
  });
}

test('at 360px it is the bottom sheet: swipe handle, and Back closes it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page);
  const url = page.url();
  const before = await page.evaluate(() => history.length);
  await filterButton(page).click();
  await expect(panel(page)).toHaveAttribute('aria-modal', 'true');
  await expect(panel(page).getByTestId('sheet-handle')).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBeGreaterThan(before);
  await expect
    .poll(async () => {
      const box = await panel(page).boundingBox();
      return box && [box.x, box.width, box.y + box.height];
    })
    .toEqual([0, 360, 800]);
  await page.goBack();
  await expect(panel(page)).toHaveCount(0);
  expect(page.url()).toBe(url);
});
