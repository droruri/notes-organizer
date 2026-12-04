import {
  DEFAULT_NOTE_FORM,
  HideableField,
  Importance,
  MAX_TITLE_LENGTH,
  isSnoozed,
  Urgency,
  raiseImportance,
  type ChecklistItem,
  type Note,
  type NoteEdit,
  type NoteStatus,
  type Suggestion,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnalyzeNote, useSettings } from '../../api';
import { Icon } from '../../ui/Icon';
import { NavBar } from '../../ui/NavBar';
import { useSlow } from '../../ui/useSlow';
import { Attachments } from '../attachments/Attachments';
import { AudioPlayer } from './AudioPlayer';
import { ChecklistEdit } from './ChecklistItems';
import { checklistProgress, linesToItems, nonEmptyItems, toChecklist } from './checklist';
import { ChoiceField } from './ChoiceField';
import { LinkPreviews } from './LinkPreview';
import { UnreadLinkChips } from './UnreadLinkChips';
import { StatusSelect } from './StatusSelect';
import { formatDate, updatedDate } from './formatDate';
import { isoToLocalInput, localInputToIso } from './remindAt';
import { SnoozeSheet } from './SnoozeSheet';
import { pickedFrom } from './picked';
import { TaxonomyPicker, type Picked } from './TaxonomyPicker';

