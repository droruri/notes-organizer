import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { parseSharedNote } from './shareTarget';

describe('parseSharedNote', () => {
  it('joins text and url', () => {
    expect(parseSharedNote('?text=hello&url=https%3A%2F%2Fexample.com')).toBe(
      'hello\nhttps://example.com',
    );
  });

  it('puts the title first and skips fields already contained in an earlier one', () => {
    expect(
      parseSharedNote(
        '?title=Page&text=see%20https%3A%2F%2Fexample.com&url=https%3A%2F%2Fexample.com',
      ),
    ).toBe('Page\nsee https://example.com');
  });

  it('keeps text that only appears inside the title', () => {
    expect(parseSharedNote('?title=Recipe%3A+pasta&text=pasta')).toBe('Recipe: pasta\npasta');
  });

  it('returns undefined when nothing was shared', () => {
    expect(parseSharedNote('')).toBeUndefined();
    expect(parseSharedNote('?text=%20&other=1')).toBeUndefined();
  });
});

/** A Map-backed stand-in for Cache Storage (jsdom has none). */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const storage = {
    has: async (name: string) => stores.has(name),
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        put: async (key: string, res: Response) => void store.set(key, res),
        match: async (key: string) => store.get(key)?.clone(),
      };
    },
  };
  vi.stubGlobal('caches', storage);
  return stores;
}

async function seed(stores: Map<string, Map<string, Response>>, meta: unknown, files: string[]) {
  const store = new Map<string, Response>();
  store.set(
    '/share-inbox/meta',
    new Response(typeof meta === 'string' ? meta : JSON.stringify(meta)),
  );
  for (const key of files) store.set(key, new Response('data'));
  stores.set('share-inbox', store);
}

async function load() {
  vi.resetModules();
  return import('./shareTarget');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const META = { title: '', text: 'hi', url: '', files: [] };

describe('the share stash', () => {
  it('reads nothing when there is no stash', async () => {
    fakeCaches();
    const { readShare } = await load();
    expect(await readShare()).toBeUndefined();
  });

  it('reads text with the same dedupe rules as a GET share', async () => {
    const stores = fakeCaches();
    await seed(
      stores,
      { ...META, title: 'Page', text: 'see https://e.com', url: 'https://e.com' },
      [],
    );
    const { readShare } = await load();
    expect(await readShare()).toEqual({ text: 'Page\nsee https://e.com', files: [] });
  });

  it('reads nothing, with a warning, when the meta is not JSON', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stores = fakeCaches();
    await seed(stores, '{nope', []);
    const { readShare } = await load();
    expect(await readShare()).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('share:'), expect.anything());
  });

  it('reads nothing when the meta has the wrong shape', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stores = fakeCaches();
    await seed(stores, { text: 5 }, []);
    const { readShare } = await load();
    expect(await readShare()).toBeUndefined();
  });

  it('drops a file whose blob is missing and keeps the others', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stores = fakeCaches();
    const files = [
      { key: '/share-inbox/file/0', name: 'a.png', type: 'image/png', size: 4 },
      { key: '/share-inbox/file/1', name: 'b.png', type: 'image/png', size: 4 },
    ];
    await seed(stores, { ...META, files }, ['/share-inbox/file/1']);
    const { readShare } = await load();
    const share = await readShare();
    expect(share?.files.map((f) => f.name)).toEqual(['b.png']);
    expect(share?.files[0]?.type).toBe('image/png');
    expect(warn).toHaveBeenCalled();
  });

  it('clearShare empties the stash', async () => {
    const stores = fakeCaches();
    await seed(stores, META, []);
    const { readShare, clearShare } = await load();
    await clearShare();
    expect(await readShare()).toBeUndefined();
  });

  it('folds a GET launch into the stash and scrubs the share params from the URL', async () => {
    fakeCaches();
    window.history.replaceState(null, '', '/?text=hello&keep=1');
    const { readShare } = await load();
    expect(window.location.pathname).toBe('/new');
    expect(window.location.search).toBe('?keep=1');
    expect(await readShare()).toEqual({ text: 'hello', files: [] });
    // Still there on a later read (a reload while signed out).
    expect(await readShare()).toEqual({ text: 'hello', files: [] });
  });

  it('a GET launch replaces an older stash', async () => {
    const stores = fakeCaches();
    await seed(stores, { ...META, text: 'old' }, []);
    window.history.replaceState(null, '', '/?text=new');
    const { readShare } = await load();
    expect(await readShare()).toEqual({ text: 'new', files: [] });
  });
});
