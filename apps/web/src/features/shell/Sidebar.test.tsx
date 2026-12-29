import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Note, Workspace } from '@notes/shared';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { recordOpen } from '../notes/recent';
import { Sidebar } from './Sidebar';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Sidebar', () => {
  it('switches workspace in one click and highlights the current one', () => {
    const onSwitch = vi.fn();
    const workspaces: Workspace[] = [
      { id: 'a', name: 'Alpha', isDefault: true, defaultFilter: null },
      { id: 'b', name: 'Beta', isDefault: false, defaultFilter: null },
    ];
    render(
      <MemoryRouter>
        <Sidebar
          workspaces={workspaces}
          currentId="a"
          onSwitch={onSwitch}
          onManage={vi.fn()}
          onPick={vi.fn()}
          onSignOut={vi.fn()}
          isAdmin={false}
          notes={[]}
          today="2026-10-25"
          dueCount={0}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Alpha' }).getAttribute('aria-current')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onSwitch).toHaveBeenCalledWith('b');
    expect(screen.getByRole('menuitem', { name: i18n.t('auth.signOut') })).toBeTruthy();
  });

  it('shows the due count on the Today row', () => {
    render(
      <MemoryRouter>
        <Sidebar
          workspaces={[]}
          currentId={undefined}
          onSwitch={vi.fn()}
          onManage={vi.fn()}
          onPick={vi.fn()}
          onSignOut={vi.fn()}
          isAdmin={false}
          notes={[]}
          today="2026-10-25"
          dueCount={4}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: i18n.t('today.badge', { count: 4 }) })).toBeTruthy();
  });

  it('marks Today active on /?view=today and not Notes, and the reverse on /', () => {
    const active = (entry: string) => {
      const { unmount } = render(
        <MemoryRouter initialEntries={[entry]}>
          <Sidebar
            workspaces={[]}
            currentId={undefined}
            onSwitch={vi.fn()}
            onManage={vi.fn()}
            onPick={vi.fn()}
            onSignOut={vi.fn()}
            isAdmin={false}
            notes={[]}
            today="2026-10-25"
            dueCount={0}
          />
        </MemoryRouter>,
      );
      const names = screen
        .getAllByRole('button')
        .filter((b) => b.getAttribute('aria-current') === 'page')
        .map((b) => b.textContent);
      unmount();
      return names;
    };
    expect(active('/?view=today')).toEqual([i18n.t('today.title')]);
    expect(active('/')).toEqual([i18n.t('notes.title')]);
  });

  const note = (i: number, o: Partial<Note> = {}): Note => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    clientId: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`,
    title: `note ${i}`,
    body: '',
    status: null,
    workspaceId: '00000000-0000-4000-a000-000000000000',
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
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-02T00:00:00Z',
    ...o,
  });
  const Where = () => {
    const { pathname, search } = useLocation();
    return <output>{pathname + search}</output>;
  };
  const renderWith = (notes: Note[], isAdmin = false, entry = '/') =>
    render(
      <MemoryRouter initialEntries={[entry]}>
        <Sidebar
          workspaces={[]}
          currentId={undefined}
          onSwitch={vi.fn()}
          onManage={vi.fn()}
          onPick={vi.fn()}
          onSignOut={vi.fn()}
          isAdmin={isAdmin}
          notes={notes}
          today="2026-10-25"
          dueCount={0}
        />
        <Where />
      </MemoryRouter>,
    );
  const recentSection = () => screen.queryByRole('region', { name: i18n.t('sidebar.recent') });

  it('hides the recent section when no note can be shown', () => {
    const done = note(1, { status: 'done' });
    recordOpen(done.id, 1);
    renderWith([done, note(2)]);
    expect(recentSection()).toBeNull();
  });

  it('lists recently opened notes newest first and opens one, keeping the query', () => {
    const notes = [note(1), note(2), note(3, { snoozedUntil: '2026-10-30' })];
    notes.forEach((n, i) => recordOpen(n.id, i));
    renderWith(notes, false, '/?view=board');
    const rows = () => within(recentSection() ?? document.body).getAllByRole('button');
    expect(rows().map((b) => b.textContent)).toEqual(['note 2', 'note 1']);
    fireEvent.click(screen.getByRole('button', { name: 'note 1' }));
    expect(screen.getByRole('status').textContent).toBe(`/notes/${notes[0]?.id}?view=board`);
    expect(screen.getByRole('button', { name: 'note 1' }).getAttribute('aria-current')).toBe(
      'page',
    );
    const first = notes[0];
    if (!first) throw new Error('expected a note');
    act(() => recordOpen(first.id, 10));
    expect(rows().map((b) => b.textContent)).toEqual(['note 1', 'note 2']);
  });

  it('keeps every destination reachable, in order: new note, recent, workspaces, more', () => {
    recordOpen(note(1).id, 1);
    const { container } = renderWith([note(1)], true);
    for (const key of ['notes.title', 'today.title', 'chat.open']) {
      screen.getByRole('button', { name: i18n.t(key) });
    }
    for (const key of ['import.open', 'taxonomy.menu', 'users.menu', 'auth.signOut']) {
      screen.getByRole('menuitem', { name: i18n.t(key) });
    }
    screen.getByRole('group', { name: i18n.t('language.label') });
    const text = container.textContent ?? '';
    const order = ['notes.add', 'sidebar.recent', 'workspaces.menu', 'sidebar.more'].map((key) =>
      text.indexOf(i18n.t(key)),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
  });
});