const field = 'field';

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
}: {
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
}) {
  const { t, i18n } = useTranslation();
  const updated = updatedDate(note.createdAt, note.updatedAt, i18n.language);
  const [title, setTitle] = useState(note.title ?? '');
  const [body, setBody] = useState(note.body);
  const [items, setItems] = useState<ChecklistItem[]>(note.checklist);
  const [undoBody, setUndoBody] = useState<string | null>(null);
  const [aiChecklist, setAiChecklist] = useState(suggestion.checklist);
  // Claude's items win over the body's own lines; the body changes only on tap.
  const bodyItems = aiChecklist.length >= 2 ? aiChecklist : linesToItems(body);
  const canChecklist =
    undoBody === null && checklistProgress(body) === null && bodyItems.length >= 2;
  const slow = useSlow(busy);
  const settings = useSettings();
  const noteForm = settings.data?.noteForm ?? DEFAULT_NOTE_FORM;
  const hidden = new Set<HideableField>(noteForm.hiddenFields);
  const gridCols = (['dueDate', 'importance', 'urgency'] satisfies HideableField[]).filter(
    (f) => !hidden.has(f),
  ).length;
  // Any field Claude filled in counts; comparing JSON would depend on key order.
  const {
    workspaceId: suggestedWorkspace,
    tracksStatus: suggestedTracks,
    checklist: _checklist,
    ...content
  } = suggestion;
  const hasSuggestion = Object.values(content).some((v) =>
    Array.isArray(v) ? v.length > 0 : v !== null && v !== '',
  );
  const [workspaceId, setWorkspaceId] = useState(suggestedWorkspace ?? note.workspaceId);
  const [picked, setPicked] = useState<Picked>(pickedFrom(suggestion));
  const [unreadLinks, setUnreadLinks] = useState(suggestion.unreadLinks);
  const [dueDate, setDueDate] = useState(suggestion.dueDate ?? '');
  const [snoozedUntil, setSnoozedUntil] = useState(note.snoozedUntil);
  const [remind, setRemind] = useState(isoToLocalInput(note.remindAt));
  const [snoozing, setSnoozing] = useState(false);
  const [importance, setImportance] = useState<Importance | null>(suggestion.importance);
  // Name of the category that raised importance; cleared when the field is changed by hand.
  const [importanceHint, setImportanceHint] = useState<string | null>(null);
  const [urgency, setUrgency] = useState<Urgency | null>(suggestion.urgency);

  const [status, setStatus] = useState<NoteStatus>(
    note.status === 'draft' || note.status === null ? 'todo' : note.status,
  );
  // Review starts from the AI's guess, edit from whether the note has a status.
  const [tracksStatus, setTracksStatus] = useState(
    note.status === 'draft' ? suggestedTracks : note.status !== null,
  );
  const analyze = useAnalyzeNote();
  const analyzing = analyze.isPending;
  const slowReanalyze = useSlow(analyzing);
  const analyzeFailed = analyze.isError;

  /** Only categories added by this change (directly or via a tag) can raise importance. */
  const changePicked = (next: Picked) => {
    const tagCategory = (id: string) =>
      taxonomy.categories.find((c) => c.tags.some((tg) => tg.id === id))?.id;
    const added = [
      ...next.categoryIds.filter((id) => !picked.categoryIds.includes(id)),
      ...next.tagIds
        .filter((id) => !picked.tagIds.includes(id))
        .map(tagCategory)
        .filter((id): id is string => id !== undefined),
    ];
    setPicked(next);
    const raised = raiseImportance(importance, added, taxonomy);
    if (raised === importance) return;
    setImportance(raised);
    setImportanceHint(
      taxonomy.categories.find((c) => added.includes(c.id) && c.importance === raised)?.name ??
        null,
    );
  };

  /** Fill the fields with a fresh suggestion; nothing is saved until Submit. */
  const reanalyze = () =>
    analyze.mutate(
      {
        id: note.id,
        input: {
          today: new Date().toLocaleDateString('en-CA'),
          locale: i18n.language === 'en' ? 'en' : 'he',
        },
      },
      {
        onSuccess: (next) => {
          // Functional update: a title typed while the AI ran must not be overwritten.
          setTitle((cur) => (cur.trim() ? cur : (next.title ?? '')));
          setPicked(pickedFrom(next));
          setAiChecklist(next.checklist);
          setUnreadLinks(next.unreadLinks);
          if (next.workspaceId) setWorkspaceId(next.workspaceId);
          if (note.status === 'draft') setTracksStatus(next.tracksStatus);
          setDueDate(next.dueDate ?? '');
          setImportance(next.importance);
          setImportanceHint(null);
          setUrgency(next.urgency);
        },
      },
    );

  const submit = () =>
    onSubmit({
      title: title.trim() || null,
      body,
      checklist: nonEmptyItems(items),
      ...picked,
      dueDate: dueDate || null,
      ...(snoozedUntil !== note.snoozedUntil ? { snoozedUntil } : {}),
      ...(remind !== isoToLocalInput(note.remindAt) ? { remindAt: localInputToIso(remind) } : {}),
      importance,
      urgency,
      status: tracksStatus ? status : null,
      unreadLinks,
      ...(workspaces.length > 1 ? { workspaceId } : {}),
    });

  return (
    <form
      className="enter-rise flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <NavBar
        title={note.status === 'draft' ? t('notes.reviewTitle') : t('notes.editTitle')}
        onBack={onCancel}
        action={
          <>
            <button type="button" onClick={onCancel} className="btn btn-ghost max-lg:hidden">
              {t('notes.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || body.trim() === ''}
              className="btn btn-primary min-h-11 lg:min-h-0"
            >
              {busy && <span aria-hidden="true" className="spinner" />}
              {busy
                ? slow
                  ? t('notes.submittingSlow')
                  : t('notes.submitting')
                : t('notes.submit')}
            </button>
          </>
        }
      />
      {note.status === 'draft' && hasSuggestion && (
        <span className="marker inline-flex items-center gap-1 self-start">
          <Icon name="spark" size={13} />
          {t('notes.suggested')}
        </span>
      )}
      {!hidden.has('title') && (
        <label className="label">
          {t('notes.noteTitle')}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={MAX_TITLE_LENGTH}
            dir="auto"
            className={`${field} text-fg`}
          />
        </label>
      )}
      {(canChecklist || undoBody !== null) && (
        <button
          type="button"
          className="btn btn-sm self-start"
          onClick={() => {
            if (undoBody !== null) {
              setBody(undoBody);
              setUndoBody(null);
            } else {
              setUndoBody(body);
              setBody(toChecklist(bodyItems));
            }
          }}
        >
          {undoBody !== null
            ? t('notes.checklist.undo')
            : t('notes.checklist.make', { count: bodyItems.length })}
        </button>
      )}
      <label className="label">
        {t('notes.body')}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          dir="auto"
          className={`${field} text-[1.0625rem] text-fg`}
        />
      </label>
      <ChecklistEdit items={items} onChange={setItems} />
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
      {workspaces.length > 1 && (
        <label className="label">
          {t('notes.workspace')}
          <select
            value={workspaceId}
            onChange={(e) => setWorkspaceId(e.target.value)}
            className={`${field} text-fg`}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {note.status !== 'draft' && (
        <div className="flex items-end gap-2">
          <label className="label flex-1">
            {t('notes.remindAt')}
            <input
              type="datetime-local"
              value={remind}
              onChange={(e) => setRemind(e.target.value)}
              className={`${field} text-fg`}
            />
          </label>
          {remind !== '' && (
            <button type="button" onClick={() => setRemind('')} className="btn btn-sm">
              {t('notes.clearRemind')}
            </button>
          )}
        </div>
      )}
      {!hidden.has('categories') && (
        <TaxonomyPicker taxonomy={taxonomy} value={picked} onChange={changePicked} />
      )}
      {gridCols > 0 && (
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]">
          {!hidden.has('dueDate') && (
            <label className="label">
              {t('notes.dueDate')}
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${field} text-fg`}
              />
            </label>
          )}
          {!hidden.has('importance') && (
            <ChoiceField
              label={t('notes.importance')}
              options={Importance.options}
              parse={(v) => {
                const r = Importance.safeParse(v);
                return r.success ? r.data : null;
              }}
              labelOf={(o) => (o ? t(`notes.importanceValues.${o}`) : t('notes.none'))}
              display={noteForm.importance.display}
              hiddenValues={noteForm.importance.hiddenValues}
              value={importance}
              onChange={(v) => {
                setImportance(v);
                setImportanceHint(null);
              }}
            >
              {importanceHint && (
                <span className="text-sm font-normal text-muted">
                  {t('notes.importanceFromCategory', { name: importanceHint })}
                </span>
              )}
            </ChoiceField>
          )}
          {!hidden.has('urgency') && (
            <ChoiceField
              label={t('notes.urgency')}
              options={Urgency.options}
              parse={(v) => {
                const r = Urgency.safeParse(v);
                return r.success ? r.data : null;
              }}
              labelOf={(o) => (o ? t(`notes.urgencyValues.${o}`) : t('notes.none'))}
              display={noteForm.urgency.display}
              hiddenValues={noteForm.urgency.hiddenValues}
              value={urgency}
              onChange={setUrgency}
            />
          )}
        </div>
      )}
      <label className="flex items-center gap-3">
        <span>{t('notes.tracksStatus')}</span>
        <input
          type="checkbox"
          role="switch"
          checked={tracksStatus}
          onChange={(e) => setTracksStatus(e.target.checked)}
          className="ms-auto h-5 w-9 accent-[var(--accent)]"
        />
      </label>
      {note.status !== 'draft' && tracksStatus && (
        <StatusSelect
          status={status}
          hiddenValues={noteForm.status.hiddenValues}
          onChange={(next) => {
            if (next) setStatus(next);
          }}
        />
      )}
      {(failed || analyzeFailed) && (
        <p role="alert" className="notice notice-danger">
          {t('notes.error')}
        </p>
      )}
      {/* Phones: sticky above the safe area. Desktop: a static footer in the pane. */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line py-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:bg-bg/90 max-lg:px-4 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:backdrop-blur-md">
        {today !== undefined && note.status !== 'draft' && (
          <button type="button" onClick={() => setSnoozing(true)} className="btn">
            <Icon name="clock" size={16} />
            {snoozedUntil !== null && isSnoozed({ snoozedUntil }, today)
              ? t('snooze.until', { date: formatDate(snoozedUntil, i18n.language) })
              : t('snooze.button')}
          </button>
        )}
        {canReanalyze && (
          <button type="button" onClick={reanalyze} disabled={analyzing} className="btn">
            {analyzing ? (
              <span aria-hidden="true" className="spinner" />
            ) : (
              <Icon name="spark" size={16} className="text-accent" />
            )}
            {analyzing
              ? t(slowReanalyze ? 'notes.reanalyzingSlow' : 'notes.reanalyzing')
              : t('notes.reanalyze')}
          </button>
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} className="btn btn-ghost btn-danger ms-auto">
            <Icon name="trash" size={16} />
            {t('notes.delete')}
          </button>
        )}
      </div>
      {snoozing && today !== undefined && (
        <SnoozeSheet
          today={today}
          snoozedUntil={snoozedUntil}
          onClose={() => setSnoozing(false)}
          onPick={(day) => {
            setSnoozedUntil(day);
            setSnoozing(false);
          }}
        />
      )}
      {updated && (
        <p className="text-xs text-muted tabular-nums">
          {t('notes.updated')} {updated}
        </p>
      )}
    </form>
  );
}
