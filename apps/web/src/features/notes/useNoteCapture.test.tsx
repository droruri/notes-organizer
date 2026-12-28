import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { EMPTY_SUGGESTION, type Note, type NoteCreated } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api, ApiNetworkError } from '../../lib/api';

const store = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown) => void store.set(k, v),
  del: async (k: string) => void store.delete(k),
}));
const net = vi.hoisted(() => ({ online: true }));
vi.mock('../offline/useOnline', () => ({
  useOnline: () => net.online,
}));
vi.mock('../share/shareTarget', () => ({ clearShare: vi.fn() }));

import { addToOutbox, readOutbox } from '../offline/outbox';
import type { NotesToastsHandle } from './NotesToasts';
import { useNoteCapture } from './useNoteCapture';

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
const draft: NoteCreated = { note, suggestion: EMPTY_SUGGESTION };

function setup() {
  const onDraft = vi.fn(async () => undefined);
  const goBack = vi.fn();
  const showOffline = vi.fn();
  const showQueuedDeleted = vi.fn();
  const handle: NotesToastsHandle = {
    showImported: vi.fn(),
    showSavedIn: vi.fn(),
    showOffline,
    showQueuedDeleted,
    showDeleted: vi.fn(),
    showSnoozed: vi.fn(),
    hideSnoozed: vi.fn(),
  };
  const toasts = { current: handle };
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useNoteCapture({ workspace: undefined, onDraft, toasts, goBack }), {
    wrapper,
  });
  return { ...hook, onDraft, goBack, showOffline, showQueuedDeleted };
}

beforeEach(() => {
  localStorage.clear();
  store.clear();
  net.online = true;
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

describe('useNoteCapture', () => {
  it('sends text online and hands the draft on', async () => {
    const spy = vi.spyOn(api, 'createNote').mockResolvedValue(draft);
    const { result, onDraft } = setup();
    act(() => result.current.setText('hi'));
    act(() => result.current.submitText());
    await waitFor(() => expect(onDraft).toHaveBeenCalledWith(draft));
    expect(spy.mock.calls[0]?.[0]).toMatchObject({ body: 'hi' });
    expect(readOutbox()).toEqual([]);
  });

  it('queues the note without calling the API when the device is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const spy = vi.spyOn(api, 'createNote');
    const { result, goBack, showOffline } = setup();
    act(() => result.current.setText('later'));
    act(() => result.current.submitText());
    await waitFor(() => expect(goBack).toHaveBeenCalled());
    expect(spy).not.toHaveBeenCalled();
    expect(readOutbox()).toMatchObject([{ body: 'later' }]);
    expect(result.current.outbox).toHaveLength(1);
    expect(result.current.text).toBe('');
    expect(showOffline).toHaveBeenCalledWith('saved');
  });

  it('still tries the server inside the failure window, and queues if it is still down', async () => {
    net.online = false;
    const spy = vi.spyOn(api, 'createNote').mockResolvedValue(draft);
    const { result, onDraft } = setup();
    act(() => result.current.setText('retry'));
    act(() => result.current.submitText());
    await waitFor(() => expect(onDraft).toHaveBeenCalledWith(draft));
    expect(spy).toHaveBeenCalledOnce();
    expect(readOutbox()).toEqual([]);
  });

  it('sends a voice note when the device is online, and queues it when offline', async () => {
    const spy = vi.spyOn(api, 'createVoiceNote').mockResolvedValue(draft);
    const first = setup();
    act(() => first.result.current.submitVoice(new Blob(['a'])));
    await waitFor(() => expect(first.onDraft).toHaveBeenCalledWith(draft));
    expect(spy).toHaveBeenCalledOnce();

    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const second = setup();
    act(() => second.result.current.submitVoice(new Blob(['b'])));
    await waitFor(() => expect(second.goBack).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledOnce();
    expect(readOutbox()).toMatchObject([{ body: '' }]);
  });

  it('queues on a network error with the same clientId, and resend removes it', async () => {
    const spy = vi
      .spyOn(api, 'createNote')
      .mockRejectedValueOnce(new ApiNetworkError('down'))
      .mockResolvedValue(draft);
    const { result, onDraft } = setup();
    act(() => result.current.setText('flaky'));
    act(() => result.current.submitText());
    await waitFor(() => expect(result.current.outbox).toHaveLength(1));
    const entry = result.current.outbox[0];
    expect(entry?.clientId).toBe(spy.mock.calls[0]?.[0].clientId);

    if (!entry) throw new Error('no entry');
    await act(() => result.current.sendQueued(entry, entry.body));
    expect(spy.mock.calls[1]?.[0].clientId).toBe(entry.clientId);
    expect(onDraft).toHaveBeenCalledWith(draft, false);
    expect(readOutbox()).toEqual([]);
    expect(result.current.outbox).toEqual([]);
  });

  it('drops a queued voice note whose recording is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const clientId = crypto.randomUUID();
    await addToOutbox({ clientId, body: '' }, new Blob(['a']));
    store.clear();
    const { result, onDraft } = setup();
    const entry = result.current.outbox[0];
    if (!entry) throw new Error('no entry');
    await act(() => result.current.sendQueued(entry, ''));
    expect(warn).toHaveBeenCalledWith('outbox: recording missing; dropping note');
    expect(readOutbox()).toEqual([]);
    expect(onDraft).not.toHaveBeenCalled();
  });

  it('deletes queued notes with an undo toast, and restores them', async () => {
    await addToOutbox({ clientId: '00000000-0000-4000-8000-000000000a01', body: 'one' });
    const { result, showQueuedDeleted } = setup();
    const ids = ['00000000-0000-4000-8000-000000000a01'];
    let ok = false;
    act(() => {
      ok = result.current.deleteQueued(ids);
    });
    expect(ok).toBe(true);
    expect(result.current.outbox).toEqual([]);
    expect(showQueuedDeleted).toHaveBeenCalledWith(ids);
    act(() => result.current.restoreQueued(ids));
    expect(result.current.outbox).toHaveLength(1);
  });

  it('keeps the note and shows a notice when storage refuses the delete', async () => {
    await addToOutbox({ clientId: '00000000-0000-4000-8000-000000000a02', body: 'one' });
    const { result, showOffline, showQueuedDeleted } = setup();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    let ok = true;
    act(() => {
      ok = result.current.deleteQueued(['00000000-0000-4000-8000-000000000a02']);
    });
    expect(ok).toBe(false);
    expect(showOffline).toHaveBeenCalledWith('deleteFailed');
    expect(showQueuedDeleted).not.toHaveBeenCalled();
    expect(result.current.outbox).toHaveLength(1);
  });
});
