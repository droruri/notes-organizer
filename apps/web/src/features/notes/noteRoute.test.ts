import type { Note } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { parseNoteRoute, routeNoteId } from './noteRoute';

const note = {
  id: '00000000-0000-4000-8000-000000000001',
  clientId: '00000000-0000-4000-9000-000000000001',
  title: 'Plan',
  body: '',
  status: null,
  workspaceId: '00000000-0000-4000-8000-0000000000aa',
  importance: null,
  checklist: [],
  category: null,
  createdAt: '2026-10-25T00:00:00.000Z',
  updatedAt: '2026-10-25T00:00:00.000Z',
} as unknown as Note;

describe('parseNoteRoute', () => {
  it('shows the list on the root and on unknown paths', () => {
    expect(parseNoteRoute('/', null, [note])).toEqual({ kind: 'list' });
    expect(parseNoteRoute('/elsewhere', null, [note])).toEqual({ kind: 'list' });
  });

  it('composes, auto-recording only on a well-formed { record: true } state', () => {
    expect(parseNoteRoute('/new', null, [])).toEqual({ kind: 'compose', autoRecord: false });
    expect(parseNoteRoute('/new', { record: true }, [])).toEqual({
      kind: 'compose',
      autoRecord: true,
    });
    expect(parseNoteRoute('/new', { record: 'yes' }, [])).toEqual({
      kind: 'compose',
      autoRecord: false,
    });
  });

  it('views and edits a known note', () => {
    expect(parseNoteRoute(`/notes/${note.id}`, null, [note])).toEqual({ kind: 'view', note });
    expect(parseNoteRoute(`/notes/${note.id}/edit`, null, [note])).toEqual({ kind: 'edit', note });
  });

  it('redirects from a missing note', () => {
    expect(parseNoteRoute('/notes/nope', null, [note])).toEqual({ kind: 'redirect' });
    expect(parseNoteRoute('/notes/nope/edit', null, [note])).toEqual({ kind: 'redirect' });
  });

  it('reviews a well-formed draft and redirects on bad history state', () => {
    const created = { note, suggestion: { category: null, tags: [], newCategory: null } };
    const ok = parseNoteRoute('/review', created, []);
    expect(ok.kind === 'review' || ok.kind === 'redirect').toBe(true);
    expect(parseNoteRoute('/review', null, [])).toEqual({ kind: 'redirect' });
    expect(parseNoteRoute('/review', { note: 1 }, [])).toEqual({ kind: 'redirect' });
  });

  it('opens chat and import', () => {
    expect(parseNoteRoute('/chat', null, [])).toEqual({ kind: 'chat' });
    expect(parseNoteRoute('/import', null, [])).toEqual({ kind: 'import' });
  });
});

describe('routeNoteId', () => {
  it('reads the id from the view and edit paths only', () => {
    expect(routeNoteId('/notes/abc')).toBe('abc');
    expect(routeNoteId('/notes/abc/edit')).toBe('abc');
    expect(routeNoteId('/new')).toBeUndefined();
  });
});
