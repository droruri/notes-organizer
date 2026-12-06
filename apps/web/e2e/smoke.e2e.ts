import { expect, test } from '@playwright/test';

test('dev sign-in opens the notes screen, loaded from the API', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
});

test('the language toggle switches to English LTR and survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('a share launch opens the add-note editor prefilled and clears the URL', async ({ page }) => {
  await page.goto('/?text=hello&url=https://example.com');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('textbox', { name: 'טקסט' })).toHaveValue(
    'hello\nhttps://example.com',
  );
  expect(new URL(page.url()).search).toBe('');
});

test('a stashed POST share survives a reload while signed out and prefills after sign-in', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const cache = await caches.open('share-inbox');
    const meta = { title: '', text: 'stashed hello', url: 'https://example.com/s', files: [] };
    await cache.put('/share-inbox/meta', new Response(JSON.stringify(meta)));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'כניסת פיתוח' })).toBeVisible();
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('textbox', { name: 'טקסט' })).toHaveValue(
    'stashed hello\nhttps://example.com/s',
  );
  // Cancelling compose drops the stash.
  await page.getByRole('button', { name: 'ביטול' }).click();
  // A share is the only history entry, so cancel leaves the app; open it again.
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'פתק חדש' }).first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'טקסט' })).toHaveCount(0);
});

test('a stashed share with a PNG shows a tile in compose and attaches to the saved note', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const cache = await caches.open('share-inbox');
    const meta = {
      title: '',
      text: 'with a picture',
      url: '',
      files: [{ key: '/share-inbox/file/0', name: 'shot.png', type: 'image/png', size: 68 }],
    };
    await cache.put('/share-inbox/meta', new Response(JSON.stringify(meta)));
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      ),
      (c) => c.charCodeAt(0),
    );
    await cache.put('/share-inbox/file/0', new Response(new Blob([png], { type: 'image/png' })));
  });
  await page.reload();
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('button', { name: 'הסרת shot.png' })).toBeVisible();
  await page.getByRole('button', { name: 'הצע סיווג' }).first().click();
  await expect(page.getByRole('list', { name: 'קבצים מצורפים' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'פתיחת shot.png' })).toBeVisible();
});

test('reloading offline with a stored session opens the app, not sign-in', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'כניסת פיתוח' }).click();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  // The page shell loads from the dev server; cut only the API, as offline does for /me.
  await page.route('**/me', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'כללי', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'כניסת פיתוח' })).toHaveCount(0);
});
