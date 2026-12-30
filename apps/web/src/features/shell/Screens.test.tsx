import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { i18n } from '../../lib/i18n';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Note } from '@notes/shared';
import { api } from '../../lib/api';
import { AuthContext } from '../auth/authContext';
import { recordOpen } from '../notes/recent';

vi.mock('../../lib/noteStore', () => ({ syncNotes: vi.fn(async () => []) }));
vi.mock('../notes/NotesScreen', () => ({ NotesScreen: () => <p>notes list</p> }));
vi.mock('../users/UsersScreen', () => ({ UsersScreen: () => <p>users screen</p> }));

import { syncNotes } from '../../lib/noteStore';
import { Screens } from './Screens';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function Url() {
  const { pathname, search } = useLocation();
  return <output data-testid="url">{pathname + search}</output>;
}

const renderAt = (path: string, isAdmin: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={{ state: 'allowed', isAdmin, signOut: async () => {} }}>
        <MemoryRouter initialEntries={[path]}>
          <Screens />
          <Url />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

describe('Screens routes', () => {
  it('shows the notes list to a non-admin at /users', () => {
    renderAt('/users', false);
    expect(screen.getByText('notes list')).toBeTruthy();
  });

  it('shows Users to an admin at /users', async () => {
    renderAt('/users', true);
    expect(await screen.findByText('users screen')).toBeTruthy();
  });

  it('opens the More sheet from the tab bar', () => {
    renderAt('/', false);
    fireEvent.click(screen.getByRole('button', { name: i18n.t('app.menu') }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByRole('menuitem', { name: i18n.t('auth.signOut') })).toBeTruthy();
  });

  it('opens a new note from the tab bar and keeps the list view in the URL', () => {
    renderAt('/?view=today', false);
    const [addButton] = screen.getAllByRole('button', { name: i18n.t('notes.add') });
    if (!addButton) throw new Error('new-note button missing from the tab bar');
    fireEvent.click(addButton);
    expect(screen.getByTestId('url').textContent).toBe('/new?view=today');
  });

  it('redirects unknown paths to the notes list', () => {
    renderAt('/nope', true);
    expect(screen.getByText('notes list')).toBeTruthy();
  });
});

describe('Screens Today badge', () => {
  const today = new Date().toLocaleDateString('en-CA');
  const note = (id: string, workspaceId: string, o: Partial<Note> = {}): Note => ({
    id,
    clientId: id,
    title: null,
    body: 'x',
    status: 'todo',
    workspaceId,
    importance: null,
    urgency: null,
    dueDate: today,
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
    ...o,
  });

  it('counts overdue + due today of the current workspace only', async () => {
    vi.spyOn(api, 'workspaces').mockResolvedValue([
      { id: 'a', name: 'A', isDefault: true, defaultFilter: null },
      { id: 'b', name: 'B', isDefault: false, defaultFilter: null },
    ]);
    vi.mocked(syncNotes).mockResolvedValue([
      note('1', 'a'),
      note('2', 'a', { dueDate: '2000-01-01' }),
      note('3', 'a', { status: 'done' }),
      note('4', 'b'),
    ]);
    renderAt('/', false);
    expect(
      (await screen.findAllByRole('button', { name: i18n.t('today.badge', { count: 2 }) })).length,
    ).toBeGreaterThan(0);
  });

  it('lists only the current workspace among the recent notes', async () => {
    vi.spyOn(api, 'workspaces').mockResolvedValue([
      { id: 'a', name: 'A', isDefault: true, defaultFilter: null },
      { id: 'b', name: 'B', isDefault: false, defaultFilter: null },
    ]);
    vi.mocked(syncNotes).mockResolvedValue([
      note('1', 'a', { title: 'mine' }),
      note('2', 'b', { title: 'theirs' }),
    ]);
    recordOpen('1', 1);
    recordOpen('2', 2);
    renderAt('/', false);
    expect(await screen.findByRole('button', { name: 'mine' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'theirs' })).toBeNull();
  });
});
