import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { OutboxList } from './OutboxList';
import type { OutboxEntry } from './outbox';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const entry = (clientId: string, body: string, hasAudio = false): OutboxEntry => ({
  clientId,
  body,
  createdAt: '2026-01-01T00:00:00Z',
  hasAudio,
});

describe('OutboxList', () => {
  it('deletes one note by its named button and moves focus to the list', () => {
    const onDelete = vi.fn().mockReturnValue(true);
    render(
      <OutboxList entries={[entry('a', 'Buy milk'), entry('b', '', true)]} onDelete={onDelete} />,
    );
    expect(screen.getByRole('button', { name: 'Delete Voice note' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }));
    expect(onDelete).toHaveBeenCalledWith(['a']);
    expect(document.activeElement).toBe(screen.getByRole('list'));
  });

  it('shows "Delete all" only with 2+ notes and deletes them in one call', () => {
    const onDelete = vi.fn().mockReturnValue(true);
    const { rerender } = render(<OutboxList entries={[entry('a', 'x')]} onDelete={onDelete} />);
    expect(screen.queryByText('Delete all')).toBeNull();
    rerender(<OutboxList entries={[entry('a', 'x'), entry('b', 'y')]} onDelete={onDelete} />);
    fireEvent.click(screen.getByText('Delete all'));
    expect(onDelete).toHaveBeenCalledWith(['a', 'b']);
  });

  it('opens a note and disables delete while busy', () => {
    const onOpen = vi.fn();
    render(<OutboxList entries={[entry('a', 'x')]} onDelete={vi.fn()} onOpen={onOpen} disabled />);
    fireEvent.click(screen.getByText('x'));
    expect(onOpen).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete x' }).hasAttribute('disabled')).toBe(true);
  });
});
