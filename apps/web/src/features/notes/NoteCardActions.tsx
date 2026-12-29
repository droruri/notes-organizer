import { isSnoozed, nextStatus, type Note, type NoteStatus } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { StatusMark } from './StatusMark';

const button = 'btn btn-ghost size-11 p-0';

/** The card's quiet icon buttons: advance status, mark done, snooze. */
export function NoteCardActions({
  note,
  today,
  onStatus,
  hiddenStatuses,
  statusPending,
  canSnooze,
  onSnoozeClick,
}: {
  note: Note;
  today: string;
  onStatus: (note: Note, status: NoteStatus | null) => void;
  hiddenStatuses: readonly NoteStatus[];
  statusPending: boolean;
  canSnooze: boolean;
  onSnoozeClick: () => void;
}) {
  const { t } = useTranslation();
  const tracked = note.status === null || note.status === 'draft' ? null : note.status;
  const snoozable =
    canSnooze && (isSnoozed(note, today) || (note.status !== 'done' && note.status !== 'draft'));
  if (tracked === null && !snoozable) return null;
  return (
    <div className="relative z-10 -mx-1 flex flex-wrap items-center self-start">
      {tracked !== null && (
        <button
          type="button"
          aria-label={t('notes.status.advance', {
            current: t(`notes.status.${tracked}`),
            next: t(`notes.status.${nextStatus(tracked, hiddenStatuses)}`),
          })}
          disabled={statusPending}
          onClick={() => onStatus(note, nextStatus(tracked, hiddenStatuses))}
          className={button}
        >
          <StatusMark status={tracked} />
        </button>
      )}
      {tracked !== null && tracked !== 'done' && !hiddenStatuses.includes('done') && (
        <button
          type="button"
          aria-label={t('notes.status.markDone')}
          disabled={statusPending}
          onClick={() => onStatus(note, 'done')}
          className={`${button} text-muted`}
        >
          <Icon name="check" size={20} />
        </button>
      )}
      {snoozable && (
        <button
          type="button"
          aria-label={t('snooze.button')}
          onClick={onSnoozeClick}
          className={`${button} text-muted`}
        >
          <Icon name="clock" size={20} />
        </button>
      )}
    </div>
  );
}
