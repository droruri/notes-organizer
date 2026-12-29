import type { Note, Taxonomy } from '@notes/shared';

type NoteCategory = Taxonomy['categories'][number];
export type CategoryOrder = Map<string, { c: NoteCategory; i: number }>;

export const toCategoryOrder = (taxonomy: Taxonomy): CategoryOrder =>
  new Map(taxonomy.categories.map((c, i) => [c.id, { c, i }]));

// Per note, the categories in taxonomy order. Cached per note object and per category map, so a
// card keeps the same `categories` array while its note and the taxonomy are unchanged.
const categoriesCache = new WeakMap<Note, { order: CategoryOrder; cats: NoteCategory[] }>();
export function noteCategories(note: Note, order: CategoryOrder): NoteCategory[] {
  const hit = categoriesCache.get(note);
  if (hit && hit.order === order) return hit.cats;
  const cats = [...new Set(note.categoryIds)]
    .flatMap((id) => order.get(id) ?? [])
    .sort((a, b) => a.i - b.i)
    .map(({ c }) => c);
  categoriesCache.set(note, { order, cats });
  return cats;
}
