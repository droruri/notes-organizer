import {
  DEFAULT_NOTE_FORM,
  EMPTY_FILTER,
  type NoteFilter,
  type Settings,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useEditWorkspace, useSaveSettings } from '../../api';
import { apiLocale, localToday } from '../../lib/i18n';
import { Notice } from '../../ui/Notice';
import { useScrolledPast } from '../../ui/useScrolledPast';
import type { OutboxEntry } from '../offline/outbox';
import { ROUTES, notePath } from '../shell/routes';
import { CategoryStrip } from './CategoryStrip';
import { ContinueRow } from './ContinueRow';
import { NotesHeader } from './NotesHeader';
import type { NotesToastsHandle } from './NotesToasts';
import { NotesListBody } from './NotesListBody';
import { NotesDialogs } from './NotesDialogs';
import { NotesFilterBar } from './NotesFilterBar';
import { PendingOutbox } from './PendingOutbox';
import { SearchStatus } from './SearchStatus';
import { useQuickActions } from './useQuickActions';
import { ViewRow } from './ViewRow';
import { todayCount } from './todayGroups';
import type { useNoteCardActions } from './useNoteCardActions';
import type { useNoteListState } from './useNoteListState';

/** Key-order-independent equality for two filters (their values are plain JSON). */
function sameFilter(a: NoteFilter, b: NoteFilter): boolean {
  const canon = (f: NoteFilter) =>
    JSON.stringify(Object.entries(f).sort(([x], [y]) => x.localeCompare(y)));
  return canon(a) === canon(b);
}

/** No search text, and only the workspace's default filter. */
const isUntouched = (filter: NoteFilter, workspace: Workspace | undefined): boolean =>
  filter.text === '' && sameFilter(filter, { ...EMPTY_FILTER, ...workspace?.defaultFilter });

/** The list pane: header, filters, view switch and the list (or today / board) itself. */
export function NotesListPane({
  view,
  importing,
  list,
  actions,
  taxonomy,
  taxonomyReady,
  workspace,
  workspaces,
  settings,
  online,
  outbox,
  deleteQueued,
  sendQueued,
  openId,
  toasts,
  open,
  onWorkspaces,
  onAllWorkspaces,
  onClose,
}: {
  view: 'list' | 'today' | 'board';
  importing: boolean;
  list: ReturnType<typeof useNoteListState>;
  actions: ReturnType<typeof useNoteCardActions>;
  taxonomy: Taxonomy;
  taxonomyReady: boolean;
  workspace: Workspace | undefined;
  workspaces: Workspace[] | undefined;
  settings: Settings | undefined;
  online: boolean;
  outbox: OutboxEntry[];
  deleteQueued: (clientIds: string[]) => boolean;
  sendQueued: (entry: OutboxEntry, body: string) => Promise<void>;
  openId: string | undefined;
  toasts: RefObject<NotesToastsHandle | null>;
  open: (to: string, replace?: boolean, state?: { record: true }) => void;
  onWorkspaces: (() => void) | undefined;
  onAllWorkspaces: (all: boolean) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [titleSentinel, titleCollapsed] = useScrolledPast<HTMLDivElement>();
  const editWorkspace = useEditWorkspace();
  const saveSort = useSaveSettings();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const todayMode = view === 'today';
  const { filter, setFilter, groups, visible, inWorkspace, ranked } = list;
  const today = localToday();
  const locale = apiLocale(i18n.language);
  const hiddenStatuses =
    settings?.noteForm.status.hiddenValues ?? DEFAULT_NOTE_FORM.status.hiddenValues;
  const { quickActions, quickHandlers } = useQuickActions(settings, onWorkspaces, open);
  const showContinue = view === 'list' && isUntouched(filter, workspace);
  const waiting = !online && outbox.length > 0 && (
    <PendingOutbox entries={outbox} onDelete={deleteQueued} />
  );
  return (
    <section className="flex flex-col gap-5">
      <NotesDialogs
        online={online}
        taxonomy={taxonomy}
        taxonomyReady={taxonomyReady}
        outbox={outbox}
        sendQueued={sendQueued}
        deleteQueued={deleteQueued}
        importing={importing}
        workspace={workspace}
        workspaces={workspaces}
        today={today}
        locale={locale}
        toasts={toasts}
        onClose={onClose}
      />
      <div ref={titleSentinel} aria-hidden="true" className="-mb-5 h-px lg:hidden" />
      <NotesHeader
        title={todayMode ? t('today.title') : (workspace?.name ?? t('notes.title'))}
        count={groups ? todayCount(groups) : visible.length}
        quickActions={quickActions}
        onChat={() => open(ROUTES.chat)}
        onRecord={quickHandlers.record}
        onNew={() => open(ROUTES.compose)}
        onQuick={(a) => quickHandlers[a]()}
      />
      {!todayMode && (
        <NotesFilterBar
          list={list}
          taxonomy={taxonomy}
          taxonomyReady={taxonomyReady}
          workspace={workspace}
          workspaces={workspaces}
          settings={settings}
          titleCollapsed={titleCollapsed}
          sheetOpen={filtersOpen}
          onSheetOpenChange={setFiltersOpen}
          onOpenNote={(id) => open(notePath(id))}
          onAllWorkspaces={onAllWorkspaces}
          onSaveDefault={(defaultFilter) => {
            if (workspace) editWorkspace.mutate({ id: workspace.id, patch: { defaultFilter } });
          }}
          onSaveSort={(noteSort) => saveSort.mutate({ noteSort })}
        />
      )}
      <SearchStatus list={list} todayMode={todayMode} />
      {!todayMode && (
        <CategoryStrip
          ranked={ranked}
          filter={filter}
          onChange={setFilter}
          onOpenAll={() => setFiltersOpen(true)}
        />
      )}
      {!todayMode && (
        <ViewRow
          view={view}
          notes={visible}
          taxonomy={taxonomy}
          taxonomyReady={taxonomyReady}
          workspaces={workspaces}
        />
      )}
      {saveSort.isError && <Notice tone="danger">{t('notes.error')}</Notice>}
      {editWorkspace.isError && <Notice tone="danger">{t('notes.error')}</Notice>}
      {waiting}
      {showContinue && (
        <ContinueRow
          notes={inWorkspace}
          taxonomy={taxonomy}
          today={today}
          onOpen={(note) => {
            actions.clearErrors();
            open(notePath(note.id));
          }}
        />
      )}
      <NotesListBody
        view={view}
        list={list}
        actions={actions}
        taxonomy={taxonomy}
        today={today}
        locale={locale}
        hiddenStatuses={hiddenStatuses}
        openId={openId}
        open={open}
      />
      {actions.failed && <Notice tone="danger">{t('notes.error')}</Notice>}
    </section>
  );
}
