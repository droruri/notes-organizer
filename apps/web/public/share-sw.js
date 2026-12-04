// Imported by the generated service worker (workbox.importScripts). Plain JS: no build step.
// Catches the Web Share Target POST (multipart), stashes it in Cache Storage for the app
// (read by src/features/share/shareTarget.ts) and redirects to the compose page.
const SHARE_ACTION = '/share-target';
const SHARE_CACHE = 'share-inbox';
const META_KEY = '/share-inbox/meta';
const FILE_KEY_PREFIX = '/share-inbox/file/';
const COMPOSE_PATH = '/new';
const MAX_FILES = 20;

async function stashShare(request) {
  const form = await request.formData();
  const field = (name) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const files = form
    .getAll('files')
    .filter((f) => f instanceof File)
    .slice(0, MAX_FILES);
  // A new share replaces the old one.
  await globalThis.caches.delete(SHARE_CACHE);
  const cache = await globalThis.caches.open(SHARE_CACHE);
  const entries = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const key = FILE_KEY_PREFIX + i;
    await cache.put(key, new Response(file, { headers: { 'content-type': file.type } }));
    entries.push({ key, name: file.name, type: file.type, size: file.size });
  }
  const meta = { title: field('title'), text: field('text'), url: field('url'), files: entries };
  await cache.put(META_KEY, new Response(JSON.stringify(meta)));
}

globalThis.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'POST' || new URL(request.url).pathname !== SHARE_ACTION) return;
  event.respondWith(
    (async () => {
      try {
        // Only the OS share sheet / our own pages may replace the stash; a cross-site form must not.
        if (request.headers.get('sec-fetch-site') !== 'cross-site') await stashShare(request);
        else console.warn('share: ignored a cross-site share post');
      } catch (err) {
        console.warn('share: could not stash the share', err);
      }
      return Response.redirect(new URL(COMPOSE_PATH, request.url).href, 303);
    })(),
  );
});
