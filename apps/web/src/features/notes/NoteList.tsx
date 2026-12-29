import type { Note, NoteStatus, Taxonomy } from '@notes/shared';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '../../ui/Section';
import { useDensity } from './density';
import { NoteCard } from './NoteCard';
import { EmptyNotes } from './EmptyNotes';
import { NoteRow } from './NoteRow';
import { useFreshIds } from './useFreshIds';
import { usePaging } from './usePaging';

type NoteCategory = Taxonomy['categories'][number];
type CategoryOrder = Map<string, { c: NoteCategory; i: number }>;

// Per note, the categories in taxonomy order. Cached per note object and per category map, so a
// card keeps the same `categories` array while its note and the taxonomy are unchanged.
const categoriesCache = new WeakMap<Note, { order: CategoryOrder; cats: NoteCategory[] }>();
function noteCategories(note: Note, order: CategoryOrder): NoteCategory[] {
  const hit = categoriesCache.get(note);
  if (hit && hit.order === order) return hit.cats;
  const cats = [...new Set(note.categoryIds)]
    .flatMap((id) => order.get(id) ?? [])
    .sort((a, b) => a.i - b.i)
    .map(({ c }) => c);
  categoriesCache.set(note, { order, cats });
  return cats;
}

export const NoteList = memo(function NoteList({
  notes,
  filtered,
  taxonomy,
  today,
  onOpen,
  onStatus,
  onToggleItem,
  onSnooze,
  hiddenStatuses,
  statusPendingId,
  onAdd,
  workspaceNames,
  selectedId,
  foldDone = false,
  compact: forceCompact = false,
}: {
  notes: Note[];
  /** Notes exist, but the filter hides all of them. */
  filtered: boolean;
  taxonomy: Taxonomy;
  today: string;
  onOpen: (note: Note) => void;
  onStatus: (note: Note, status: NoteStatus | null) => void;
  onToggleItem?: ((note: Note, index: number) => void) | undefined;
  onSnooze?: ((note: Note, day: string | null) => void) | undefined;
  hiddenStatuses: readonly NoteStatus[];
  /** Id of the note whose status save is pending. */
  statusPendingId?: string | undefined;
  /** Shown as the empty state's action when there are no notes at all. */
  onAdd?: () => void;
  /** Workspace id → name; set only when notes from every workspace are listed. */
  workspaceNames?: Map<string, string> | undefined;
  /** The note open in the detail pane. */
  selectedId?: string | undefined;
  /** Put done notes behind one closed "Done (N)" row after the open ones. */
  foldDone?: boolean;
  /** Render rows whatever the saved density is (the board uses this). */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const compact = useDensity() === 'compact' || forceCompact;
  const freshIds = useFreshIds();
  const split = useMemo(() => {
    if (!foldDone) return null;
    const open = notes.filter((n) => n.status !== 'done');
    if (open.length === 0 || open.length === notes.length) return null;
    return { open, done: notes.filter((n) => n.status === 'done') };
  }, [notes, foldDone]);
  const { shown, more, sentinel } = usePaging(notes);
  // One id → category map per taxonomy, so each card looks its categories up instead of filtering.
  const categoryOrder = useMemo<CategoryOrder>(
    () => new Map(taxonomy.categories.map((c, i) => [c.id, { c, i }])),
    [taxonomy.categories],
  );
  // One stable array per note, so memoized rows skip re-rendering.
  const compactCategories = useMemo(
    () => new Map(notes.map((n) => [n.id, noteCategories(n, categoryOrder)] as const)),
    [notes, categoryOrder],
  );
  if (split) {
    return (
      <div className="flex flex-col gap-3">
        <NoteList
          notes={split.open}
          filtered={filtered}
          taxonomy={taxonomy}
          today={today}
          onOpen={onOpen}
          onStatus={onStatus}
          onToggleItem={onToggleItem}
          onSnooze={onSnooze}
          hiddenStatuses={hiddenStatuses}
          statusPendingId={statusPendingId}
          workspaceNames={workspaceNames}
          selectedId={selectedId}
          compact={forceCompact}
        />
        <Section title={t('notes.status.done')} count={split.done.length} collapsible>
          <NoteList
            notes={split.done}
            filtered={filtered}
            taxonomy={taxonomy}
            today={today}
            onOpen={onOpen}
            onStatus={onStatus}
            onToggleItem={onToggleItem}
            onSnooze={onSnooze}
            hiddenStatuses={hiddenStatuses}
            statusPendingId={statusPendingId}
            workspaceNames={workspaceNames}
            selectedId={selectedId}
            compact={forceCompact}
          />
        </Section>
      </div>
    );
  }
  if (notes.length === 0) {
    return <EmptyNotes filtered={filtered} onAdd={onAdd} />;
  }
  return (
    <ul
      data-testid={compact ? undefined : 'note-list'}
      className={
        compact
          ? 'card flex flex-col divide-y divide-line p-0'
          : 'grid grid-cols-2 gap-2 lg:grid-cols-1 lg:gap-3'
      }
    >
      {notes
        .slice(0, shown)
        .map((n) =>
          compact ? (
            <NoteRow
              key={n.id}
              note={n}
              categories={compactCategories.get(n.id) ?? []}
              today={today}
              onOpen={onOpen}
              onStatus={onStatus}
              hiddenStatuses={hiddenStatuses}
              statusPending={statusPendingId === n.id}
              selected={selectedId === n.id}
            />
          ) : (
            <NoteCard
              key={n.id}
              note={n}
              taxonomy={taxonomy}
              categories={noteCategories(n, categoryOrder)}
              today={today}
              onOpen={onOpen}
              onStatus={onStatus}
              onToggleItem={onToggleItem}
              onSnooze={onSnooze}
              hiddenStatuses={hiddenStatuses}
              statusPending={statusPendingId === n.id}
              workspaceName={workspaceNames?.get(n.workspaceId)}
              selected={selectedId === n.id}
              fresh={freshIds?.has(n.id) ?? false}
            />
          ),
        )}
      {more && <li ref={sentinel} aria-hidden className="col-span-full h-px" />}
    </ul>
  );
});
