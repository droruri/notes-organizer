import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Note, NoteStatus } from '@notes/shared';
import { i18n } from '../../lib/i18n';
import { BoardList } from './BoardList';
import { setDensity } from './density';

vi.mock('../offline/syncStatus', () => ({ useNotesSync: vi.fn(() => ({})) }));

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(() => {
  cleanup();
  setDensity('comfortable');
});

const note = (n: number, status: NoteStatus | null): Note => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  clientId: `00000000-0000-4000-9000-00000000000${n}`,
  title: `Note ${n}`,
  body: '',
  status,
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
  updatedAt: '2026-10-01T00:00:00Z',
});

const props = {
  taxonomy: { categories: [] },
  today: '2026-10-25',
  onOpen: () => {},
  onStatus: () => {},
  hiddenStatuses: [] as NoteStatus[],
};

describe('BoardList', () => {
  it('groups by status, drops drafts and status-less notes, and counts in the switch', () => {
    render(
      <BoardList
        {...props}
        visible={[
          note(1, 'todo'),
          note(2, 'todo'),
          note(3, 'done'),
          note(4, 'draft'),
          note(5, null),
        ]}
      />,
    );
    screen.getByRole('radio', { name: 'To do (2)' });
    screen.getByRole('radio', { name: 'In progress (0)' });
    screen.getByRole('radio', { name: 'Done (1)' });
    expect(screen.queryByText('Note 4')).toBeNull();
    expect(screen.queryByText('Note 5')).toBeNull();
    screen.getByText('Note 3');
    expect(screen.getAllByText('Nothing here.')).toHaveLength(1);
  });

  it('omits In progress when hidden and unused, keeps it when used', () => {
    const { rerender } = render(
      <BoardList {...props} hiddenStatuses={['in_progress']} visible={[note(1, 'todo')]} />,
    );
    expect(screen.queryByRole('radio', { name: /In progress/ })).toBeNull();
    rerender(
      <BoardList {...props} hiddenStatuses={['in_progress']} visible={[note(2, 'in_progress')]} />,
    );
    screen.getByRole('radio', { name: 'In progress (1)' });
  });

  it('shows the empty message with no tracked notes', () => {
    render(<BoardList {...props} visible={[note(4, 'draft'), note(5, null)]} />);
    screen.getByText('No tasks yet. A note with a status shows up here.');
  });

  it('switches the shown column', () => {
    render(<BoardList {...props} visible={[note(1, 'todo'), note(3, 'done')]} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Done (1)' }));
    expect(screen.getByRole('radio', { name: 'Done (1)' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('region', { name: 'Done' }).className).toContain('flex');
    expect(screen.getByRole('region', { name: 'To do' }).className).toContain('hidden');
  });

  it('shows note cards with their category and tags in the columns', () => {
    const category = {
      id: '00000000-0000-4000-b000-000000000001',
      name: 'Home',
      color: 'blue' as const,
      importance: null,
      pinned: false,
      deleted: false,
      tags: [
        {
          id: '00000000-0000-4000-c000-000000000001',
          name: 'garden',
          categoryId: '00000000-0000-4000-b000-000000000001',
          deleted: false,
        },
      ],
    };
    render(
      <BoardList
        {...props}
        taxonomy={{ categories: [category] }}
        visible={[
          {
            ...note(1, 'todo'),
            categoryIds: [category.id],
            tagIds: [category.tags[0]?.id ?? ''],
          },
        ]}
      />,
    );
    const column = within(screen.getByRole('region', { name: 'To do' }));
    column.getByTestId('note-list');
    column.getByText('Home');
    column.getByText('garden');
  });

  it('gives rows in compact density', () => {
    setDensity('compact');
    render(<BoardList {...props} visible={[note(1, 'todo')]} />);
    expect(screen.queryByTestId('note-list')).toBeNull();
    screen.getByText('Note 1');
  });
});
