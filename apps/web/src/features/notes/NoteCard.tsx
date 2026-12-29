import { noteHeading, statusClass, type Note, type NoteStatus, type Taxonomy } from '@notes/shared';
import { memo, useId, useState } from 'react';
import { useIsWide } from '../../ui/useIsWide';
import { checklistProgress } from './checklist';
import { SnoozeSheet } from './SnoozeSheet';
import { NoteCardActions } from './NoteCardActions';
import { NoteCardDetails } from './NoteCardDetails';
import { NoteCardHeader } from './NoteCardHeader';
import { NoteCardMeta } from './NoteCardMeta';
import { NoteLabels } from './NoteLabels';

export const NoteCard = memo(function NoteCard({
  note,
  taxonomy,
  categories,
  today,
  onOpen,
  onStatus,
  onToggleItem,
  onSnooze,
  hiddenStatuses,
  statusPending = false,
  workspaceName,
  selected = false,
  fresh = false,
}: {
  note: Note;
  taxonomy: Taxonomy;
  /** This note's categories, in taxonomy order (built once per list by `NoteList`). */
  categories: Taxonomy['categories'];
  today: string;
  onOpen: (note: Note) => void;
  onStatus: (note: Note, status: NoteStatus | null) => void;
  /** Tap on a checklist box: toggle the item on line `index`. */
  onToggleItem?: ((note: Note, index: number) => void) | undefined;
  /** Snooze until a day; `null` wakes. Omit to hide the snooze button. */
  onSnooze?: ((note: Note, day: string | null) => void) | undefined;
  /** Statuses the status button skips over. */
  hiddenStatuses: readonly NoteStatus[];
  /** This note's status save is in flight. */
  statusPending?: boolean;
  /** Shown as a pill when listing across workspaces. */
  workspaceName?: string | undefined;
  /** Open in the detail pane. */
  selected?: boolean;
  /** Added or changed by the last background sync: fades an accent tint once. */
  fresh?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  // Phone cards have no expand arrow; a tap opens the note.
  const open = useIsWide() && expanded;
  const [snoozing, setSnoozing] = useState(false);
  const detailsId = useId();
  const heading = noteHeading(note);
  const progress = checklistProgress(note.body);
  return (
    <li
      aria-current={selected ? 'true' : undefined}
      className={`card slip [contain-intrinsic-size:auto_9rem] [content-visibility:auto] ${statusClass(note.status)} flex min-w-0 flex-col gap-2 p-3 ps-4 lg:p-4 lg:ps-5 ${selected ? 'bg-surface-hover' : ''} ${fresh ? 'note-fresh' : ''}`}
    >
      <NoteCardHeader
        note={note}
        heading={heading}
        expanded={expanded}
        detailsId={detailsId}
        onOpen={onOpen}
        onToggle={() => setExpanded((v) => !v)}
      />
      {snoozing && onSnooze && (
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
      {open && (
        <NoteCardDetails
          note={note}
          taxonomy={taxonomy}
          showBody={!heading.fallback || progress !== null}
          showTags={false}
          id={detailsId}
          onToggleItem={onToggleItem}
          togglePending={statusPending}
        />
      )}
      <NoteCardMeta note={note} today={today} workspaceName={workspaceName} progress={progress} />
      <NoteCardActions
        note={note}
        today={today}
        onStatus={onStatus}
        hiddenStatuses={hiddenStatuses}
        statusPending={statusPending}
        canSnooze={Boolean(onSnooze)}
        onSnoozeClick={() => setSnoozing(true)}
      />
      <NoteLabels note={note} categories={categories} tagLimit={open ? undefined : 2} />
    </li>
  );
});
