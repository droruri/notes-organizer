import type { Taxonomy } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { buildConfirm, namesOf, tagLabel, type Row } from './proposal';

const base = {
  categoryIds: [],
  tagIds: [],
  newCategories: [],
  newTags: [],
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  importance: null,
  urgency: null,
  title: null,
  workspaceId: null,
  tracksStatus: true,
  unreadLinks: [],
  checklist: [],
};
const rows: Row[] = [
  {
    body: 'a',
    suggestion: {
      ...base,
      newCategories: ['Home'],
      newTags: [{ categoryName: 'Home', name: 'Chores' }],
    },
  },
  { body: 'b', suggestion: { ...base, newCategories: ['home'] } },
];

describe('tagLabel', () => {
  it('uses the category name for a new tag and looks up an existing category by id', () => {
    const taxonomy: Taxonomy = { categories: [] };
    expect(tagLabel({ categoryName: 'Home', name: 'Chores' }, taxonomy)).toBe('Chores · Home');
    expect(tagLabel({ categoryId: 'gone', name: 'Q3' }, taxonomy)).toBe('Q3 · ');
  });
});

describe('namesOf', () => {
  it('dedupes new categories case-insensitively', () => {
    expect(namesOf(rows).categories).toEqual(['home']);
    expect(namesOf(rows).tags).toHaveLength(1);
  });
});

describe('buildConfirm', () => {
  it('keeps only selected rows and drops excluded categories and their tags', () => {
    const body = buildConfirm(rows, new Set([0]), {
      categories: new Set(['home']),
      tags: new Set(),
    });
    expect(body.categories).toEqual([]);
    expect(body.notes).toHaveLength(1);
    expect(body.notes[0]?.newTags).toEqual([]);
    expect(body.notes[0]?.newCategories).toEqual([]);
  });
});
