import {
  isOverdue,
  isSnoozed,
  nextStatus,
  statusClass,
  type Category,
  type Note,
  type NoteStatus,
} from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { checklistProgress } from './checklist';
import { formatDate, formatDateTime } from './formatDate';

/** The card's pill row: status buttons, progress, snooze, reminder, workspace, due date, categories. */
export function NoteCardMeta({
  note,
  categories,
  today,
  onStatus,
  hiddenStatuses,
  statusPending,
  workspaceName,
  canSnooze,
  onSnoozeClick,
}: {
  note: Note;
  categories: Category[];
  today: string;
  onStatus: (note: Note, status: NoteStatus | null) => void;
  hiddenStatuses: readonly NoteStatus[];
  statusPending: boolean;
  workspaceName: string | undefined;
  canSnooze: boolean;
  onSnoozeClick: () => void;
}) {
  const { t, i18n } = useTranslation();
  const progress = checklistProgress(note.body);
  const overdue = isOverdue(note, today);
  const snoozed = isSnoozed(note, today);
  const tracked = note.status === null || note.status === 'draft' ? null : note.status;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      {tracked !== null && (
        <button
          type="button"
          aria-label={t('notes.status.advance', {
            current: t(`notes.status.${tracked}`),
            next: t(`notes.status.${nextStatus(tracked, hiddenStatuses)}`),
          })}
          disabled={statusPending}
          onClick={() => onStatus(note, nextStatus(tracked, hiddenStatuses))}
          className={`btn btn-sm pill-dot ${statusClass(tracked)}`}
        >
          {t(`notes.status.${tracked}`)}
        </button>
      )}
      {tracked !== null && tracked !== 'done' && !hiddenStatuses.includes('done') && (
        <button
          type="button"
          aria-label={t('notes.status.markDone')}
          disabled={statusPending}
          onClick={() => onStatus(note, 'done')}
          className="btn btn-sm text-ok"
        >
          <Icon name="check" size={16} />
          {t('notes.status.done')}
        </button>
      )}
      {note.status === 'draft' && (
        <span className={`pill pill-dot ${statusClass(note.status)}`}>
          {t(`notes.status.${note.status}`)}
        </span>
      )}
      {progress && (
        <span
          className={`pill ${progress.done === progress.total ? 'bg-transparent text-muted' : ''}`}
        >
          <Icon name="check" size={13} />
          <span className="sr-only">{t('notes.checklist.progress')}: </span>
          <span className="tabular-nums">
            {progress.done}/{progress.total}
          </span>
        </span>
      )}
      {snoozed && note.snoozedUntil !== null && (
        <span className="pill bg-transparent text-muted">
          <Icon name="clock" size={13} />
          {t('snooze.until', { date: formatDate(note.snoozedUntil, i18n.language) })}
        </span>
      )}
      {note.remindAt !== null && note.status !== 'done' && (
        <span className="pill bg-transparent text-muted">
          <Icon name="bell" size={13} />
          <span className="sr-only">{t('notes.remindAt')}: </span>
          {formatDateTime(note.remindAt, i18n.language)}
        </span>
      )}
      {canSnooze && (snoozed || (note.status !== 'done' && note.status !== 'draft')) && (
        <button
          type="button"
          aria-label={t('snooze.button')}
          onClick={() => onSnoozeClick()}
          className="btn btn-sm text-muted pointer-coarse:min-w-11"
        >
          <Icon name="clock" size={16} />
        </button>
      )}
      {workspaceName && (
        <span className="pill bg-transparent text-muted">
          <Icon name="layers" size={13} />
          <span className="sr-only">{t('filters.workspace')}: </span>
          {workspaceName}
        </span>
      )}
      {note.dueDate && (
        <span
          className={`pill ${overdue ? 'bg-danger-soft text-danger' : 'bg-transparent text-muted'}`}
        >
          <Icon name="calendar" size={13} />
          <span className="sr-only">{t('notes.dueDate')}: </span>
          {formatDate(note.dueDate, i18n.language)}
          {overdue && ` · ${t('notes.overdue')}`}
        </span>
      )}
      {categories.map((c) => (
        <span
          key={c.id}
          data-color={c.color}
          className={`cat-pill ${c.deleted ? 'line-through opacity-60' : ''}`}
        >
          {c.name}
        </span>
      ))}
    </div>
  );
}
