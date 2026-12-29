import {
  noteHeading,
  statusClass,
  type Category,
  type Note,
  type NoteStatus,
  type Taxonomy,
} from '@notes/shared';
import { memo, useId, useState } from 'react';
import { checklistProgress } from './checklist';
import { SnoozeSheet } from './SnoozeSheet';
import { NoteCardDetails } from './NoteCardDetails';
import { NoteCardHeader } from './NoteCardHeader';
import { NoteCardMeta } from './NoteCardMeta';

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
  categories: Category[];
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
  const [snoozing, setSnoozing] = useState(false);
  const detailsId = useId();
  const heading = noteHeading(note);
  const progress = checklistProgress(note.body);
  return (
    <li
      aria-current={selected ? 'true' : undefined}
      className={`card slip [contain-intrinsic-size:auto_9rem] [content-visibility:auto] ${statusClass(note.status)} flex flex-col gap-3 p-4 ps-5 ${selected ? 'ring-2 ring-accent-ink' : ''} ${fresh ? 'note-fresh' : ''}`}
    >
      <NoteCardHeader
        note={note}
        heading={heading}
        expanded={expanded}
        detailsId={detailsId}
        onOpen={onOpen}
        onToggle={() => setExpanded((v) => !v)}
      />
      <NoteCardMeta
        note={note}
        categories={categories}
        today={today}
        onStatus={onStatus}
        hiddenStatuses={hiddenStatuses}
        statusPending={statusPending}
        workspaceName={workspaceName}
        canSnooze={Boolean(onSnooze)}
        progress={progress}
        onSnoozeClick={() => setSnoozing(true)}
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
      {expanded ? (
        <NoteCardDetails
          note={note}
          taxonomy={taxonomy}
          showBody={!heading.fallback || progress !== null}
          id={detailsId}
          onToggleItem={onToggleItem}
          togglePending={statusPending}
        />
      ) : null}
    </li>
  );
});
