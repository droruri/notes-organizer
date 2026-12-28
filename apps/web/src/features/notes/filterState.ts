import { EMPTY_FILTER, type NoteFilter, type SavedFilter } from '@notes/shared';

export const toggle = <T>(list: T[], x: T): T[] =>
  list.includes(x) ? list.filter((y) => y !== x) : [...list, x];

/** How many filter fields (besides the search text) are set. */
export const activeCount = (filter: NoteFilter) =>
  Object.entries(filter).filter(
    ([key, value]) => key !== 'text' && (Array.isArray(value) ? value.length > 0 : Boolean(value)),
  ).length;

/** Whether a filter equals the saved default, ignoring the search text. */
const comparable = (f: NoteFilter) =>
  JSON.stringify(
    Object.entries(f)
      .filter(([key]) => key !== 'text')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, Array.isArray(value) ? [...value].sort() : value]),
  );
export const matchesDefault = (filter: NoteFilter, saved: SavedFilter | null) =>
  comparable({ ...EMPTY_FILTER, ...filter }) === comparable({ ...EMPTY_FILTER, ...saved });
