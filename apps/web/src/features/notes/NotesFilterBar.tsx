import {
  DEFAULT_NOTE_SORT,
  type NoteFilter,
  type NoteSort,
  type Settings,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Segmented } from '../../ui/Segmented';
import { Density, setDensity, useDensity } from './density';
import { NoteFilters } from './NoteFilters';
import { SortSelect } from './SortSelect';
import type { useNoteListState } from './useNoteListState';

/** The filter strip above the list: sticky on mobile, with the collapsed title above it. */
export function NotesFilterBar({
  list,
  taxonomy,
  taxonomyReady,
  workspace,
  workspaces,
  settings,
  titleCollapsed,
  sheetOpen,
  onSheetOpenChange,
  onOpenNote,
  onAllWorkspaces,
  onSaveDefault,
  onSaveSort,
}: {
  list: ReturnType<typeof useNoteListState>;
  taxonomy: Taxonomy;
  taxonomyReady: boolean;
  workspace: Workspace | undefined;
  workspaces: Workspace[] | undefined;
  settings: Settings | undefined;
  titleCollapsed: boolean;
  sheetOpen: boolean;
  onSheetOpenChange: (open: boolean) => void;
  onOpenNote: (id: string) => void;
  onAllWorkspaces: (all: boolean) => void;
  onSaveDefault: (defaultFilter: Omit<NoteFilter, 'text'>) => void;
  onSaveSort: (noteSort: NoteSort) => void;
}) {
  const { t } = useTranslation();
  const density = useDensity();
  const { filter, setFilter, ranked } = list;
  return (
    <div className="max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:-mx-4 max-lg:bg-bg/90 max-lg:px-4 max-lg:pb-2 max-lg:backdrop-blur-md">
      <div
        aria-hidden="true"
        data-collapsed={titleCollapsed ? '' : undefined}
        className="grid grid-rows-[0fr] overflow-hidden transition-[grid-template-rows] duration-150 data-[collapsed]:grid-rows-[1fr] lg:hidden"
      >
        <p className="min-h-0 truncate pt-[env(safe-area-inset-top)] text-center text-base leading-10 font-semibold">
          {workspace?.name ?? t('notes.title')}
        </p>
      </div>
      <NoteFilters
        filter={filter}
        onChange={setFilter}
        taxonomy={taxonomy}
        taxonomyReady={taxonomyReady}
        allWorkspaces={list.acrossWorkspaces}
        sheetOpen={sheetOpen}
        onSheetOpenChange={onSheetOpenChange}
        notes={list.rankingNotes}
        ranked={ranked}
        onOpenNote={onOpenNote}
        onSmartSearch={list.smartSearch}
        smartPending={list.smartPending}
        understood={list.isUnderstood}
        onAllWorkspaces={onAllWorkspaces}
        showAllWorkspaces={(workspaces?.length ?? 0) > 1}
        savedDefault={workspace?.defaultFilter ?? null}
        {...(workspace && {
          onSaveDefault: () => {
            const { text: _text, ...defaultFilter } = filter;
            onSaveDefault(defaultFilter);
          },
        })}
        sort={
          <div className="flex flex-col gap-3">
            <SortSelect value={settings?.noteSort ?? DEFAULT_NOTE_SORT} onChange={onSaveSort} />
            <Segmented
              label={t('notes.density.label')}
              options={Density.options}
              value={density}
              labelOf={(o) => t(`notes.density.${o ?? 'comfortable'}`)}
              onChange={(next) => {
                if (next) setDensity(next);
              }}
            />
          </div>
        }
      />
    </div>
  );
}
