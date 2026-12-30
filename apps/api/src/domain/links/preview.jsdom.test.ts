import { expect, it, vi } from 'vite-plus/test';
import { createLinkReader } from './preview';

// Its own file, so the module registry is fresh: jsdom is loaded once per process.
const jsdomLoaded = vi.hoisted(() => vi.fn());
vi.mock('jsdom', async (importOriginal) => {
  jsdomLoaded();
  return importOriginal();
});

const HTML = '<title>Page</title><article><p>Some words.</p></article>';

it('loads jsdom for the reader view only', async () => {
  const reader = createLinkReader({
    lookup: async () => ['93.184.216.34'],
    fetch: async () => new Response(HTML, { headers: { 'content-type': 'text/html' } }),
  });

  expect((await reader.read('https://a.test/')).ok).toBe(true);
  expect((await reader.readAll(['https://b.test/']))[0]?.ok).toBe(true);
  expect(await reader.preview('https://c.test/', false)).toMatchObject({ title: 'Page' });
  expect(jsdomLoaded).not.toHaveBeenCalled();

  await reader.preview('https://c.test/', true);
  expect(jsdomLoaded).toHaveBeenCalledOnce();
});
