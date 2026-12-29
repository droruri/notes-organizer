import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { formatDate } from './formatDate';
import { loadEditor } from './loadEditor';

/**
 * The phone note page's fixed bottom bar: updated date, snooze, edit. The shell's bottom padding
 * keeps it clear of the last line.
 */
export function NoteBar({
  updatedAt,
  onSnoozeClick,
  onEdit,
}: {
  updatedAt: string;
  /** Omit to hide the snooze button. */
  onSnoozeClick: (() => void) | undefined;
  onEdit: () => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div
      data-testid="note-bar"
      className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-line bg-bg px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <span className="me-auto text-xs text-muted tabular-nums">
        {t('notes.updated')} {formatDate(updatedAt, i18n.language)}
      </span>
      {onSnoozeClick && (
        <button type="button" onClick={onSnoozeClick} className="btn min-h-11 text-muted">
          <Icon name="clock" size={16} />
          {t('snooze.button')}
        </button>
      )}
      <button
        type="button"
        onClick={onEdit}
        onPointerEnter={() => void loadEditor()}
        onFocus={() => void loadEditor()}
        className="btn btn-primary min-h-11"
      >
        {t('notes.edit')}
      </button>
    </div>
  );
}
