import type { Note } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { boardGroups } from './boardGroups';
import { makeNote } from './noteFixture';

describe('boardGroups', () => {
  it('drops drafts and status-less notes and keeps the order within a column', () => {
    const notes: Note[] = [
      makeNote(1, { status: 'done' }),
      makeNote(2, { status: 'draft' }),
      makeNote(3, { status: 'todo' }),
      makeNote(4, { status: null }),
      makeNote(5, { status: 'todo' }),
    ];
    const groups = boardGroups(notes);
    expect(groups.todo.map((n) => n.body)).toEqual(['note 3', 'note 5']);
    expect(groups.in_progress).toEqual([]);
    expect(groups.done.map((n) => n.body)).toEqual(['note 1']);
  });
});
