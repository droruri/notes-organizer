import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  apiAs,
  composeNote,
  noteCards,
  openFormSettings,
  seedCategory,
  seedNote,
  signIn,
  unique,
} from './helpers';

// Visual record for review: 360 px and desktop, light and dark. Attached to the report, not asserted.
const viewports = { phone: { width: 360, height: 800 }, desktop: { width: 1280, height: 800 } };

/** Saves a screenshot and attaches it. Sheets and dialogs are fixed, so they take the viewport only. */
async function shot(page: Page, testInfo: TestInfo, name: string, fullPage = true) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

/** Runs `run` with one tagged, categorised todo note, and deletes what it made afterwards. */
async function withNote(page: Page, run: (title: string) => Promise<void>) {
  const api = await apiAs(page);
  const category = await seedCategory(api, unique('cat'));
  const title = unique('screenshot');
  let noteId: string | undefined;
  try {
    noteId = await seedNote(api, `${title}\n- [x] first item\n- [ ] second item`, {
      title,
      categoryIds: [category.id],
      tagIds: category.tagIds,
    });
    await run(title);
  } finally {
    if (noteId) await api('delete', `/notes/${noteId}`);
    await api('delete', `/categories/${category.id}`);
  }
}

for (const [name, viewport] of Object.entries(viewports)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${name} ${colorScheme}`, () => {
      test.use({ viewport, colorScheme });

      test('sign-in, list and draft review', async ({ page }, testInfo) => {
        await page.goto('/');
        await expect(page.getByRole('button', { name: 'כניסת פיתוח' })).toBeVisible();
        await shot(page, testInfo, 'sign-in');
        await signIn(page);
        await shot(page, testInfo, 'list');
        await composeNote(page, unique('screenshot'));
        await shot(page, testInfo, 'draft');
      });

      test('note page, board, filters and settings', async ({ page }, testInfo) => {
        await signIn(page);
        await withNote(page, async (title) => {
          // Through the list, not by URL: the restored cache may not have the new note yet.
          await page.goto('/');
          const search = page.getByRole('combobox', { name: 'חיפוש בפתקים' });
          await search.fill(title);
          await search.press('Tab');
          await noteCards(page, title).getByRole('button', { name: title }).click();
          await expect(page).toHaveURL(/\/notes\//);
          await expect(page.getByRole('button', { name: 'עריכה' })).toBeVisible();
          await shot(page, testInfo, 'note');

          await page.goto('/?view=board');
          await expect(page.getByRole('region', { name: 'לביצוע' })).toContainText(title);
          await shot(page, testInfo, 'board');

          await page.goto('/');
          await page.getByRole('button', { name: /^סינון/ }).click();
          await expect(page.getByRole('dialog', { name: 'סינון ומיון' })).toBeVisible();
          await shot(page, testInfo, 'filters', false);

          await page.goto('/');
          await openFormSettings(page);
          await shot(page, testInfo, 'settings', false);
        });
      });

      test('secondary screens', async ({ page }, testInfo) => {
        await signIn(page);
        for (const [file, path] of [
          ['taxonomy', '/taxonomy'],
          ['import', '/import'],
          ['chat', '/chat'],
        ] as const) {
          await page.goto(path);
          await page.waitForLoadState('networkidle');
          await shot(page, testInfo, file);
        }
      });
    });
  }
}
