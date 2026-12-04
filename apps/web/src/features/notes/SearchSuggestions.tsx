import { useTranslation } from 'react-i18next';
import { useOnline } from '../offline/useOnline';
import type { Row } from './searchRows';

/** The suggestion listbox under the search input. */
export function SearchSuggestions({
  id,
  rows,
  active,
  shown,
  maxHeight,
  onPick,
}: {
  id: string;
  rows: Row[];
  active: number;
  shown: boolean;
  maxHeight: number | undefined;
  onPick: (row: Row) => void;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={t('filters.suggestions')}
      hidden={!shown}
      style={maxHeight === undefined ? undefined : { maxHeight }}
      className="absolute inset-x-0 top-full z-20 mt-0.5 overflow-y-auto rounded-lg bg-bg shadow-lg ring-1 ring-line-strong"
    >
      {rows.map((row, i) => (
        <li
          key={row.key}
          id={`${id}-${i}`}
          role="option"
          aria-selected={i === active}
          // mousedown would blur the input and close the panel before the click lands
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(row)}
          className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm ${i === active ? 'bg-accent/10' : ''}`}
        >
          {row.color ? (
            <span className="cat-pill min-h-0 max-w-[20ch]" data-color={row.color}>
              <span className="truncate">{row.label}</span>
            </span>
          ) : (
            <span className="max-w-[28ch] truncate">{row.label}</span>
          )}
          <span className="ms-auto text-xs text-muted">{row.kind}</span>
        </li>
      ))}
      {rows.length === 0 && (
        <li role="presentation" className="flex min-h-11 items-center px-3 text-sm text-muted">
          {online ? t('filters.suggestEmpty') : t('filters.suggestOffline')}
        </li>
      )}
    </ul>
  );
}
