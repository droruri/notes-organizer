import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { WorkspaceSelect } from './WorkspaceSelect';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('WorkspaceSelect', () => {
  it('lists workspaces and reports the pick', () => {
    const onChange = vi.fn();
    const ws = [
      { id: 'a', name: 'Home' },
      { id: 'b', name: 'Work' },
    ];
    render(<WorkspaceSelect value="a" workspaces={ws as never} onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
