import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { EditorFooter } from './EditorFooter';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const ID = '00000000-0000-4000-8000-000000000001';
const note: Note = {
  id: ID,
  clientId: ID,
  title: null,
  body: 'x',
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
  createdAt: '',
  updatedAt: '',
};

describe('EditorFooter', () => {
  const setup = (over: Partial<Parameters<typeof EditorFooter>[0]> = {}) => {
    const onDelete = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditorFooter
          note={note}
          today="2026-11-06"
          snoozedUntil={null}
          failed={false}
          canReanalyze={false}
          onDelete={onDelete}
          onSnooze={vi.fn()}
          onSuggestion={vi.fn()}
          {...over}
        />
      </QueryClientProvider>,
    );
    return onDelete;
  };
  it('deletes, and hides Re-analyze unless allowed', () => {
    const onDelete = setup();
    expect(screen.queryByText(i18n.t('notes.reanalyze'))).toBeNull();
    fireEvent.click(screen.getByText(i18n.t('notes.delete')));
    expect(onDelete).toHaveBeenCalled();
  });
  it('shows the error notice when failed', () => {
    setup({ failed: true });
    expect(screen.getByText(i18n.t('notes.error'))).toBeTruthy();
  });
  it('opens the snooze sheet and reports a pick', () => {
    const onSnooze = vi.fn();
    setup({ onSnooze });
    fireEvent.click(screen.getByText(i18n.t('snooze.button')));
    fireEvent.click(screen.getByRole('button', { name: /Tomorrow/ }));
    expect(onSnooze).toHaveBeenCalledWith('2026-11-07');
  });
});
