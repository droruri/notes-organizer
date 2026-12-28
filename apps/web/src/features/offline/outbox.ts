import { del, get, set } from 'idb-keyval';
import { z } from 'zod';

const KEY = 'notes-outbox-v1';

export const OutboxEntry = z.object({
  clientId: z.uuid(),
  body: z.string(),
  title: z.string().optional(),
  workspaceId: z.uuid().optional(),
  createdAt: z.string(),
  hasAudio: z.boolean(),
  /** Epoch ms of a soft delete; the entry stays (for undo) until `purgeOutbox` removes it. */
  deletedAt: z.number().optional(),
});
export type OutboxEntry = z.infer<typeof OutboxEntry>;

/** Every stored entry, soft-deleted ones included. Bad entries are dropped with a warning; never throws. */
function readAll(): OutboxEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return [];
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) {
      console.warn('outbox: stored value is not a list; ignoring it');
      return [];
    }
    const entries: OutboxEntry[] = [];
    for (const item of list) {
      const parsed = OutboxEntry.safeParse(item);
      if (parsed.success) entries.push(parsed.data);
      else console.warn('outbox: dropped an invalid entry');
    }
    return entries;
  } catch (err) {
    console.warn('outbox: could not read storage', err);
    return [];
  }
}

/** The queued notes, oldest first, without the ones deleted (and still undoable). */
export function readOutbox(): OutboxEntry[] {
  return readAll().filter((e) => e.deletedAt === undefined);
}

function write(entries: OutboxEntry[]) {
  localStorage.setItem(KEY, JSON.stringify(entries));
}

/** Queue a note (and its recording, if any). Resolves false when the device refused to store it. */
export async function addToOutbox(
  entry: Omit<OutboxEntry, 'hasAudio' | 'createdAt'>,
  audio?: Blob,
): Promise<boolean> {
  try {
    if (audio) await set(entry.clientId, audio);
    const rest = readAll().filter((e) => e.clientId !== entry.clientId);
    write([
      ...rest,
      { ...entry, hasAudio: audio !== undefined, createdAt: new Date().toISOString() },
    ]);
    return true;
  } catch (err) {
    console.warn('outbox: could not save', err);
    // Don't leave a recording behind for a note that was never queued.
    if (audio) await del(entry.clientId).catch(() => undefined);
    return false;
  }
}

/** Drop a sent note and its recording. */
export async function removeFromOutbox(clientId: string): Promise<void> {
  try {
    write(readAll().filter((e) => e.clientId !== clientId));
    await del(clientId);
  } catch (err) {
    console.warn('outbox: could not remove', err);
  }
}

/** The recording queued for `clientId`, if any. */
export async function readOutboxAudio(clientId: string): Promise<Blob | undefined> {
  try {
    const blob: unknown = await get(clientId);
    return blob instanceof Blob ? blob : undefined;
  } catch (err) {
    console.warn('outbox: could not read audio', err);
    return undefined;
  }
}

/** Mark (or unmark, for undo) notes as deleted in one write. False when storage refuses; never throws. */
export function setOutboxDeleted(clientIds: string[], deleted: boolean): boolean {
  try {
    const now = Date.now();
    write(
      readAll().map((e) => {
        if (!clientIds.includes(e.clientId)) return e;
        const { deletedAt: _prev, ...rest } = e;
        return deleted ? { ...rest, deletedAt: now } : rest;
      }),
    );
    return true;
  } catch (err) {
    console.warn('outbox: could not update deleted notes', err);
    return false;
  }
}

/** Entries deleted this long ago are gone for good (undo lasts 5 s; the margin covers a second tab). */
export const PURGE_AFTER_MS = 60_000;

/** Really remove entries deleted more than a minute ago, with their recordings. */
export async function purgeOutbox(): Promise<void> {
  try {
    const cutoff = Date.now() - PURGE_AFTER_MS;
    const all = readAll();
    const old = all.filter((e) => e.deletedAt !== undefined && e.deletedAt < cutoff);
    if (old.length === 0) return;
    write(all.filter((e) => !old.includes(e)));
    await Promise.all(
      old.map((e) =>
        del(e.clientId).catch((err: unknown) =>
          console.warn('outbox: could not remove recording', err),
        ),
      ),
    );
  } catch (err) {
    console.warn('outbox: could not purge', err);
  }
}
