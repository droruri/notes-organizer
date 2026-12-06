import type { Note, NoteFilter, Taxonomy } from '@notes/shared';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsWide } from '../../ui/useIsWide';
import type { RankedCategory } from './categoryRank';
import { buildRows, type Row } from './searchRows';
import { MIN_QUERY, buildTitleIndex, suggest } from './suggest';

/** The parts of a key event the combobox reads (a React key event satisfies it). */
type KeyLike = Pick<KeyboardEvent<HTMLInputElement>, 'key' | 'preventDefault'> & {
  nativeEvent: Pick<KeyboardEvent<HTMLInputElement>['nativeEvent'], 'isComposing'>;
};

type Options = {
  filter: NoteFilter;
  onChange: (next: NoteFilter) => void;
  taxonomy: Taxonomy;
  notes: Note[];
  ranked: RankedCategory[];
  onOpenNote: ((id: string) => void) | undefined;
  onSmartSearch: ((text: string) => void) | undefined;
  pending: boolean;
};

/** Combobox state of the search box: open panel, active row, keyboard, panel max-height. */
export function useSearchCombobox(o: Options) {
  const { filter, onChange, taxonomy, notes, ranked, onOpenNote, onSmartSearch, pending } = o;
  const { t } = useTranslation();
  const wide = useIsWide();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  const titles = useMemo(() => buildTitleIndex(notes), [notes]);

  const query = filter.text;
  const enabled = query.trim().length >= MIN_QUERY;
  const result = useMemo(
    () => (enabled ? suggest(query, { titles, taxonomy, ranked }) : null),
    [enabled, query, titles, taxonomy, ranked],
  );
  const rows: Row[] = result ? buildRows(result, { filter, onChange, t, wide }) : [];

  const showPanel = open && enabled;
  const activeRow = active >= 0 ? rows[active] : undefined;

  useEffect(() => {
    if (!showPanel) return;
    const vv = window.visualViewport;
    const input = inputRef.current;
    if (!vv || !input) return;
    const update = () => {
      const bottom = input.getBoundingClientRect().bottom;
      // visible area ends at offsetTop + height; the page may be scrolled under the keyboard
      setMaxHeight(Math.max(44, vv.offsetTop + vv.height - bottom - 2));
    };
    update();
    vv.addEventListener('resize', update);
    return () => vv.removeEventListener('resize', update);
  }, [showPanel]);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  const pick = (row: Row) => {
    if (row.noteId !== undefined) {
      inputRef.current?.blur();
      onOpenNote?.(row.noteId);
    } else row.pick?.();
    close();
  };

  const onKeyDown = (e: KeyLike) => {
    if (e.key === 'Escape') {
      if (showPanel) {
        e.preventDefault();
        close();
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!enabled || rows.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + step + rows.length) % rows.length);
    } else if (e.key === 'Enter' && showPanel && activeRow) {
      e.preventDefault();
      pick(activeRow);
    } else if (e.key === 'Enter' && onSmartSearch && enabled && !e.nativeEvent.isComposing) {
      // No highlighted row: a sentence (3+ words) or text with no local match goes to the LLM.
      const words = query.trim().split(/\s+/).length;
      if (words >= 3 || rows.length === 0) {
        e.preventDefault();
        if (pending) return;
        close();
        onSmartSearch(query.trim());
      }
    }
  };

  return {
    listId,
    inputRef,
    rows,
    active,
    showPanel,
    hasActive: activeRow !== undefined,
    maxHeight,
    pick,
    onKeyDown,
    onType: (text: string) => {
      onChange({ ...filter, text });
      setOpen(true);
      setActive(-1);
    },
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false),
  };
}
