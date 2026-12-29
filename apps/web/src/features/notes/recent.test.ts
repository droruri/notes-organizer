import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Note } from '@notes/shared';
import { continueNotes, parseRecent, recentNotes, recordOpen } from './recent';

afterEach(() => localStorage.clear());

describe('recent', () => {
  it('puts the newest first, dedupes and caps at 20', () => {
    for (let i = 0; i < 25; i++) recordOpen(`n${i}`, i);
    recordOpen('n10', 100);
    const items = parseRecent(localStorage.getItem('recentNotes'));
    expect(items).toHaveLength(20);
    expect(items[0]?.id).toBe('n10');
    expect(items.filter((i) => i.id === 'n10')).toHaveLength(1);
  });

  it('treats corrupt or wrong-shaped values as empty', () => {
    expect(parseRecent('{nope')).toEqual([]);
    expect(parseRecent(JSON.stringify({ v: 2, items: [] }))).toEqual([]);
    expect(parseRecent(null)).toEqual([]);
  });

  it('never throws when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private');
    });
    expect(() => recordOpen('a')).not.toThrow();
    spy.mockRestore();
  });
});

describe('continueNotes', () => {
  const note = (i: number, o: Partial<Note> = {}): Note => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    clientId: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`,
    title: `note ${i}`,
    body: '',
    status: null,
    workspaceId: '00000000-0000-4000-a000-000000000000',
    importance: null,
    urgency: null,
    dueDate: null,
    snoozedUntil: null,
    remindAt: null,
    proposed: null,
    unreadLinks: [],
    categoryIds: [],
    tagIds: [],
    hasAudio: false,
    attachments: [],
    checklist: [],
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-02T00:00:00Z',
    ...o,
  });

  it('recentNotes keeps the opened order, up to 5, without done, snoozed or due-only notes', () => {
    const opened = Array.from({ length: 6 }, (_, i) => note(i + 1));
    const done = note(10, { status: 'done' });
    const snoozed = note(11, { snoozedUntil: '2026-10-30' });
    const dueNeverOpened = note(12, { dueDate: '2026-10-20', status: 'todo' });
    const ids = [done.id, snoozed.id, 'deleted', ...opened.map((n) => n.id).reverse()];
    const out = recentNotes([...opened, done, snoozed, dueNeverOpened], ids, '2026-10-25');
    expect(out.map((n) => n.title)).toEqual(['note 6', 'note 5', 'note 4', 'note 3', 'note 2']);
  });

  it('skips snoozed notes among recents and due/overdue picks', () => {
    const snoozedRecent = note(1, { snoozedUntil: '2026-10-30' });
    const snoozedDue = note(2, {
      dueDate: '2026-10-20',
      status: 'todo',
      snoozedUntil: '2026-10-30',
    });
    const openRecent = note(3);
    const out = continueNotes(
      [snoozedRecent, snoozedDue, openRecent],
      [snoozedRecent.id, openRecent.id],
      '2026-10-25',
    );
    expect(out.map((n) => n.id)).toEqual([openRecent.id]);
  });

  it('skips done notes among recents', () => {
    const doneRecent = note(1, { status: 'done' });
    const openRecent = note(2);
    const out = continueNotes(
      [doneRecent, openRecent],
      [doneRecent.id, openRecent.id],
      '2026-10-25',
    );
    expect(out.map((n) => n.id)).toEqual([openRecent.id]);
  });

  it('caps at 8: 5 recents first, then due/overdue notes not already shown', () => {
    const recents = Array.from({ length: 6 }, (_, i) => note(i + 1));
    const due = Array.from({ length: 5 }, (_, i) =>
      note(i + 20, { dueDate: '2026-10-20', status: 'todo' }),
    );
    const ids = recents.map((n) => n.id);
    const out = continueNotes([...recents, ...due], ids, '2026-10-25');
    expect(out.length).toBe(8);
    expect(out.slice(0, 5).map((n) => n.id)).toEqual(ids.slice(0, 5));
    expect(out.slice(5).every((n) => n.dueDate !== null)).toBe(true);
  });
});
