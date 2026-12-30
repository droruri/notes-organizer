import type { Taxonomy } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { makeNote } from './noteFixture';
import { deletedStyle, noteTags } from './noteTags';

const tag = (id: string, categoryId: string) => ({
  id,
  name: `tag-${id}`,
  categoryId,
  deleted: false,
});

const categories: Taxonomy['categories'] = [
  {
    id: 'c1',
    name: 'one',
    deleted: false,
    importance: null,
    color: 'green',
    pinned: false,
    tags: [tag('t1', 'c1'), tag('t2', 'c1')],
  },
  {
    id: 'c2',
    name: 'two',
    deleted: false,
    importance: null,
    color: 'blue',
    pinned: false,
    tags: [tag('t3', 'c2')],
  },
];

describe('noteTags', () => {
  it('returns only the note tags, in taxonomy order', () => {
    const note = makeNote(1, { tagIds: ['t3', 't1'] });
    expect(noteTags(note, categories).map((t) => t.id)).toEqual(['t1', 't3']);
  });

  it('returns nothing when the note has no tags', () => {
    expect(noteTags(makeNote(2), categories)).toEqual([]);
  });
});

describe('deletedStyle', () => {
  it('strikes through deleted items and adds no class otherwise', () => {
    expect(deletedStyle(true)).toBe('line-through opacity-60');
    expect(deletedStyle(false)).toBe('');
  });
});
