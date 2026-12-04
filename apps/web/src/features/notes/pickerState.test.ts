import { describe, expect, it } from 'vite-plus/test';
import {
  NEW_CATEGORY,
  toggle,
  withAdded,
  withCategories,
  withToggledNewCategory,
  withToggledTag,
  type Picked,
} from './pickerState';

const empty: Picked = { categoryIds: [], tagIds: [], newCategories: [], newTags: [] };
const cat = (id: string, tagIds: string[]) => ({
  id,
  name: id,
  deleted: false,
  importance: null,
  color: 'blue' as const,
  pinned: false,
  tags: tagIds.map((t) => ({ id: t, categoryId: id, name: t, deleted: false })),
});

describe('pickerState', () => {
  it('toggle adds and removes', () => {
    expect(toggle(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('dropping a category drops its tags', () => {
    const v = { ...empty, categoryIds: ['c1'], tagIds: ['t1', 'x'] };
    expect(withCategories(v, [cat('c1', ['t1'])], []).tagIds).toEqual(['x']);
  });

  it('selecting a tag links its category', () => {
    expect(withToggledTag(empty, 'c1', 't1')).toMatchObject({
      categoryIds: ['c1'],
      tagIds: ['t1'],
    });
  });

  it('un-offering a new category drops its new tags', () => {
    const v = { ...empty, newCategories: ['n'], newTags: [{ categoryName: 'n', name: 'x' }] };
    expect(withToggledNewCategory(v, 'n')).toMatchObject({ newCategories: [], newTags: [] });
  });

  it('withAdded creates a category once, or a tag in an existing/new category', () => {
    const u = [cat('c1', [])];
    const v = withAdded(empty, u, NEW_CATEGORY, 'n');
    expect(withAdded(v, u, NEW_CATEGORY, 'n')).toBe(v);
    expect(withAdded(empty, u, 'c1', 't').newTags).toEqual([{ categoryId: 'c1', name: 't' }]);
    expect(withAdded(empty, u, 'n', 't').newTags).toEqual([{ categoryName: 'n', name: 't' }]);
  });
});
