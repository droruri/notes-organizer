import { isSnoozed, noteHeading, type Note, type Taxonomy } from '@notes/shared';
import { useState } from 'react';
import { loadEditor } from './loadEditor';
import { useTranslation } from 'react-i18next';
import { NavBar } from '../../ui/NavBar';
import { ChecklistView } from './ChecklistView';
import { NoteCardDetails } from './NoteCardDetails';
import { Icon } from '../../ui/Icon';
import { useIsWide } from '../../ui/useIsWide';
import { NoteBar } from './NoteBar';
import { noteCategories, toCategoryOrder } from './noteCategories';
import { NoteFacts } from './NoteFacts';
import { NoteLabels } from './NoteLabels';
import { SnoozeSheet } from './SnoozeSheet';
import { Notice } from '../../ui/Notice';

/**
 * Read-only page of one note; the Edit button opens the full editor. Desktop: Edit in the nav bar
 * and the labels as detail rows. Phone: labels after the body and a fixed bottom bar.
 */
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
  const { t } = useTranslation();
  const [snoozing, setSnoozing] = useState(false);
  const canSnooze =
    onSnooze !== undefined &&
    today !== undefined &&
    (isSnoozed(note, today) || (note.status !== 'done' && note.status !== 'draft'));
  const heading = noteHeading(note);
  const wide = useIsWide();
  const categories = noteCategories(note, toCategoryOrder(taxonomy));
  return (
    <article className="flex flex-col gap-4 lg:max-w-2xl">
      <NavBar
        title={t('notes.viewTitle')}
        onBack={onBack}
        action={
          wide && (
            <button
              type="button"
              onClick={onEdit}
              onPointerEnter={() => void loadEditor()}
              onFocus={() => void loadEditor()}
              className="btn btn-primary"
            >
              {t('notes.edit')}
            </button>
          )
        }
      />
      <h2
        dir="auto"
        className={`text-2xl leading-snug font-extrabold break-words lg:text-4xl lg:font-bold ${heading.fallback ? 'truncate' : ''}`}
      >
        {heading.text}
      </h2>
      {!wide && note.status && note.status !== 'draft' && (
        <span className="pill self-start">{t(`notes.status.${note.status}`)}</span>
      )}
      <NoteFacts note={note} categories={categories} workspaceName={workspaceName} wide={wide} />
      {wide && canSnooze && (
        <button
          type="button"
          onClick={() => setSnoozing(true)}
          className="btn self-start text-muted"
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
      <ChecklistView
        items={note.checklist}
        disabled={checklistDisabled || !onToggleChecklist}
        onToggle={(id) => onToggleChecklist?.(note, id)}
      />
      {checklistDisabled && <p className="text-muted text-sm">{t('offline.checklistDisabled')}</p>}
      {checklistError && <Notice tone="danger">{t('notes.error')}</Notice>}
      <NoteCardDetails
        note={note}
        showBody
        showUpdated={wide}
        id={`note-view-${note.id}`}
        onToggleItem={onToggleItem}
        togglePending={togglePending}
      />
      {!wide && (
        <>
          <NoteLabels note={note} categories={categories} />
          <NoteBar
            updatedAt={note.updatedAt}
            onSnoozeClick={canSnooze ? () => setSnoozing(true) : undefined}
            onEdit={onEdit}
          />
        </>
      )}
    </article>
  );
}
