import {
  DEFAULT_NOTE_FORM,
  HideableField,
  MAX_TITLE_LENGTH,
  type Note,
  type NoteEdit,
  type Suggestion,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../api';
import { Icon } from '../../ui/Icon';
import { NavBar } from '../../ui/NavBar';
import { Attachments } from '../attachments/Attachments';
import { AudioPlayer } from './AudioPlayer';
import { ChecklistEdit } from './ChecklistItems';
import { checklistProgress, linesToItems } from './checklist';
import { LinkPreviews } from './LinkPreview';
import { UnreadLinkChips } from './UnreadLinkChips';
import { updatedDate } from './formatDate';
import { draftReducer, hasSuggestedContent, initDraft, toEdit } from './noteDraft';
import { ChecklistConvertButton } from './ChecklistConvertButton';
import { EditorActions } from './EditorActions';
import { EditorFooter } from './EditorFooter';
import { NoteFields } from './NoteFields';

const field = 'field';

type NoteEditorProps = {
  note: Note;
  /** The viewer's local day; enables the Snooze button. */
  today?: string | undefined;
  suggestion: Suggestion;
  taxonomy: Taxonomy;
  busy: boolean;
  failed: boolean;
  onSubmit: (edit: NoteEdit) => void;
  onCancel: () => void;
  /** Show the Re-analyze button; omit for notes that are not stored yet (import rows). */
  canReanalyze?: boolean | undefined;
  onDelete?: (() => void) | undefined;
  /** Show the attachments with an "Add file" button; omit for notes that are not stored yet. */
  attachable?: boolean | undefined;
  /** Files to upload to the note on open (a share from compose). */
  initialFiles?: File[] | undefined;
  /** Offer the workspace select when there is a choice; omit for notes that are not stored yet. */
  workspaces?: readonly Workspace[] | undefined;
};

/** Review a draft or edit a note: change any field, re-ask Claude, save, or delete. */
export function NoteEditor({
  note,
  suggestion,
  taxonomy,
  busy,
  failed,
  onSubmit,
  onCancel,
  canReanalyze,
  onDelete,
  attachable,
  initialFiles,
  workspaces = [],
  today,
}: NoteEditorProps) {
  const { t, i18n } = useTranslation();
  const updated = updatedDate(note.createdAt, note.updatedAt, i18n.language);
  const [d, dispatch] = useReducer(draftReducer, { note, suggestion }, initDraft);
  const { title, body, items, undoBody, unreadLinks, snoozedUntil } = d;
  // Claude's items win over the body's own lines; the body changes only on tap.
  const bodyItems = d.aiChecklist.length >= 2 ? d.aiChecklist : linesToItems(body);
  const canChecklist =
    undoBody === null && checklistProgress(body) === null && bodyItems.length >= 2;
  const settings = useSettings();
  const noteForm = settings.data?.noteForm ?? DEFAULT_NOTE_FORM;
  const hidden = new Set<HideableField>(noteForm.hiddenFields);
  const hasSuggestion = hasSuggestedContent(suggestion);
  const isDraft = note.status === 'draft';

  const submit = () => onSubmit(toEdit(d, note, { multiWorkspace: workspaces.length > 1 }));

  return (
    <form
      className="enter-rise flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <NavBar
        title={isDraft ? t('notes.reviewTitle') : t('notes.editTitle')}
        onBack={onCancel}
        action={<EditorActions busy={busy} canSubmit={body.trim() !== ''} onCancel={onCancel} />}
      />
      {/* A draft review sets Claude's suggestions beside the text where there is room. */}
      <div className="@container">
        <div
          className={`grid gap-5 ${isDraft ? '@lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @lg:items-start' : ''}`}
        >
          <div className="flex min-w-0 flex-col gap-5">
            {!hidden.has('title') && (
              <label className="label">
                {t('notes.noteTitle')}
                <input
                  value={title}
                  onChange={(e) => dispatch({ type: 'title', value: e.target.value })}
                  maxLength={MAX_TITLE_LENGTH}
                  dir="auto"
                  className={`${field} text-fg`}
                />
              </label>
            )}
            {(canChecklist || undoBody !== null) && (
              <ChecklistConvertButton
                undo={undoBody !== null}
                count={bodyItems.length}
                onClick={() => dispatch({ type: 'toggleChecklistConversion', items: bodyItems })}
              />
            )}
            <label className="label">
              {t('notes.body')}
              <textarea
                value={body}
                onChange={(e) => dispatch({ type: 'body', value: e.target.value })}
                rows={5}
                dir="auto"
                className={`${field} text-[1.0625rem] text-fg`}
              />
            </label>
            <ChecklistEdit items={items} onChange={(value) => dispatch({ type: 'items', value })} />
            {unreadLinks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <UnreadLinkChips links={unreadLinks} />
              </div>
            )}
            <LinkPreviews body={body} />
            {note.hasAudio && <AudioPlayer noteId={note.id} />}
            {attachable && (
              <Attachments
                noteId={note.id}
                attachments={note.attachments}
                editable
                initialFiles={initialFiles}
              />
            )}
          </div>
          <div
            data-slot={isDraft ? 'suggestions' : undefined}
            className="flex min-w-0 flex-col gap-5"
          >
            {isDraft && hasSuggestion && (
              <span className="marker inline-flex items-center gap-1 self-start">
                <Icon name="spark" size={13} />
                {t('notes.suggested')}
              </span>
            )}
            <NoteFields
              draft={d}
              isDraft={isDraft}
              taxonomy={taxonomy}
              workspaces={workspaces}
              noteForm={noteForm}
              hidden={hidden}
              dispatch={dispatch}
            />
          </div>
        </div>
      </div>
      <EditorFooter
        note={note}
        today={today}
        snoozedUntil={snoozedUntil}
        failed={failed}
        canReanalyze={canReanalyze}
        onDelete={onDelete}
        onSnooze={(value) => dispatch({ type: 'snoozedUntil', value })}
        onSuggestion={(next) => dispatch({ type: 'applySuggestion', suggestion: next, isDraft })}
      />
      {updated && (
        <p className="text-xs text-muted tabular-nums">
          {t('notes.updated')} {updated}
        </p>
      )}
    </form>
  );
}
