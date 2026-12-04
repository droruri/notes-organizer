import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Picked, TagRow } from './pickerState';
import { TagRows } from './TagRows';

const C1 = '11111111-1111-4111-8111-111111111111';
const T1 = '44444444-4444-4444-8444-444444444444';
const value: Picked = { categoryIds: [], tagIds: [T1], newCategories: [], newTags: [] };
const rows: TagRow[] = [
  {
    key: C1,
    categoryId: C1,
    label: 'לקוחות',
    tags: [{ id: T1, categoryId: C1, name: 'דחוף', deleted: false }],
    newTags: [],
  },
  {
    key: 'new',
    label: '',
    tags: [],
    newTags: [{ categoryName: 'חדש', name: 'תג חדש' }],
    hidden: 'hidden',
  },
];

afterEach(cleanup);

describe('TagRows', () => {
  it('toggles an existing tag by its category and id', () => {
    const onToggleTag = vi.fn();
    render(
      <TagRows rows={rows} value={value} onToggleTag={onToggleTag} onRemoveNewTag={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'דחוף' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'דחוף' }));
    expect(onToggleTag).toHaveBeenCalledWith(C1, T1);
  });

  it('removes an unplaced new tag and hides its row when hidden', () => {
    const onRemoveNewTag = vi.fn();
    const { container } = render(
      <TagRows rows={rows} value={value} onToggleTag={vi.fn()} onRemoveNewTag={onRemoveNewTag} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /תג חדש/ }));
    expect(onRemoveNewTag).toHaveBeenCalledWith(rows[1]?.newTags[0]);
    expect(container.querySelectorAll('fieldset.hidden')).toHaveLength(1);
  });
});
