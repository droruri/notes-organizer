import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { SortSelect } from './SortSelect';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('SortSelect', () => {
  it('reports a picked sort', () => {
    const onChange = vi.fn();
    render(<SortSelect value="urgency" onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), {
      target: { value: 'newest' },
    });
    expect(onChange).toHaveBeenCalledWith('newest');
  });

  it('ignores a value that is not a sort option', () => {
    const onChange = vi.fn();
    render(<SortSelect value="urgency" onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), {
      target: { value: 'bogus' },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
