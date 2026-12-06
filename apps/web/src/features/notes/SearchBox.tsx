import type { NoteFilter, Note, Taxonomy } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import type { RankedCategory } from './categoryRank';
import { SearchSuggestions } from './SearchSuggestions';
import { useSearchCombobox } from './useSearchCombobox';

/** Search input with instant on-device suggestions: categories, tags and note titles. */
export function SearchBox({
  filter,
  onChange,
  taxonomy,
  notes = [],
  ranked = [],
  onOpenNote,
  onSmartSearch,
  pending = false,
}: {
  filter: NoteFilter;
  onChange: (next: NoteFilter) => void;
  taxonomy: Taxonomy;
  notes?: Note[];
  ranked?: RankedCategory[];
  onOpenNote?: (id: string) => void;
  /** Enter on a sentence: the parent turns it into a filter. */
  onSmartSearch?: (text: string) => void;
  /** A smart search is waiting for the API. */
  pending?: boolean;
}) {
  const { t } = useTranslation();
  const { inputRef, ...c } = useSearchCombobox({
    filter,
    onChange,
    taxonomy,
    notes,
    ranked,
    onOpenNote,
    onSmartSearch,
    pending,
  });

  return (
    <div className="relative min-w-48 flex-1">
      {pending ? (
        <span
          aria-hidden="true"
          className="spinner pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
        />
      ) : (
        <Icon
          name="search"
          size={18}
          className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
        />
      )}
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={c.showPanel}
        aria-busy={pending}
        enterKeyHint="search"
        aria-controls={c.listId}
        aria-autocomplete="list"
        aria-activedescendant={c.showPanel && c.hasActive ? `${c.listId}-${c.active}` : undefined}
        data-notes-search=""
        value={filter.text}
        onChange={(e) => c.onType(e.target.value)}
        onFocus={c.onFocus}
        onBlur={c.onBlur}
        onKeyDown={c.onKeyDown}
        aria-label={t('filters.search')}
        placeholder={t('filters.search')}
        className="field min-h-11 ps-10"
      />
      <SearchSuggestions
        id={c.listId}
        rows={c.rows}
        active={c.active}
        shown={c.showPanel}
        maxHeight={c.maxHeight}
        onPick={c.pick}
      />
    </div>
  );
}
