import { expect, test } from '@playwright/test';
import { composeNote, signIn, unique } from './helpers';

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
