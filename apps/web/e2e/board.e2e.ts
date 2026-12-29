import { expect, test, type Page } from '@playwright/test';
import { apiAs, composeNote, seedCategory, seedNote, signIn, unique } from './helpers';

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('Board shows one column with counted status switch; the status mark moves a task', async ({
    page,
  }) => {
    await signIn(page);
    const tag = unique('b');
    await composeNote(page, `board ${tag}`);
    await page.getByRole('button', { name: 'שמירה' }).click();
    // Saving goes back to the list by itself; a goto before that is aborted.
    await expect(page.locator('li', { hasText: `board ${tag}` })).toBeVisible();
    await page.goto('/?view=board');
    const todo = page.getByRole('radio', { name: /^לביצוע \(\d+\)$/ });
    await expect(todo).toBeVisible();
    // Other specs add notes for the same user in parallel, so assert on this note, not on a count.
    const rowIn = (column: string) =>
      page.getByRole('region', { name: column }).locator('li', { hasText: `board ${tag}` });
    await rowIn('לביצוע')
      .getByRole('button', { name: /בתהליך/ })
      .click();
    await expect(rowIn('לביצוע')).toHaveCount(0);
    await page.getByRole('radio', { name: /^בתהליך \(\d+\)$/ }).click();
    await expect(rowIn('בתהליך')).toBeVisible();
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Board spans three columns; opening a note brings the panes back', async ({ page }) => {
    await signIn(page);
    const tag = unique('d');
    await composeNote(page, `wide ${tag}`);
    await page.getByRole('button', { name: 'שמירה' }).click();
    // Saving goes back to the list by itself; a goto before that is aborted.
    await expect(page.locator('li', { hasText: `wide ${tag}` })).toBeVisible();
    await page.goto('/?view=board');
    await expect(page.getByRole('heading', { level: 3, name: /^לביצוע/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: /^הושלם/ })).toBeVisible();
    const panes = page.locator('[data-panes]');
    const columns = () =>
      panes.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(await columns()).toBe(1);
    await page
      .locator('li', { hasText: `wide ${tag}` })
      .getByText(`wide ${tag}`)
      .click();
    await expect(page).toHaveURL(/\/notes\//);
    await expect.poll(columns).toBe(2);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/view=board/);
    await expect.poll(columns).toBe(1);
  });
});

/** One labelled checklist task for the card specs, removed with its category afterwards. */
async function withCard(page: Page, run: (title: string, category: string) => Promise<void>) {
  await signIn(page);
  const api = await apiAs(page);
  const title = unique('card');
  const name = unique('cat');
  const category = await seedCategory(api, name);
  const id = await seedNote(api, '- [ ] first item\n- [ ] second item', {
    title,
    categoryIds: [category.id],
    tagIds: category.tagIds,
  });
  try {
    await page.goto('/?view=board');
    await run(title, name);
  } finally {
    await api('delete', `/notes/${id}`);
    await api('delete', `/categories/${category.id}`);
  }
}

const cardIn = (page: Page, column: string, title: string) =>
  page.getByRole('region', { name: column }).locator('li', { hasText: title });

test.describe('phone cards', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('Board card shows labels, and a tap anywhere on it opens the note', async ({ page }) => {
    await withCard(page, async (title, category) => {
      const card = cardIn(page, 'לביצוע', title);
      await expect(card.getByText(category)).toBeVisible();
      await expect(card.getByText('alpha')).toBeVisible();
      await expect(card.getByText('beta')).toBeVisible();
      await expect(card.getByText('gamma')).toHaveCount(0);
      await expect(card.getByText('+1')).toBeVisible();
      await expect(card.getByRole('button', { name: 'הרחבה' })).toHaveCount(0);
      // The category footer, far from the title button.
      await card.getByText(category).click({ force: true });
      await expect(page).toHaveURL(/\/notes\//);
    });
  });
});

test.describe('desktop cards', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('Board columns sit side by side; a card expands, toggles, advances, completes and snoozes', async ({
    page,
  }) => {
    await withCard(page, async (title, category) => {
      const tops: number[] = [];
      const lefts: number[] = [];
      for (const column of ['לביצוע', 'בתהליך', 'הושלם']) {
        const box = await page.getByRole('region', { name: column }).boundingBox();
        tops.push(Math.round(box?.y ?? -1));
        lefts.push(Math.round(box?.x ?? -1));
      }
      expect(new Set(tops).size).toBe(1);
      expect(new Set(lefts).size).toBe(3);

      const todo = cardIn(page, 'לביצוע', title);
      await expect(todo.getByText(category)).toBeVisible();
      await expect(todo.getByText('+1')).toBeVisible();
      await todo.getByRole('button', { name: 'הרחבה' }).click();
      await expect(todo.getByText('gamma')).toBeVisible();
      await todo.getByRole('checkbox').first().click();
      await expect(todo.getByText('1/2')).toBeVisible();

      await todo.getByRole('button', { name: /העבר לבתהליך/ }).click();
      const doing = cardIn(page, 'בתהליך', title);
      await doing.getByRole('button', { name: 'סמן כהושלם' }).click();
      const done = cardIn(page, 'הושלם', title);
      await done.getByRole('button', { name: /העבר ללביצוע/ }).click();
      await todo.getByRole('button', { name: 'דחייה' }).click();
      await page.getByRole('button', { name: /^מחר/ }).click();
      await expect(todo).toHaveCount(0);
    });
  });

  test('Compact density gives one-line rows on the board', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('listDensity', 'compact'));
    await withCard(page, async (title) => {
      const row = cardIn(page, 'לביצוע', title);
      await expect(row).toBeVisible();
      expect((await row.boundingBox())?.height).toBeLessThanOrEqual(48);
      await expect(row.getByRole('button', { name: 'הרחבה' })).toHaveCount(0);
    });
  });
});
