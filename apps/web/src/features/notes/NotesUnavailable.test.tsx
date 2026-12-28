import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import type { OutboxEntry } from '../offline/outbox';
import { NotesUnavailable } from './NotesUnavailable';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const entry: OutboxEntry = {
  clientId: 'a',
  body: 'Buy milk',
  createdAt: '2026-01-01T00:00:00Z',
  hasAudio: false,
};

describe('NotesUnavailable', () => {
  it('shows the error while online, without the waiting list', () => {
    render(
      <NotesUnavailable online outbox={[entry]} onDelete={vi.fn()} detail={null} onAdd={vi.fn()} />,
    );
    expect(screen.getByText('Something went wrong. Try again.')).toBeTruthy();
    expect(screen.queryByText('Buy milk')).toBeNull();
  });

  it('shows the offline notice and the waiting list, and still lets the user add a note', () => {
    const onAdd = vi.fn();
    const onDelete = vi.fn(() => true);
    render(
      <NotesUnavailable
        online={false}
        outbox={[entry]}
        onDelete={onDelete}
        detail={null}
        onAdd={onAdd}
      />,
    );
    expect(screen.getByText(/You're offline/)).toBeTruthy();
    expect(screen.getByText('Buy milk')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }));
    expect(onDelete).toHaveBeenCalledWith([entry.clientId]);
    fireEvent.click(screen.getByRole('button', { name: 'New note' }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});
