import type { Note, NoteFilter, SavedFilter, Taxonomy } from '@notes/shared';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { ActiveFilters } from './ActiveFilters';
import { Chip } from './Chip';
import type { RankedCategory } from './categoryRank';
import { FilterSheet } from './FilterSheet';
import { activeCount } from './filterState';
import { SearchBox } from './SearchBox';

/** Search box plus a Filters button that opens one sheet with the filters and the sort. Deleted taxonomy is greyed but still filters. */
export function NoteFilters({
  filter,
  onChange,
  taxonomy,
  taxonomyReady = true,
  sort,
  allWorkspaces = false,
  onAllWorkspaces,
  showAllWorkspaces = false,
  onSaveDefault,
  savedDefault = null,
  sheetOpen,
  onSheetOpenChange,
  notes = [],
  ranked = [],
  onOpenNote,
  onSmartSearch,
  smartPending = false,
  understood = false,
}: {
  filter: NoteFilter;
  onChange: (next: NoteFilter) => void;
  taxonomy: Taxonomy;
  /** False while the categories are still loading: their pickers stay hidden rather than empty. */
  taxonomyReady?: boolean;
  /** The sort control, shown inside the filters sheet. */
  sort?: ReactNode;
  allWorkspaces?: boolean;
  onAllWorkspaces?: (next: boolean) => void;
  /** Only offered when the user has more than one workspace. */
  showAllWorkspaces?: boolean;
  /** Saves the current filter (minus the text) as the workspace's default. */
  onSaveDefault?: () => void;
  savedDefault?: SavedFilter | null;
  /** Controlled sheet state, so other UI (the category strip) can open the sheet. */
  sheetOpen?: boolean;
  onSheetOpenChange?: (open: boolean) => void;
  /** Feed the search suggestions. */
  notes?: Note[];
  ranked?: RankedCategory[];
  onOpenNote?: (id: string) => void;
  onSmartSearch?: (text: string) => void;
  smartPending?: boolean;
  /** The filter was just produced from a sentence; label the chips until it is edited. */
  understood?: boolean;
}) {
  const { t } = useTranslation();
  const [localOpen, setLocalOpen] = useState(false);
  const open = sheetOpen ?? localOpen;
  const setOpen = (next: boolean) => {
    setLocalOpen(next);
    onSheetOpenChange?.(next);
  };
  const active = activeCount(filter);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          filter={filter}
          onChange={onChange}
          taxonomy={taxonomy}
          notes={notes}
          ranked={ranked}
          {...(onOpenNote && { onOpenNote })}
          {...(onSmartSearch && { onSmartSearch })}
          pending={smartPending}
        />
        {showAllWorkspaces && onAllWorkspaces && (
          <Chip
            label={t('filters.allWorkspaces')}
            selected={allWorkspaces}
            onClick={() => onAllWorkspaces(!allWorkspaces)}
          />
        )}
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          aria-haspopup="dialog"
          className={`btn min-h-11 ${open || active > 0 ? 'text-accent-ink' : ''}`}
        >
          <Icon name="filter" size={16} />
          {t('filters.title')}
          {active > 0 && (
            <span className="grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs leading-5 text-[var(--accent-fg)] tabular-nums">
              {active}
            </span>
          )}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-2">
        {understood && <span className="text-sm text-muted">{t('filters.understood')}</span>}
        <ActiveFilters
          filter={filter}
          taxonomy={taxonomy}
          onChange={onChange}
          allWorkspaces={allWorkspaces}
          {...(onAllWorkspaces && { onAllWorkspaces })}
        />
      </div>
      {open && (
        <FilterSheet
          filter={filter}
          onChange={onChange}
          taxonomy={taxonomy}
          taxonomyReady={taxonomyReady}
          sort={sort}
          allWorkspaces={allWorkspaces}
          onSaveDefault={onSaveDefault}
          savedDefault={savedDefault}
          onClose={() => {
            setOpen(false);
            button.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>
  );
}
