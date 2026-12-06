import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { type Note } from '@notes/shared';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api } from '../../lib/api';

const net = vi.hoisted(() => ({ online: true, failure: vi.fn() }));
vi.mock('../offline/useOnline', () => ({
  useOnline: () => net.online,
  reportNetworkFailure: net.failure,
}));

import { useNoteCardActions } from './useNoteCardActions';
import type { NotesToastsHandle } from './NotesToasts';

const note: Note = {
  id: '00000000-0000-4000-8000-000000000001',
  clientId: '00000000-0000-4000-8000-100000000001',
  title: null,
  body: 'hi',
  status: 'todo',
  workspaceId: '00000000-0000-4000-8000-0000000000f1',
  importance: null,
  urgency: null,
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: [],
  categoryIds: [],
  tagIds: [],
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function wrapper() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

function setup() {
  const open = vi.fn();
  const goBack = vi.fn();
  const handle: NotesToastsHandle = {
    showImported: vi.fn(),
    showSavedIn: vi.fn(),
    showOffline: vi.fn(),
    showDeleted: vi.fn(),
    showSnoozed: vi.fn(),
    hideSnoozed: vi.fn(),
  };
  const hook = renderHook(() => useNoteCardActions({ open, toasts: { current: handle }, goBack }), {
    wrapper: wrapper(),
  });
  return { ...hook, open, goBack, handle };
}

beforeEach(() => vi.restoreAllMocks());

describe('useNoteCardActions', () => {
  it('keeps callback identities stable across re-renders', () => {
    const { result, rerender } = setup();
    const first = [
      result.current.onOpen,
      result.current.onStatus,
      result.current.onSnooze,
      result.current.onToggleItem,
    ];
    rerender();
    expect([
      result.current.onOpen,
      result.current.onStatus,
      result.current.onSnooze,
      result.current.onToggleItem,
    ]).toEqual(first);
    first.forEach((fn, i) =>
      expect(fn).toBe(
        [
          result.current.onOpen,
          result.current.onStatus,
          result.current.onSnooze,
          result.current.onToggleItem,
        ][i],
      ),
    );
  });

  it('opens a note through the latest open', () => {
    const { result, open } = setup();
    act(() => result.current.onOpen(note));
    expect(open).toHaveBeenCalledWith(`/notes/${note.id}`);
  });

  it('tracks pendingId while a status change is in flight, and flags failure', async () => {
    let reject: (e: Error) => void = () => undefined;
    vi.spyOn(api, 'updateNote').mockReturnValue(new Promise((_, r) => (reject = r)));
    const { result } = setup();
    act(() => result.current.onStatus(note, 'done'));
    await waitFor(() => expect(result.current.pendingId).toBe(note.id));
    act(() => reject(new Error('boom')));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.pendingId).toBeUndefined();
    act(() => result.current.clearErrors());
    await waitFor(() => expect(result.current.failed).toBe(false));
  });

  it('shows the snooze toast, and hides it on undo', async () => {
    vi.spyOn(api, 'updateNote').mockResolvedValue(note);
    const { result, handle } = setup();
    act(() => result.current.onSnooze(note, '2026-02-01'));
    await waitFor(() => expect(handle.showSnoozed).toHaveBeenCalledWith(note.id, '2026-02-01'));
    act(() => result.current.snoozeNote(note.id, null, true));
    await waitFor(() => expect(handle.hideSnoozed).toHaveBeenCalled());
  });

  it('deletes, leaves the page and shows the toast', async () => {
    vi.spyOn(api, 'deleteNote').mockResolvedValue(undefined as never);
    const { result, goBack, handle } = setup();
    act(() => result.current.removeNote(note.id));
    await waitFor(() => expect(handle.showDeleted).toHaveBeenCalledWith(note.id));
    expect(goBack).toHaveBeenCalled();
  });
});
