import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_NOTE_FORM, EMPTY_SUGGESTION, type HideableField, type Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { ChecklistConvertButton } from './ChecklistConvertButton';
import { EditorActions } from './EditorActions';
import { EditorFooter } from './EditorFooter';
import { initDraft } from './noteDraft';
import { NoteMetaFields } from './NoteMetaFields';
import { RemindField } from './RemindField';
import { WorkspaceSelect } from './WorkspaceSelect';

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

describe('RemindField', () => {
  it('reports changes and clears', () => {
    const onChange = vi.fn();
    render(<RemindField value="2026-01-01T10:00" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(onChange).toHaveBeenCalledWith('');
  });
  it('has no clear button when empty', () => {
    render(<RemindField value="" onChange={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('WorkspaceSelect', () => {
  it('lists workspaces and reports the pick', () => {
    const onChange = vi.fn();
    const ws = [
      { id: 'a', name: 'Home' },
      { id: 'b', name: 'Work' },
    ];
    render(<WorkspaceSelect value="a" workspaces={ws as never} onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'b' } });
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('ChecklistConvertButton', () => {
  it('shows the count, or Undo', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <ChecklistConvertButton undo={false} count={3} onClick={onClick} />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByRole('button').textContent).toContain('3');
    rerender(<ChecklistConvertButton undo count={3} onClick={onClick} />);
    expect(screen.getByRole('button').textContent).toBe(i18n.t('notes.checklist.undo'));
  });
});

describe('EditorActions', () => {
  it('disables Submit when it cannot submit, and cancels', () => {
    const onCancel = vi.fn();
    render(<EditorActions busy={false} canSubmit={false} onCancel={onCancel} />);
    expect((screen.getByText(i18n.t('notes.submit')) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText(i18n.t('notes.cancel')));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('NoteMetaFields', () => {
  const draft = initDraft({ note, suggestion: EMPTY_SUGGESTION });
  it('renders nothing when every field is hidden', () => {
    const hidden = new Set<HideableField>(['dueDate', 'importance', 'urgency']);
    const { container } = render(
      <NoteMetaFields
        draft={draft}
        noteForm={DEFAULT_NOTE_FORM}
        hidden={hidden}
        dispatch={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
  it('dispatches a due date change', () => {
    const dispatch = vi.fn();
    render(
      <NoteMetaFields
        draft={draft}
        noteForm={DEFAULT_NOTE_FORM}
        hidden={new Set()}
        dispatch={dispatch}
      />,
    );
    fireEvent.change(screen.getByLabelText(i18n.t('notes.dueDate')), {
      target: { value: '2026-02-03' },
    });
    expect(dispatch).toHaveBeenCalledWith({ type: 'dueDate', value: '2026-02-03' });
  });
});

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
