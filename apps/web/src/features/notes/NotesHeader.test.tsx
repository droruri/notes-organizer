import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { NotesHeader } from './NotesHeader';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const handlers = () => ({ onChat: vi.fn(), onRecord: vi.fn(), onNew: vi.fn(), onQuick: vi.fn() });

describe('NotesHeader', () => {
  it('shows the title and wires the chat and record buttons', () => {
    const h = handlers();
    render(<NotesHeader title="Inbox" count={3} quickActions={[]} {...h} />);
    expect(screen.getByRole('heading', { name: 'Inbox' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(h.onChat).toHaveBeenCalledOnce();
    expect(h.onRecord).toHaveBeenCalledOnce();
  });

  it('shows a single quick action with its label and reports it', () => {
    const h = handlers();
    render(<NotesHeader title="Inbox" count={0} quickActions={['import']} {...h} />);
    fireEvent.click(screen.getByRole('button', { name: 'Import notes' }));
    expect(h.onQuick).toHaveBeenCalledWith('import');
  });

  it('makes several quick actions icon-only, each labelled for screen readers', () => {
    const h = handlers();
    render(<NotesHeader title="Inbox" count={0} quickActions={['workspaces', 'import']} {...h} />);
    const workspaces = screen.getByRole('button', { name: 'Workspaces' });
    expect(workspaces.getAttribute('data-quick-action')).toBe('workspaces');
    fireEvent.click(screen.getByRole('button', { name: 'New note' }));
    expect(h.onNew).toHaveBeenCalledOnce();
  });
});
