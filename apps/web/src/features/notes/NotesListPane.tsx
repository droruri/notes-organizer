import {
  DEFAULT_NOTE_FORM,
  DEFAULT_NOTE_SORT,
  DEFAULT_QUICK_ACTIONS,
  EMPTY_FILTER,
  QuickAction,
  type NoteFilter,
  type Settings,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { lazy, Suspense, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useEditWorkspace, useRefreshNotes, useSaveSettings } from '../../api';
import { apiLocale, localToday } from '../../lib/i18n';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { Segmented } from '../../ui/Segmented';
import { useScrolledPast } from '../../ui/useScrolledPast';
import type { OutboxEntry } from '../offline/outbox';
import { ROUTES, notePath } from '../shell/routes';
import { BoardList } from './BoardList';
import { CategoryStrip } from './CategoryStrip';
import { ContinueRow } from './ContinueRow';
import { Density, setDensity, useDensity } from './density';
import { NoteFilters } from './NoteFilters';
import { NoteList } from './NoteList';
import { NotesHeader } from './NotesHeader';
import type { NotesToastsHandle } from './NotesToasts';
import { PendingOutbox } from './PendingOutbox';
import { SortSelect } from './SortSelect';
import { TodayList } from './TodayList';
import { todayCount } from './todayGroups';
import type { useNoteCardActions } from './useNoteCardActions';
import type { useNoteListState } from './useNoteListState';

// The outbox and import dialogs open only on request, so they load in their own chunks.
const OutboxDialog = lazy(() =>
  import('../offline/OutboxDialog').then((m) => ({ default: m.OutboxDialog })),
);
const ImportDialog = lazy(() =>
  import('../import/ImportDialog').then((m) => ({ default: m.ImportDialog })),
);

/** Key-order-independent equality for two filters (their values are plain JSON). */
function sameFilter(a: NoteFilter, b: NoteFilter): boolean {
  const canon = (f: NoteFilter) =>
    JSON.stringify(Object.entries(f).sort(([x], [y]) => x.localeCompare(y)));
  return canon(a) === canon(b);
}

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
  sendQueued: (entry: OutboxEntry, body: string) => Promise<void>;
  openId: string | undefined;
  toasts: RefObject<NotesToastsHandle | null>;
  open: (to: string, replace?: boolean, state?: { record: true }) => void;
  onWorkspaces: (() => void) | undefined;
  onAllWorkspaces: (all: boolean) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [titleSentinel, titleCollapsed] = useScrolledPast<HTMLDivElement>();
  const density = useDensity();
  const editWorkspace = useEditWorkspace();
  const saveSort = useSaveSettings();
  const refreshNotes = useRefreshNotes();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [outboxDismissed, setOutboxDismissed] = useState(false);
  const todayMode = view === 'today';
  const boardMode = view === 'board';
  const { filter, setFilter, groups, visible, inWorkspace, ranked, workspaceNames } = list;
  const today = localToday();
  const locale = apiLocale(i18n.language);
  const hiddenStatuses =
    settings?.noteForm.status.hiddenValues ?? DEFAULT_NOTE_FORM.status.hiddenValues;
  // Mobile quick actions next to "New Note", in canonical order; the default while settings load.
  const quickActions = QuickAction.options.filter(
    (a) =>
      (settings?.quickActions ?? DEFAULT_QUICK_ACTIONS).includes(a) &&
      (a !== 'workspaces' || onWorkspaces),
  );
  const quickHandlers: Record<QuickAction, () => void> = {
    workspaces: () => onWorkspaces?.(),
    record: () => open(ROUTES.compose, false, { record: true }),
    import: () => open(ROUTES.import),
  };
  const showContinue =
    view === 'list' &&
    filter.text === '' &&
    sameFilter(filter, { ...EMPTY_FILTER, ...workspace?.defaultFilter });
  const waiting = !online && outbox.length > 0 && <PendingOutbox entries={outbox} />;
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
    <section className="flex flex-col gap-5">
      {online && taxonomyReady && !outboxDismissed && outbox.length > 0 && (
        <Suspense fallback={null}>
          <OutboxDialog
            entries={outbox}
            taxonomy={taxonomy}
            onSend={sendQueued}
            onClose={() => setOutboxDismissed(true)}
          />
        </Suspense>
      )}
      {importing && taxonomyReady && (
        <Suspense fallback={<Loading label={t('import.loading')} />}>
          <ImportDialog
            taxonomy={taxonomy}
            workspaces={workspaces ?? []}
            currentWorkspaceId={workspace?.id}
            today={today}
            locale={locale}
            onClose={onClose}
            onImported={(result) => {
              onClose();
              toasts.current?.showImported(result);
              void refreshNotes();
            }}
          />
        </Suspense>
      )}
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
            sheetOpen={filtersOpen}
            onSheetOpenChange={setFiltersOpen}
            notes={list.rankingNotes}
            ranked={ranked}
            onOpenNote={(id) => open(notePath(id))}
            onSmartSearch={list.smartSearch}
            smartPending={list.smartPending}
            understood={list.isUnderstood}
            onAllWorkspaces={onAllWorkspaces}
            showAllWorkspaces={(workspaces?.length ?? 0) > 1}
            savedDefault={workspace?.defaultFilter ?? null}
            {...(workspace && {
              onSaveDefault: () => {
                const { text: _text, ...defaultFilter } = filter;
                editWorkspace.mutate({ id: workspace.id, patch: { defaultFilter } });
              },
            })}
            sort={
              <div className="flex flex-col gap-3">
                <SortSelect
                  value={settings?.noteSort ?? DEFAULT_NOTE_SORT}
                  onChange={(noteSort) => saveSort.mutate({ noteSort })}
                />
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
      )}
      <p role="status" className="sr-only">
        {todayMode
          ? ''
          : list.isUnderstood
            ? visible.length === 0
              ? t('filters.foundNone')
              : t('filters.found', { count: visible.length })
            : ''}
      </p>
      {list.smartNotice !== null && (
        <Notice tone="info">
          {list.smartNotice === 'offline' ? t('filters.smartOffline') : t('filters.smartFailed')}
        </Notice>
      )}
      {!todayMode && (
        <CategoryStrip
          ranked={ranked}
          filter={filter}
          onChange={setFilter}
          onOpenAll={() => setFiltersOpen(true)}
        />
      )}
      {!todayMode && (
        <Segmented
          label={t('views.label')}
          options={['list', 'board'] as const}
          value={view}
          labelOf={(o) => t(`views.${o ?? 'list'}`)}
          onChange={(next) => {
            const params = new URLSearchParams(search);
            if (next === 'board') params.set('view', 'board');
            else params.delete('view');
            const qs = params.toString();
            void navigate({ pathname, search: qs ? `?${qs}` : '' }, { replace: true });
          }}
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
      <div className="max-sm:pb-[calc(7rem+env(safe-area-inset-bottom))]">
        {groups ? (
          <TodayList
            {...rowProps}
            groups={groups}
            lang={locale}
            onAllNotes={() => void navigate({ pathname: ROUTES.notes })}
          />
        ) : boardMode ? (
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
      {actions.failed && <Notice tone="danger">{t('notes.error')}</Notice>}
    </section>
  );
}
