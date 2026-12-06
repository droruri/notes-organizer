import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { EMPTY_FILTER, type Note, type NoteSort, type Workspace } from '@notes/shared';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api, ApiNetworkError } from '../../lib/api';

const net = vi.hoisted(() => ({ online: true, failure: vi.fn() }));
vi.mock('../offline/useOnline', () => ({
  useOnline: () => net.online,
  reportNetworkFailure: net.failure,
}));

import { useNoteListState } from './useNoteListState';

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

const NOTE_SORT: NoteSort = 'newest';

const ws = (id: string, defaultFilter: Workspace['defaultFilter'] = null): Workspace => ({
  id,
  name: id,
  isDefault: false,
  defaultFilter,
});

function setup(props: Partial<Parameters<typeof useNoteListState>[0]> = {}) {
  return renderHook(
    (p: Partial<Parameters<typeof useNoteListState>[0]>) =>
      useNoteListState({
        notes: [note],
        taxonomy: { categories: [] },
        workspaces: [ws('a'), ws('b')],
        workspace: undefined,
        todayMode: false,
        sort: NOTE_SORT,
        allWorkspaces: false,
        ...p,
      }),
    { wrapper: wrapper(), initialProps: props },
  );
}

beforeEach(() => {
  net.online = true;
  net.failure.mockClear();
  vi.restoreAllMocks();
});

describe('useNoteListState', () => {
  it('lists notes, or Today groups in Today mode', () => {
    expect(setup().result.current.visible).toHaveLength(1);
    expect(setup().result.current.groups).toBeNull();
    const today = setup({ todayMode: true }).result.current;
    expect(today.visible).toEqual([]);
    expect(today.groups).not.toBeNull();
  });

  it('resets the filter to the new workspace default when the workspace changes', () => {
    const a = ws('a');
    const b = ws('b', { ...EMPTY_FILTER, unreadLinksOnly: true });
    const { result, rerender } = setup({ workspace: a });
    act(() => result.current.setFilter({ ...EMPTY_FILTER, text: 'x' }));
    expect(result.current.filter.text).toBe('x');
    rerender({ workspace: b });
    expect(result.current.filter.unreadLinksOnly).toBe(true);
    expect(result.current.filter.text).toBe('');
  });

  it('scopes to the workspace unless across all workspaces', () => {
    const other = { ...note, id: 'x', workspaceId: 'zzz' };
    const own = setup({ notes: [note, other], workspace: ws(note.workspaceId) });
    expect(own.result.current.inWorkspace).toHaveLength(1);
    const all = setup({
      notes: [note, other],
      workspace: ws(note.workspaceId),
      allWorkspaces: true,
    });
    expect(all.result.current.inWorkspace).toHaveLength(2);
    expect(all.result.current.workspaceNames?.size).toBe(2);
  });

  it('smart search success sets the filter and marks it understood', async () => {
    const filter = { ...EMPTY_FILTER, unreadLinksOnly: true };
    vi.spyOn(api, 'filterFromText').mockResolvedValue({ filter });
    const { result } = setup();
    act(() => result.current.smartSearch('unread'));
    await waitFor(() => expect(result.current.isUnderstood).toBe(true));
    expect(result.current.filter).toEqual(filter);
    expect(result.current.smartPending).toBe(false);
  });

  it('smart search failure raises a notice tied to the text, and reports network errors', async () => {
    vi.spyOn(api, 'filterFromText').mockRejectedValue(new ApiNetworkError());
    const { result } = setup();
    act(() => result.current.setFilter({ ...EMPTY_FILTER, text: 'q' }));
    act(() => result.current.smartSearch('q'));
    await waitFor(() => expect(result.current.smartNotice).toBe('failed'));
    expect(net.failure).toHaveBeenCalled();
    act(() => result.current.setFilter({ ...EMPTY_FILTER, text: 'other' }));
    expect(result.current.smartNotice).toBeNull();
  });

  it('smart search offline raises the offline notice without calling the API', () => {
    net.online = false;
    const spy = vi.spyOn(api, 'filterFromText');
    const { result } = setup();
    act(() => result.current.setFilter({ ...EMPTY_FILTER, text: 'q' }));
    act(() => result.current.smartSearch('q'));
    expect(result.current.smartNotice).toBe('offline');
    expect(spy).not.toHaveBeenCalled();
  });
});
