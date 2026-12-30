import type { Taxonomy } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { makeNote } from './noteFixture';
import { noteCategories, toCategoryOrder } from './noteCategories';

const cat = (id: string): Taxonomy['categories'][number] => ({
  id,
  name: `cat-${id}`,
  deleted: false,
  importance: null,
  color: 'green',
  pinned: false,
  tags: [],
});

const categories: Taxonomy['categories'] = [cat('a'), cat('b'), cat('c')];
const taxonomy: Taxonomy = { categories };
const order = toCategoryOrder(taxonomy);

describe('noteCategories', () => {
  it('returns the note categories in taxonomy order, not note order', () => {
    const note = makeNote(1, { categoryIds: ['c', 'a'] });
    expect(noteCategories(note, order).map((c) => c.id)).toEqual(['a', 'c']);
  });

  it('drops unknown ids and duplicates', () => {
    const note = makeNote(2, { categoryIds: ['b', 'zzz', 'b'] });
    expect(noteCategories(note, order).map((c) => c.id)).toEqual(['b']);
  });

  it('returns the same array while the note and the order are unchanged', () => {
    const note = makeNote(3, { categoryIds: ['a'] });
    expect(noteCategories(note, order)).toBe(noteCategories(note, order));
  });

  it('recomputes when the taxonomy order changes', () => {
    const note = makeNote(4, { categoryIds: ['a'] });
    const before = noteCategories(note, order);
    const renamed = toCategoryOrder({ categories: [cat('a')] });
    const after = noteCategories(note, renamed);
    expect(after).not.toBe(before);
    expect(after.map((c) => c.id)).toEqual(['a']);
  });
});
