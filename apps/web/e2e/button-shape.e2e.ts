import { expect, test, type Locator } from '@playwright/test';
import { apiAs, composeNote, noteCards, seedCategory, seedNote, signIn, unique } from './helpers';

/** Fully round ends: every corner's radius is at least half the height. */
async function expectPill(target: Locator) {
  await expect(target).toBeVisible();
  const { radius, height } = await target.evaluate((el) => ({
    radius: Number.parseFloat(getComputedStyle(el).borderStartStartRadius),
    height: el.getBoundingClientRect().height,
  }));
  expect(radius).toBeGreaterThanOrEqual(height / 2);
}

test('desktop buttons, the view switch and tags are pills', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  const api = await apiAs(page);
  const category = await seedCategory(api, unique('cat'));
  const title = unique('shape');
  let noteId: string | undefined;
  let draftId: string | undefined;
  try {
    noteId = await seedNote(api, title, {
      title,
      categoryIds: [category.id],
      tagIds: category.tagIds,
    });
    await page.goto('/');
    const tag = noteCards(page, title).locator('.tag-box').first();
    await expectPill(tag);
    // Fixed, not 999px: a long tag that wraps must not become an ellipse that cuts its text.
    await expect(tag).toHaveCSS('border-start-start-radius', '12px');
    await expectPill(page.getByRole('radio', { name: 'לוח', exact: true }));
    await expectPill(page.getByRole('button', { name: 'פתק חדש' }).first());
    // Save only exists on the draft review, after the fake AI suggests.
    const drafted = page.waitForResponse(
      (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/notes',
    );
    await composeNote(page, unique('shape-draft'));
    draftId = String((await (await drafted).json()).note.id);
    const save = page.getByRole('button', { name: 'שמירה', exact: true });
    await expectPill(save);
    await save.click();
    await expect(save).toHaveCount(0);
  } finally {
    if (noteId) await api('delete', `/notes/${noteId}`);
    if (draftId) await api('delete', `/notes/${draftId}`);
    await api('delete', `/categories/${category.id}`);
  }
});

test('the chat send button is a circle', async ({ page }) => {
  await signIn(page);
  await page.goto('/chat');
  const send = page.getByRole('button', { name: 'שליחה', exact: true });
  await expectPill(send);
  const box = await send.boundingBox();
  expect(box?.width).toBe(box?.height);
});

test('the phone "+" is a circle', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await signIn(page);
  const add = page.getByRole('navigation').getByRole('button', { name: 'פתק חדש' });
  await expectPill(add.locator('span').first());
});
