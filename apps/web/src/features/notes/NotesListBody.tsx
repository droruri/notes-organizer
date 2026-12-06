import type { NoteStatus, Taxonomy } from '@notes/shared';
import { useNavigate } from 'react-router';
import { ROUTES } from '../shell/routes';
import { BoardList } from './BoardList';
import { NoteList } from './NoteList';
import { TodayList } from './TodayList';
import type { useNoteCardActions } from './useNoteCardActions';
import type { useNoteListState } from './useNoteListState';

/** The notes themselves: today groups, the board, or the plain list. */
export function NotesListBody({
  view,
  list,
  actions,
  taxonomy,
  today,
  locale,
  hiddenStatuses,
  openId,
  open,
}: {
  view: 'list' | 'today' | 'board';
  list: ReturnType<typeof useNoteListState>;
  actions: ReturnType<typeof useNoteCardActions>;
  taxonomy: Taxonomy;
  today: string;
  locale: 'en' | 'he';
  hiddenStatuses: readonly NoteStatus[];
  openId: string | undefined;
  open: (to: string) => void;
}) {
  const navigate = useNavigate();
  const { filter, groups, visible, inWorkspace, workspaceNames } = list;
  const rowProps = {
    workspaceNames,
    taxonomy,
    today,
    selectedId: openId,
    onOpen: actions.onOpen,
    onStatus: actions.onStatus,
    onSnooze: actions.onSnooze,
    onToggleItem: actions.onToggleItem,
    hiddenStatuses,
    statusPendingId: actions.pendingId,
  };
  return (
    <div className="max-sm:pb-[calc(7rem+env(safe-area-inset-bottom))]">
      {groups ? (
        <TodayList
          {...rowProps}
          groups={groups}
          lang={locale}
          onAllNotes={() => void navigate({ pathname: ROUTES.notes })}
        />
      ) : view === 'board' ? (
        <BoardList {...rowProps} visible={visible} />
      ) : (
        <NoteList
          {...rowProps}
          notes={visible}
          filtered={inWorkspace.length > 0}
          foldDone={filter.text === '' && filter.statuses.length === 0}
          onAdd={() => open(ROUTES.compose)}
        />
      )}
    </div>
  );
}
