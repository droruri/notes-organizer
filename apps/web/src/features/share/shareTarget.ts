// Web Share Target launch. A POST share is stashed by `public/share-sw.js` (Cache Storage
// `share-inbox`) and answered with a redirect to `/new`; a GET launch (`/?title=&text=&url=`, still
// sent by installed PWAs until their manifest refreshes) is written into the same stash here, so
// everything downstream reads one source.
import { z } from 'zod';
import { ROUTES } from '../shell/routes';

const SHARE_PARAMS = ['title', 'text', 'url'] as const;
const SHARE_CACHE = 'share-inbox';
const META_KEY = '/share-inbox/meta';
const FILE_KEY_PREFIX = '/share-inbox/file/';

const StashMeta = z.object({
  title: z.string(),
  text: z.string(),
  url: z.string(),
  files: z.array(
    z.object({
      key: z.string().startsWith(FILE_KEY_PREFIX),
      name: z.string(),
      type: z.string(),
      size: z.number(),
    }),
  ),
});

/** What another app shared into this one. */
export type PendingShare = { text: string | undefined; files: File[] };

type SharedFields = { title: string; text: string; url: string };

/**
 * The note body for a share: `title`, `text` and `url` joined by newlines, skipping empty fields
 * and repeats. `undefined` when nothing was shared.
 */
function joinSharedText(fields: SharedFields): string | undefined {
  const parts: string[] = [];
  for (const name of SHARE_PARAMS) {
    const value = fields[name].trim();
    if (!value) continue;
    // Apps often repeat the link in both `text` and `url`; other fields only dedupe on equality.
    const repeated = parts.some((part) => (name === 'url' ? part.includes(value) : part === value));
    if (!repeated) parts.push(value);
  }
  return parts.length > 0 ? parts.join('\n') : undefined;
}

/** The note body for a GET share launch's query string. */
export function parseSharedNote(search: string): string | undefined {
  return joinSharedText(readFields(new URLSearchParams(search)));
}

function readFields(params: URLSearchParams): SharedFields {
  return {
    title: params.get('title') ?? '',
    text: params.get('text') ?? '',
    url: params.get('url') ?? '',
  };
}

function cacheStorage(): CacheStorage | undefined {
  return typeof caches === 'undefined' ? undefined : caches;
}

async function stashFields(fields: SharedFields): Promise<void> {
  try {
    const storage = cacheStorage();
    if (!storage) return;
    await storage.delete(SHARE_CACHE);
    const cache = await storage.open(SHARE_CACHE);
    await cache.put(META_KEY, new Response(JSON.stringify({ ...fields, files: [] })));
  } catch (err) {
    console.warn('share: could not stash the shared text', err);
  }
}

// Read once at load, before anything can rewrite the URL.
let launchWrite: Promise<void> | undefined;
{
  const params = new URLSearchParams(window.location.search);
  const fields = readFields(params);
  if (joinSharedText(fields) !== undefined) {
    launchWrite = stashFields(fields);
    for (const name of SHARE_PARAMS) params.delete(name);
    const rest = params.toString();
    // Rewrite to the compose page: back from it returns to the sharing app.
    window.history.replaceState(null, '', ROUTES.compose + (rest ? `?${rest}` : ''));
  }
}

/**
 * The pending share: the stash's text (joined as for a GET share) and files. Bad or missing meta
 * means nothing shared; a missing file blob drops that file. Never throws.
 */
export async function readShare(): Promise<PendingShare | undefined> {
  try {
    await launchWrite;
    const storage = cacheStorage();
    if (!storage || !(await storage.has(SHARE_CACHE))) return undefined;
    const cache = await storage.open(SHARE_CACHE);
    const metaRes = await cache.match(META_KEY);
    if (!metaRes) return undefined;
    let json: unknown;
    try {
      json = await metaRes.json();
    } catch (err) {
      console.warn('share: stash meta is not JSON; ignoring it', err);
      return undefined;
    }
    const meta = StashMeta.safeParse(json);
    if (!meta.success) {
      console.warn('share: stash meta is invalid; ignoring it', meta.error);
      return undefined;
    }
    const files: File[] = [];
    for (const f of meta.data.files) {
      const res = await cache.match(f.key);
      if (!res) {
        console.warn('share: a stashed file is missing; dropping it');
        continue;
      }
      files.push(new File([await res.blob()], f.name, { type: f.type }));
    }
    const text = joinSharedText(meta.data);
    if (text === undefined && files.length === 0) return undefined;
    return { text, files };
  } catch (err) {
    console.warn('share: could not read the stash', err);
    return undefined;
  }
}

/** Forget the pending share (after the note is created, compose is cancelled, or sign-out). */
export async function clearShare(): Promise<void> {
  try {
    await launchWrite;
    await cacheStorage()?.delete(SHARE_CACHE);
  } catch (err) {
    console.warn('share: could not clear the stash', err);
  }
}
