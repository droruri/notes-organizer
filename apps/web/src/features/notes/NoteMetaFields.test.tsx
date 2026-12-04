import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_NOTE_FORM, EMPTY_SUGGESTION, type HideableField, type Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { initDraft } from './noteDraft';
import { NoteMetaFields } from './NoteMetaFields';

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
