import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { NotesToasts, type NotesToastsHandle } from './NotesToasts';

beforeEach(async () => {
  await i18n.changeLanguage('en');
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function setup() {
  const ref = createRef<NotesToastsHandle>();
  const onUndoQueuedDelete = vi.fn();
  const onSaveFailedChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotesToasts
        ref={ref}
        outboxCount={0}
        onShowUnread={vi.fn()}
        onUndoSnooze={vi.fn()}
        onUndoQueuedDelete={onUndoQueuedDelete}
        onSaveFailedChange={onSaveFailedChange}
      />
    </QueryClientProvider>,
  );
  return { ref, onUndoQueuedDelete, onSaveFailedChange };
}

describe('NotesToasts: notes deleted from the device', () => {
  it('offers undo for 5 seconds', () => {
    const { ref } = setup();
    act(() => ref.current?.showQueuedDeleted(['a']));
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(screen.getByText('Note deleted')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText('Note deleted')).toBeNull();
  });

  it('undoes the whole delete and closes', () => {
    const { ref, onUndoQueuedDelete } = setup();
    act(() => ref.current?.showQueuedDeleted(['a', 'b']));
    expect(screen.getByText('2 notes deleted')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndoQueuedDelete).toHaveBeenCalledWith(['a', 'b']);
    expect(screen.queryByText('2 notes deleted')).toBeNull();
  });

  it('shows a failed delete without flagging a failed save', () => {
    const { ref, onSaveFailedChange } = setup();
    act(() => ref.current?.showOffline('deleteFailed'));
    expect(screen.getByText('Could not delete from this device.')).toBeTruthy();
    expect(onSaveFailedChange).not.toHaveBeenCalledWith(true);
  });
});
