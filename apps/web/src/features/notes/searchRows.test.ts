import { EMPTY_FILTER, type Taxonomy } from '@notes/shared';
import { describe, expect, it, vi } from 'vite-plus/test';
import { rankCategories } from './categoryRank';
import { buildRows } from './searchRows';
import { buildTitleIndex, suggest } from './suggest';

const C1 = '11111111-1111-4111-8111-111111111111';
const C2 = '22222222-2222-4222-8222-222222222222';
const cat = (id: string, name: string): Taxonomy['categories'][number] => ({
  id,
  name,
  deleted: false,
  importance: null,
  color: 'blue',
  pinned: false,
  tags: [],
});
const taxonomy: Taxonomy = { categories: [cat(C1, 'לקוחות'), cat(C2, 'לקוחיים')] };
const t = (key: string) => key;

describe('buildRows', () => {
  const result = suggest('לקוח', {
    titles: buildTitleIndex([]),
    taxonomy,
    ranked: rankCategories([], taxonomy.categories),
  });

  it('keeps every category row on wide screens', () => {
    const rows = buildRows(result, {
      filter: { ...EMPTY_FILTER, text: 'לקוח' },
      onChange: vi.fn(),
      t,
      wide: true,
    });
    expect(rows.map((r) => r.key)).toEqual([`c-${C1}`, `c-${C2}`]);
    expect(rows.every((r) => r.noteId === undefined)).toBe(true);
  });

  it('picking a category row adds it to the filter and clears the text', () => {
    const onChange = vi.fn();
    const rows = buildRows(result, {
      filter: { ...EMPTY_FILTER, text: 'לקוח' },
      onChange,
      t,
      wide: true,
    });
    rows[0]?.pick?.();
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ text: '', categoryIds: [C1] }));
  });
});
