import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { OutboxDialog } from './OutboxDialog';
import type { OutboxEntry } from './outbox';

afterEach(cleanup);

// The editor reads the settings query, so the dialog needs a client.
const renderDialog = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const entry: OutboxEntry = {
  clientId: crypto.randomUUID(),
  body: 'call the plumber',
  createdAt: '2026-01-01T00:00:00.000Z',
  hasAudio: false,
};
const taxonomy = { categories: [], tags: [] };

/** Like `NotesDialogs`: the dialog is mounted only while notes wait. */
function Host({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState([entry]);
  return (
    <>
      <button type="button" onClick={() => setEntries([entry])}>
        undo
      </button>
      {entries.length > 0 && (
        <OutboxDialog
          entries={entries}
          taxonomy={taxonomy}
          onSend={vi.fn()}
          onDelete={(ids) => {
            setEntries((all) => all.filter((e) => !ids.includes(e.clientId)));
            return true;
          }}
          onClose={onClose}
        />
      )}
    </>
  );
}

describe('OutboxDialog', () => {
  it('lists items, opens one in the editor and sends it on confirm', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    renderDialog(
      <OutboxDialog
        entries={[entry]}
        taxonomy={taxonomy}
        onSend={onSend}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText('call the plumber'));
    expect(screen.queryByText('הצעה של Claude')).toBeNull();
    const body = screen.getAllByRole('textbox')[1];
    if (!body) throw new Error('no body field');
    fireEvent.change(body, { target: { value: 'call the plumber at 5' } });
    const form = body.closest('form');
    if (!form) throw new Error('no form');
    fireEvent.submit(form);
    await waitFor(() => expect(onSend).toHaveBeenCalledWith(entry, 'call the plumber at 5'));
  });

  it('shows an error and stays open when sending fails', async () => {
    const onSend = vi.fn().mockRejectedValue(new Error('down'));
    renderDialog(
      <OutboxDialog
        entries={[entry]}
        taxonomy={taxonomy}
        onSend={onSend}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByText('call the plumber'));
    const form = screen.getByRole('dialog').querySelector('form');
    if (!form) throw new Error('no form');
    fireEvent.submit(form);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('closes after the last delete, pops its history entry, and can reopen', () => {
    const onClose = vi.fn();
    const back = vi.spyOn(window.history, 'back');
    renderDialog(<Host onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'מחיקת call the plumber' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
    // Not "dismissed", so an undo shows the dialog again.
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('undo'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    back.mockRestore();
  });

  it('stays open when the delete fails', () => {
    renderDialog(
      <OutboxDialog
        entries={[entry]}
        taxonomy={taxonomy}
        onSend={vi.fn()}
        onDelete={() => false}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'מחיקת call the plumber' }));
    expect(screen.getByText('call the plumber')).toBeTruthy();
  });
});
