import { useTranslation } from 'react-i18next';
import { UnreadLinkChips } from '../notes/UnreadLinkChips';
import type { Row } from './proposal';

/** One proposed note: checkbox, body, unread-link chips and an Edit button. */
export function ImportRow({
  row,
  selected,
  onToggle,
  onEdit,
}: {
  row: Row;
  selected: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`card flex items-start gap-3 p-3.5 transition-opacity duration-150 ${
        selected ? '' : 'opacity-55'
      }`}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        aria-label={row.body.slice(0, 60)}
        className="check mt-1 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span dir="auto" className="break-words whitespace-pre-wrap">
          {row.body}
        </span>
        {row.suggestion.unreadLinks.length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            <UnreadLinkChips links={row.suggestion.unreadLinks} />
          </div>
        )}
      </div>
      <button type="button" onClick={onEdit} className="btn btn-ghost btn-sm shrink-0">
        {t('import.edit')}
      </button>
    </div>
  );
}
