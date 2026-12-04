import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Picked } from './pickerState';
import { NewTaxonomyForm } from './NewTaxonomyForm';

const empty: Picked = { categoryIds: [], tagIds: [], newCategories: [], newTags: [] };

afterEach(cleanup);

describe('NewTaxonomyForm', () => {
  it('adds a new category when the target is the new-category option', () => {
    const onChange = vi.fn();
    render(<NewTaxonomyForm usable={[]} value={empty} onChange={onChange} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  קטגוריה  ' } });
    fireEvent.click(screen.getByRole('button'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ newCategories: ['קטגוריה'] }));
  });

  it('ignores a blank name and clears the input after a valid add', () => {
    const onChange = vi.fn();
    render(<NewTaxonomyForm usable={[]} value={empty} onChange={onChange} />);
    const input = screen.getByRole('textbox');
    fireEvent.click(screen.getByRole('button'));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'תג' } });
    fireEvent.click(screen.getByRole('button'));
    expect(onChange).toHaveBeenCalledTimes(1);
    if (!(input instanceof HTMLInputElement)) throw new Error('expected an input');
    expect(input.value).toBe('');
  });
});
