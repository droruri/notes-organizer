import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { RemindField } from './RemindField';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('RemindField', () => {
  it('reports changes and clears', () => {
    const onChange = vi.fn();
    render(<RemindField value="2026-01-01T10:00" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(onChange).toHaveBeenCalledWith('');
  });
  it('has no clear button when empty', () => {
    render(<RemindField value="" onChange={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
