import { isOverdue, isSnoozed, statusClass, type Note } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { formatDate, formatDateTime } from './formatDate';

/** The card's pill row: draft, progress, snooze, reminder, workspace, due date. */
export function NoteCardMeta({
  note,
  today,
  workspaceName,
  progress,
}: {
  note: Note;
  today: string;
  workspaceName: string | undefined;
  progress: { done: number; total: number } | null;
}) {
  const { t, i18n } = useTranslation();
  const overdue = isOverdue(note, today);
  const snoozed = isSnoozed(note, today);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm empty:hidden">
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
      {workspaceName && (
        <span className="pill bg-transparent text-muted">
          <Icon name="layers" size={13} />
          <span className="sr-only">{t('filters.workspace')}: </span>
          <span className="min-w-0 wrap-anywhere">{workspaceName}</span>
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
    </div>
  );
}
