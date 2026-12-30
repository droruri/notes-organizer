import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { NoteCardActions } from './NoteCardActions';

const base: Note = {
  id: '22222222-2222-4222-8222-222222222222',
  clientId: '33333333-3333-4333-8333-333333333333',
  title: 'Groceries',
  body: '',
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
  createdAt: '2026-10-20T10:00:00Z',
  updatedAt: '2026-10-20T10:00:00Z',
};

function renderActions(
  overrides: Partial<Parameters<typeof NoteCardActions>[0]> = {},
  note: Note = base,
) {
  const props = {
    note,
    today: '2026-10-25',
    onStatus: vi.fn(),
    hiddenStatuses: [],
    statusPending: false,
    canSnooze: true,
    onSnoozeClick: vi.fn(),
    ...overrides,
  };
  render(<NoteCardActions {...props} />);
  return props;
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('NoteCardActions', () => {
  it('advances status and offers mark-done and snooze on an open note', () => {
    const props = renderActions();
    const advance = i18n.t('notes.status.advance', {
      current: i18n.t('notes.status.todo'),
      next: i18n.t('notes.status.in_progress'),
    });
    fireEvent.click(screen.getByRole('button', { name: advance }));
    expect(props.onStatus).toHaveBeenCalledWith(base, 'in_progress');
    fireEvent.click(screen.getByRole('button', { name: i18n.t('notes.status.markDone') }));
    expect(props.onStatus).toHaveBeenLastCalledWith(base, 'done');
    fireEvent.click(screen.getByRole('button', { name: i18n.t('snooze.button') }));
    expect(props.onSnoozeClick).toHaveBeenCalledTimes(1);
  });

  it('hides mark-done when the done status is hidden', () => {
    renderActions({ hiddenStatuses: ['done'] });
    expect(screen.queryByRole('button', { name: i18n.t('notes.status.markDone') })).toBeNull();
  });

  it('hides snooze when the card cannot snooze', () => {
    renderActions({ canSnooze: false });
    expect(screen.queryByRole('button', { name: i18n.t('snooze.button') })).toBeNull();
  });

  it('disables the status buttons while a save is in flight', () => {
    renderActions({ statusPending: true });
    const advance = i18n.t('notes.status.advance', {
      current: i18n.t('notes.status.todo'),
      next: i18n.t('notes.status.in_progress'),
    });
    expect(screen.getByRole('button', { name: advance })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: i18n.t('notes.status.markDone') })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('shows no mark-done on a done note, only the status button', () => {
    renderActions({}, { ...base, status: 'done' });
    expect(screen.queryByRole('button', { name: i18n.t('notes.status.markDone') })).toBeNull();
  });

  it('renders nothing for a note with no tracked status and no snooze', () => {
    const { container } = render(
      <NoteCardActions
        note={{ ...base, status: null }}
        today="2026-10-25"
        onStatus={vi.fn()}
        hiddenStatuses={[]}
        statusPending={false}
        canSnooze={false}
        onSnoozeClick={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});
