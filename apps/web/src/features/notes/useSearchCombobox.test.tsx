import { EMPTY_FILTER, type NoteFilter, type Taxonomy } from '@notes/shared';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { rankCategories } from './categoryRank';
import { useSearchCombobox } from './useSearchCombobox';

const taxonomy: Taxonomy = {
  categories: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'לקוחות',
      deleted: false,
      importance: null,
      color: 'blue',
      pinned: false,
      tags: [],
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'לקוחיים',
      deleted: false,
      importance: null,
      color: 'green',
      pinned: false,
      tags: [],
    },
  ],
};
const key = (k: string) =>
  ({
    key: k,
    preventDefault: () => {},
    nativeEvent: { isComposing: false },
  }) as unknown as KeyboardEvent<HTMLInputElement>;

function setup(filter: NoteFilter, extra: Partial<Parameters<typeof useSearchCombobox>[0]> = {}) {
  const onChange = vi.fn();
  const hook = renderHook(() =>
    useSearchCombobox({
      filter,
      onChange,
      taxonomy,
      notes: [],
      ranked: rankCategories([], taxonomy.categories),
      onOpenNote: undefined,
      onSmartSearch: undefined,
      pending: false,
      ...extra,
    }),
  );
  return { ...hook, onChange };
}

afterEach(cleanup);

describe('useSearchCombobox', () => {
  it('arrow keys open the panel and cycle the active row', () => {
    const { result } = setup({ ...EMPTY_FILTER, text: 'לקוח' });
    expect(result.current.rows.length).toBeGreaterThan(1);
    act(() => result.current.onKeyDown(key('ArrowDown')));
    expect(result.current.showPanel).toBe(true);
    expect(result.current.active).toBe(0);
    act(() => result.current.onKeyDown(key('ArrowUp')));
    expect(result.current.active).toBe(result.current.rows.length - 1);
  });

  it('Enter picks the active row and closes; Escape closes', () => {
    const { result, onChange } = setup({ ...EMPTY_FILTER, text: 'לקוח' });
    act(() => result.current.onKeyDown(key('ArrowDown')));
    act(() => result.current.onKeyDown(key('Escape')));
    expect(result.current.showPanel).toBe(false);
    act(() => result.current.onKeyDown(key('ArrowDown')));
    act(() => result.current.onKeyDown(key('Enter')));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(result.current.showPanel).toBe(false);
  });

  it('Enter with no match sends the text to smart search, unless pending', () => {
    const onSmartSearch = vi.fn();
    const { result } = setup({ ...EMPTY_FILTER, text: 'zzzz' }, { onSmartSearch });
    act(() => result.current.onKeyDown(key('Enter')));
    expect(onSmartSearch).toHaveBeenCalledWith('zzzz');
    const pendingSearch = vi.fn();
    const p = setup(
      { ...EMPTY_FILTER, text: 'zzzz' },
      { onSmartSearch: pendingSearch, pending: true },
    );
    act(() => p.result.current.onKeyDown(key('Enter')));
    expect(pendingSearch).not.toHaveBeenCalled();
  });
});
