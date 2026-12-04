import type { NoteFilter } from '@notes/shared';
import type { suggest } from './suggest';

export type Row = {
  key: string;
  label: string;
  kind: string;
  color?: string;
  /** Set on note rows: opening a note is handled by the combobox (it blurs the input). */
  noteId?: string;
  pick: () => void;
};

type Result = NonNullable<ReturnType<typeof suggest>>;

/** Suggestion rows for a search result; phones get 5 (2 taxonomy + 3 notes) to fit above the keyboard. */
export function buildRows(
  result: Result,
  o: {
    filter: NoteFilter;
    onChange: (next: NoteFilter) => void;
    t: (key: string) => string;
    wide: boolean;
  },
): Row[] {
  const { filter, onChange, t } = o;
  const clear = { text: '' };
  const catRows: Row[] = result.categories.map(({ category: c }) => ({
    key: `c-${c.id}`,
    label: c.name,
    kind: t('filters.suggestCategory'),
    color: c.color,
    pick: () =>
      onChange({
        ...filter,
        ...clear,
        categoryIds: filter.categoryIds.includes(c.id)
          ? filter.categoryIds
          : [...filter.categoryIds, c.id],
      }),
  }));
  const tagRows: Row[] = result.tags.map(({ tag, categoryName }) => ({
    key: `t-${tag.id}`,
    label: `${tag.name} · ${categoryName}`,
    kind: t('filters.suggestTag'),
    pick: () =>
      onChange({
        ...filter,
        ...clear,
        tagIds: filter.tagIds.includes(tag.id) ? filter.tagIds : [...filter.tagIds, tag.id],
      }),
  }));
  const noteRows: Row[] = result.notes.map((n) => ({
    key: `n-${n.id}`,
    label: n.title,
    kind: t('filters.suggestNote'),
    noteId: n.id,
    pick: () => {},
  }));
  return o.wide
    ? [...catRows, ...tagRows, ...noteRows]
    : [...[...catRows, ...tagRows].slice(0, 2), ...noteRows.slice(0, 3)];
}
