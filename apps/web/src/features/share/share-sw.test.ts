import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ATTACHMENT_MIMES } from '@notes/shared';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

type FetchHandler = (event: {
  request: { method: string; url: string; formData: () => Promise<FormData> };
  respondWith: (p: Promise<Response>) => void;
}) => void;

function install() {
  const stores = new Map<string, Map<string, Response>>();
  let handler: FetchHandler | undefined;
  vi.stubGlobal('addEventListener', (type: string, fn: FetchHandler) => {
    if (type === 'fetch') handler = fn;
  });
  vi.stubGlobal('caches', {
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
  });
  // Plain JS imported by the generated worker: run it as the worker would.
  // eslint-disable-next-line typescript/no-implied-eval -- runs the worker script as a function
  new Function(readFileSync(resolve(process.cwd(), 'public/share-sw.js'), 'utf8'))();
  return { stores, handler: () => handler };
}

function post(url: string, form: FormData) {
  let answer: Promise<Response> | undefined;
  const event = {
    request: {
      method: 'POST',
      url,
      headers: new Headers({ 'sec-fetch-site': 'same-origin' }),
      formData: async () => form,
    },
    respondWith: (p: Promise<Response>) => {
      answer = p;
    },
  };
  return { event, answer: () => answer };
}

afterEach(() => vi.unstubAllGlobals());

describe('share-sw.js', () => {
  it('stashes a multipart POST (meta + files) and answers 303 to /new', async () => {
    const { stores, handler } = install();
    const form = new FormData();
    form.set('title', 'T');
    form.set('text', 'hello');
    form.set('url', 'https://e.com');
    form.append('files', new File(['abc'], 'a.png', { type: 'image/png' }));
    const { event, answer } = post('https://app.test/share-target', form);
    handler()?.(event);
    const res = await answer();
    expect(res?.status).toBe(303);
    expect(res?.headers.get('location')).toBe('https://app.test/new');
    const store = stores.get('share-inbox');
    expect(JSON.parse(await (store?.get('/share-inbox/meta')?.text() ?? '{}'))).toEqual({
      title: 'T',
      text: 'hello',
      url: 'https://e.com',
      files: [{ key: '/share-inbox/file/0', name: 'a.png', type: 'image/png', size: 3 }],
    });
    expect(store?.has('/share-inbox/file/0')).toBe(true);
  });

  it('a new share replaces the old one and caps the files at 20', async () => {
    const { stores, handler } = install();
    const first = new FormData();
    first.append('files', new File(['x'], 'old.png', { type: 'image/png' }));
    const a = post('https://app.test/share-target', first);
    handler()?.(a.event);
    await a.answer();
    const second = new FormData();
    second.set('text', 'new');
    for (let i = 0; i < 25; i++) second.append('files', new File(['x'], `${i}.png`));
    const b = post('https://app.test/share-target', second);
    handler()?.(b.event);
    await b.answer();
    const store = stores.get('share-inbox');
    const meta = JSON.parse(await (store?.get('/share-inbox/meta')?.text() ?? '{}'));
    expect(meta.files).toHaveLength(20);
    expect(meta.text).toBe('new');
    expect(store?.size).toBe(21);
  });

  it('ignores a non-string text field', async () => {
    const { stores, handler } = install();
    const form = new FormData();
    form.set('text', new File(['x'], 'text.txt'));
    const e = post('https://app.test/share-target', form);
    handler()?.(e.event);
    await e.answer();
    const meta = JSON.parse(
      await (stores.get('share-inbox')?.get('/share-inbox/meta')?.text() ?? '{}'),
    );
    expect(meta.text).toBe('');
  });

  it('passes through requests that are not the share POST', () => {
    const { handler } = install();
    for (const [method, url] of [
      ['GET', 'https://app.test/share-target'],
      ['POST', 'https://app.test/api/notes'],
    ] as const) {
      const respondWith = vi.fn();
      handler()?.({ request: { method, url, formData: async () => new FormData() }, respondWith });
      expect(respondWith).not.toHaveBeenCalled();
    }
  });
});

describe('share_target in both manifests', () => {
  const twa = JSON.parse(readFileSync(resolve(process.cwd(), 'twa-manifest.json'), 'utf8'));
  it('the TWA manifest declares one POST multipart target with title, text, url, files', () => {
    expect(twa.shareTarget).toEqual({
      action: '/share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
        files: [{ name: 'files', accept: [...ATTACHMENT_MIMES, 'image/*'] }],
      },
    });
  });

  it('the web manifest config (vite.config.ts) declares the same target and loads the worker', () => {
    // The plugin objects hide the manifest, so check the config source.
    const config = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(config).toContain("action: '/share-target'");
    expect(config).toContain("method: 'POST'");
    expect(config).toContain("enctype: 'multipart/form-data'");
    expect(config).toContain(
      "files: [{ name: 'files', accept: [...ATTACHMENT_MIMES, 'image/*'] }]",
    );
    expect(config).toContain("importScripts: ['push-sw.js', 'share-sw.js']");
    expect(config).not.toContain("method: 'GET'");
  });
});
