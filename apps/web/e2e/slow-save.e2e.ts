import { expect, test, type Route } from '@playwright/test';
import { composeNote, signIn, unique } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const savePosts = (route: Route) => route.request().method() === 'POST';

test('a save whose request finds no network is queued, then sent once when it answers', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const body = unique('slow save e2e');
  await signIn(page);

  // The save itself gets no HTTP answer: that is the only evidence that queues a note.
  await page.route('**/notes', (r) =>
    savePosts(r) ? r.abort('internetdisconnected') : r.fallback(),
  );

  await page.getByRole('button', { name: 'פתק חדש' }).first().click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill(body);
  await page.getByRole('button', { name: 'הצע סיווג' }).click();
  await expect(page.getByText('נשמר במכשיר')).toBeVisible({ timeout: 12_000 });
  const outbox = await page.evaluate(
    () => JSON.parse(localStorage.getItem('notes-outbox-v1') ?? '[]').length,
  );
  expect(outbox).toBe(1);

  // Release the route: the outbox dialog offers the note; sending creates exactly one draft.
  await page.unroute('**/notes');
  let creates = 0;
  await page.route('**/notes', (r) => {
    if (savePosts(r)) creates += 1;
    return r.fallback();
  });
  await page.reload();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByText(body).click();
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(creates).toBe(1);
});

test('a save that is only slow is not queued, even when /health is blocked', async ({ page }) => {
  test.setTimeout(90_000);
  const body = unique('slow ai e2e');
  await signIn(page);
  await page.route('**/health', (r) => r.abort('blockedbyclient'));
  await page.route('**/notes', async (r) => {
    if (!savePosts(r)) return r.fallback();
    await new Promise((res) => setTimeout(res, 12_000));
    return r.fallback();
  });
  await composeNote(page, body);
  // The draft review replaces the compose form once the late answer lands.
  await expect(page.getByRole('button', { name: 'שמירה', exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('נשמר במכשיר')).toBeHidden();
  const outbox = await page.evaluate(
    () => JSON.parse(localStorage.getItem('notes-outbox-v1') ?? '[]').length,
  );
  expect(outbox).toBe(0);
});
