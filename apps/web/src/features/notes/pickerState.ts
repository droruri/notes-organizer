import type { NewTag, Taxonomy } from '@notes/shared';

type Tag = Taxonomy['categories'][number]['tags'][number];

export type Picked = {
  categoryIds: string[];
  tagIds: string[];
  newCategories: string[];
  newTags: NewTag[];
  /** Names Claude offered as new categories; chips stay toggleable even when not selected. */
  offeredCategories?: string[];
  /** Existing category ids Claude suggested (or the note's own on edit); UI-only like `offeredCategories`. */
  suggestedCategoryIds?: string[];
};

export const NEW_CATEGORY = '';

export const byName = new Intl.Collator('he', { numeric: true }).compare;

export const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

export type UsableCategory = Taxonomy['categories'][number];

/** Live categories and their tags, sorted by name. */
export const usableCategories = (taxonomy: Taxonomy): UsableCategory[] =>
  taxonomy.categories
    .filter((c) => !c.deleted)
    .map((c) => ({ ...c, tags: [...c.tags].sort((a, b) => byName(a.name, b.name)) }))
    .sort((a, b) => byName(a.name, b.name));

/** Names offered as new categories: Claude's plus the ones already added. */
export const offeredNames = (value: Picked): string[] =>
  [
    ...(value.offeredCategories ?? []),
    ...value.newCategories.filter((n) => !(value.offeredCategories ?? []).includes(n)),
  ].sort(byName);

/** Dropping a category drops its tags too. */
export function withCategories(
  value: Picked,
  usable: UsableCategory[],
  categoryIds: string[],
): Picked {
  const dropped = usable
    .filter((c) => value.categoryIds.includes(c.id) && !categoryIds.includes(c.id))
    .flatMap((c) => c.tags.map((tag) => tag.id));
  return { ...value, categoryIds, tagIds: value.tagIds.filter((x) => !dropped.includes(x)) };
}

/** Picking a tag links its category too. */
export function withToggledTag(value: Picked, categoryId: string, id: string): Picked {
  const selecting = !value.tagIds.includes(id);
  return {
    ...value,
    tagIds: toggle(value.tagIds, id),
    categoryIds:
      selecting && !value.categoryIds.includes(categoryId)
        ? [...value.categoryIds, categoryId]
        : value.categoryIds,
  };
}

export const withToggledNewCategory = (value: Picked, n: string): Picked =>
  value.newCategories.includes(n)
    ? {
        ...value,
        newCategories: value.newCategories.filter((x) => x !== n),
        newTags: value.newTags.filter((tag) => !('categoryName' in tag && tag.categoryName === n)),
      }
    : { ...value, newCategories: [...value.newCategories, n] };

/** Adds a new category (target is NEW_CATEGORY) or a new tag in `target`; no-op for blank/duplicate. */
export function withAdded(
  value: Picked,
  usable: UsableCategory[],
  target: string,
  name: string,
): Picked {
  if (target === NEW_CATEGORY) {
    return value.newCategories.includes(name)
      ? value
      : { ...value, newCategories: [...value.newCategories, name] };
  }
  const tag: NewTag = usable.some((c) => c.id === target)
    ? { categoryId: target, name }
    : { categoryName: target, name };
  return { ...value, newTags: [...value.newTags, tag] };
}

export type TagRow = {
  key: string;
  /** Set on category rows; the offered and unplaced rows hold no selectable tags. */
  categoryId?: string;
  label: string;
  tags: Tag[];
  newTags: NewTag[];
  hidden?: string;
};

/** Tag rows to render; on phones a row stays visible while it holds a selection. */
export function buildTagRows(
  usable: UsableCategory[],
  offered: string[],
  value: Picked,
  isInline: (id: string) => boolean,
): TagRow[] {
  const inCategory = (id: string) =>
    value.newTags.filter((tag) => 'categoryId' in tag && tag.categoryId === id);
  const holdsSelection = (c: UsableCategory) =>
    c.tags.some((tag) => value.tagIds.includes(tag.id)) || inCategory(c.id).length > 0;
  const placed = (tag: NewTag) =>
    'categoryId' in tag
      ? usable.some((c) => c.id === tag.categoryId)
      : offered.includes(tag.categoryName);
  return [
    ...usable.map((c) => ({
      key: c.id,
      categoryId: c.id,
      label: c.name,
      hidden: isInline(c.id) || holdsSelection(c) ? '' : 'max-sm:hidden',
      tags: c.tags.filter((tag) => !tag.deleted),
      newTags: inCategory(c.id),
    })),
    ...offered.map((n) => ({
      key: `offered-${n}`,
      label: n,
      tags: [],
      newTags: value.newTags.filter((tag) => 'categoryName' in tag && tag.categoryName === n),
    })),
    { key: 'unplaced', label: '', tags: [], newTags: value.newTags.filter((tag) => !placed(tag)) },
  ].filter((row) => row.tags.length + row.newTags.length > 0);
}
