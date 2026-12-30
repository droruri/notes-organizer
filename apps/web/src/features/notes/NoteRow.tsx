import {
  isOverdue,
  nextStatus,
  noteHeading,
  type Category,
  type Note,
  type NoteStatus,
} from '@notes/shared';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { useOnline } from '../offline/useOnline';
import { checklistProgress } from './checklist';
import { formatDate } from './formatDate';
import { loadEditor } from './loadEditor';
import { StatusMark } from './StatusMark';

/** One compact 44px line per note; the card's sibling for dense lists. */
export const NoteRow = memo(function NoteRow({
  note,
  categories,
  today,
  onOpen,
  onStatus,
  hiddenStatuses,
  statusPending = false,
  selected = false,
}: {
  note: Note;
  /** This note's categories, in taxonomy order (memoized per list by `NoteList`). */
  categories: Category[];
  today: string;
  onOpen: (note: Note) => void;
  onStatus: (note: Note, status: NoteStatus | null) => void;
  hiddenStatuses: readonly NoteStatus[];
  statusPending?: boolean;
  selected?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const heading = noteHeading(note);
  const progress = checklistProgress(note.body);
  const overdue = isOverdue(note, today);
  const tracked = note.status === null || note.status === 'draft' ? null : note.status;
  const category = categories[0];
  return (
    <li
      aria-current={selected ? 'true' : undefined}
      className={`@container flex min-h-11 items-center gap-1 ps-1 pe-3 [contain-intrinsic-size:auto_2.75rem] [content-visibility:auto] ${selected ? 'bg-surface-hover' : ''}`}
    >
      {tracked !== null ? (
        <button
          type="button"
          aria-label={t('notes.status.advance', {
            current: t(`notes.status.${tracked}`),
            next: t(`notes.status.${nextStatus(tracked, hiddenStatuses)}`),
          })}
          disabled={statusPending || !online}
          onClick={() => onStatus(note, nextStatus(tracked, hiddenStatuses))}
          className="flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
        >
          <StatusMark status={tracked} />
        </button>
      ) : note.status === 'draft' ? (
        <span className="pill ms-2 shrink-0">{t('notes.status.draft')}</span>
      ) : (
        <span aria-hidden className="size-11 shrink-0" />
      )}
      <button
        type="button"
        onClick={() => onOpen(note)}
        onPointerEnter={() => void loadEditor()}
        onFocus={() => void loadEditor()}
        className="min-h-11 min-w-0 flex-1 rounded-md px-1 text-start"
      >
        <span
          dir="auto"
          className={`block truncate text-base ${
            note.status === 'done' || heading.fallback ? 'text-muted' : 'font-semibold'
          }`}
        >
          {heading.text}
        </span>
      </button>
      {progress && (
        <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
          <Icon name="check" size={13} />
          <span className="sr-only">{t('notes.checklist.progress')}</span>
          <span className="tabular-nums">
            {progress.done}/{progress.total}
          </span>
        </span>
      )}
      {note.dueDate && (
        <span
          className={`pill shrink-0 ${overdue ? 'bg-danger-soft text-danger' : 'bg-transparent text-muted'}`}
        >
          <span className="sr-only">{t('notes.dueDate')}</span>
          {formatDate(note.dueDate, i18n.language)}
          {overdue && <span className="sr-only">{t('notes.overdue')}</span>}
        </span>
      )}
      {category && (
        <span
          data-color={category.color}
          className={`cat-pill max-w-24 min-w-0 @lg:max-w-40 ${category.deleted ? 'line-through opacity-60' : ''}`}
        >
          <span dir="auto" className="truncate">
            {category.name}
          </span>
        </span>
      )}
    </li>
  );
});
