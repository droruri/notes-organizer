import { isSnoozed, noteHeading, type Note, type Taxonomy } from '@notes/shared';
import { useState } from 'react';
import { loadEditor } from './loadEditor';
import { useTranslation } from 'react-i18next';
import { NavBar } from '../../ui/NavBar';
import { ChecklistView } from './ChecklistView';
import { NoteCardDetails } from './NoteCardDetails';
import { Icon } from '../../ui/Icon';
import { formatDate } from './formatDate';
import { SnoozeSheet } from './SnoozeSheet';

/** Read-only page of one note; the Edit button opens the full editor. */
export function NoteView({
  note,
  taxonomy,
  onBack,
  onEdit,
  onToggleItem,
  togglePending = false,
  onToggleChecklist,
  checklistDisabled = false,
  checklistError = false,
  workspaceName,
  today,
  onSnooze,
}: {
  note: Note;
  taxonomy: Taxonomy;
  onBack: () => void;
  onEdit: () => void;
  onToggleItem?: (note: Note, index: number) => void;
  togglePending?: boolean;
  onToggleChecklist?: (note: Note, itemId: string) => void;
  checklistDisabled?: boolean;
  checklistError?: boolean;
  workspaceName?: string | undefined;
  today?: string | undefined;
  /** Snooze until a day; `null` wakes. Omit to hide the snooze button. */
  onSnooze?: ((note: Note, day: string | null) => void) | undefined;
}) {
  const { t, i18n } = useTranslation();
  const [snoozing, setSnoozing] = useState(false);
  const canSnooze =
    onSnooze !== undefined &&
    today !== undefined &&
    (isSnoozed(note, today) || (note.status !== 'done' && note.status !== 'draft'));
  const heading = noteHeading(note);
  const rows: [string, string][] = [];
  if (note.dueDate) rows.push([t('notes.dueDate'), formatDate(note.dueDate, i18n.language)]);
  if (workspaceName) rows.push([t('notes.workspace'), workspaceName]);
  return (
    <article className="flex flex-col gap-4 lg:max-w-2xl">
      <NavBar
        title={t('notes.viewTitle')}
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={onEdit}
            onPointerEnter={() => void loadEditor()}
            onFocus={() => void loadEditor()}
            className="btn btn-primary min-h-11 lg:min-h-0"
          >
            {t('notes.edit')}
          </button>
        }
      />
      <h2
        dir="auto"
        className={`text-2xl leading-snug font-bold break-words lg:text-4xl ${heading.fallback ? 'truncate' : ''}`}
      >
        {heading.text}
      </h2>
      {note.status && note.status !== 'draft' && (
        <span className="pill self-start">{t(`notes.status.${note.status}`)}</span>
      )}
      {canSnooze && (
        <button
          type="button"
          onClick={() => setSnoozing(true)}
          className="btn min-h-11 self-start text-muted lg:min-h-0"
        >
          <Icon name="clock" size={16} />
          {t('snooze.button')}
        </button>
      )}
      {snoozing && onSnooze && today !== undefined && (
        <SnoozeSheet
          today={today}
          snoozedUntil={note.snoozedUntil}
          onClose={() => setSnoozing(false)}
          onPick={(day) => {
            setSnoozing(false);
            onSnooze(note, day);
          }}
        />
      )}
      {rows.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <ChecklistView
        items={note.checklist}
        disabled={checklistDisabled || !onToggleChecklist}
        onToggle={(id) => onToggleChecklist?.(note, id)}
      />
      {checklistDisabled && <p className="text-muted text-sm">{t('offline.checklistDisabled')}</p>}
      {checklistError && (
        <p role="alert" className="notice notice-danger">
          {t('notes.error')}
        </p>
      )}
      <NoteCardDetails
        note={note}
        taxonomy={taxonomy}
        showBody
        id={`note-view-${note.id}`}
        onToggleItem={onToggleItem}
        togglePending={togglePending}
      />
    </article>
  );
}
