import {
  DEFAULT_NOTE_SORT,
  DEFAULT_QUICK_ACTIONS,
  QuickAction,
  EMPTY_FILTER,
  NoteSort,
  filterNotes,
  sortNotes,
  NoteCreated,
  type NoteEdit,
  type Note,
  type NoteFilter,
  type NoteStatus,
  DEFAULT_NOTE_FORM,
  type Taxonomy,
  type Workspace,
  suggestionOf,
} from '@notes/shared';
import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Navigate, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router';
import {
  useChangeNoteStatus,
  useCreateNote,
  useCreateVoiceNote,
  useDeleteNote,
  useEditWorkspace,
  useFilterFromText,
  useNotes,
  useRefreshNotes,
  useSaveSettings,
  useSettings,
  useSnoozeNote,
  useTaxonomy,
  useToggleNoteChecklist,
  useToggleNoteItem,
  useUpdateNote,
  useWorkspaces,
} from '../../api';
import { ApiNetworkError } from '../../lib/api';
import { apiLocale, localToday } from '../../lib/i18n';
import {
  addToOutbox,
  readOutbox,
  readOutboxAudio,
  removeFromOutbox,
  type OutboxEntry,
} from '../offline/outbox';
import { reportNetworkFailure, useOnline } from '../offline/useOnline';
import { checkSharedFiles } from '../share/checkSharedFiles';
import { clearShare, readShare } from '../share/shareTarget';
import { ROUTES, editPath, notePath, useGoBack } from '../shell/routes';
import { Loading } from '../../ui/Loading';
import { Icon } from '../../ui/Icon';
import { Panes } from '../../ui/Panes';
import { useScrolledPast } from '../../ui/useScrolledPast';
import { pushWithTransition, useViewTransitionCommit } from '../../ui/viewTransition';
import { loadEditor } from './loadEditor';
import { NoteView } from './NoteView';
import { NoteFilters } from './NoteFilters';
import { ContinueRow } from './ContinueRow';
import { CategoryStrip } from './CategoryStrip';
import { TodayList } from './TodayList';
import { todayCount, todayGroups } from './todayGroups';
import { rankCategories } from './categoryRank';
import { toggleItem } from './checklist';
import { NotesToasts, type NotesToastsHandle } from './NotesToasts';
import { NoteList } from './NoteList';
import { BoardList } from './BoardList';
import { Density, setDensity, useDensity } from './density';
import { Segmented } from '../../ui/Segmented';
import { recordOpen } from './recent';
import { ComposeForm } from './ComposeForm';
import { useEscape } from '../../ui/useEscape';
import { shouldCloseOnEscape, useNoteShortcuts } from './useNoteShortcuts';
import { Notice } from '../../ui/Notice';

// The editor, outbox, chat and import open only on request, so they load in their own chunks.
// Hovering or focusing a note (or the chat button) starts that download early.
const NoteEditor = lazy(() => loadEditor().then((m) => ({ default: m.NoteEditor })));
const OutboxDialog = lazy(() =>
  import('../offline/OutboxDialog').then((m) => ({ default: m.OutboxDialog })),
);
const loadChat = () => import('../chat/ChatPanel');
const ChatPanel = lazy(() => loadChat().then((m) => ({ default: m.ChatPanel })));
const ImportDialog = lazy(() =>
  import('../import/ImportDialog').then((m) => ({ default: m.ImportDialog })),
);

/** Stands in for the categories until they load, so the saved notes show without waiting for them. */
const EMPTY_TAXONOMY: Taxonomy = { categories: [] };

const QUICK_ICONS: Record<QuickAction, { icon: 'layers' | 'mic' | 'upload' }> = {
  workspaces: { icon: 'layers' },
  record: { icon: 'mic' },
  import: { icon: 'upload' },
};

/** Compose, review and edit slide in as pushed screens. */
const isPushed = (to: string) =>
  to === ROUTES.compose || to === ROUTES.review || to.startsWith(notePath(''));

/** The client's local date as YYYY-MM-DD. */

/** Key-order-independent equality for two filters (their values are plain JSON). */
function sameFilter(a: NoteFilter, b: NoteFilter): boolean {
  const canon = (f: NoteFilter) =>
    JSON.stringify(Object.entries(f).sort(([x], [y]) => x.localeCompare(y)));
  return canon(a) === canon(b);
}

export function NotesScreen({
  initialTagId = null,
  workspace,
  onWorkspaces,
}: {
  /** Start with the list filtered to this tag. */
  initialTagId?: string | null;
  /** The current workspace: new notes go there and the list shows only its notes. */
  workspace?: Workspace;
  /** Opens the workspaces sheet (the Workspaces quick action). */
  onWorkspaces?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [titleSentinel, titleCollapsed] = useScrolledPast<HTMLDivElement>();
  const { pathname, search, state } = useLocation();
  // The URL is untrusted: only exactly `view=today` switches the list to the Today view.
  const [searchParams] = useSearchParams();
  const viewParam = searchParams.get('view');
  const view = viewParam === 'today' || viewParam === 'board' ? viewParam : 'list';
  const todayMode = view === 'today';
  const boardMode = view === 'board';
  const density = useDensity();
  const chatOpen = pathname === ROUTES.chat;
  const importing = pathname === ROUTES.import;
  const editId = useMatch('/notes/:id/edit')?.params.id;
  const viewId = useMatch('/notes/:id')?.params.id;
  const openId = editId ?? viewId;
  useEffect(() => {
    if (openId !== undefined) recordOpen(openId);
  }, [openId]);
  const detailOpen =
    pathname === ROUTES.compose || pathname === ROUTES.review || openId !== undefined;
  // Each page keeps the list's `?tag=` so the filtered list stays mounted behind it.
  useViewTransitionCommit(pathname);
  const open = (to: string, replace = false, routeState?: NoteCreated | { record: true }) => {
    const go = () => void navigate({ pathname: to, search }, { replace, state: routeState });
    if (isPushed(to)) pushWithTransition(go);
    else go();
  };
  // History state is untrusted: only a well-formed `{ record: true }` auto-starts the recorder.
  const autoRecord = z.object({ record: z.literal(true) }).safeParse(state).success;
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [sharedFiles, setSharedFiles] = useState<File[]>([]);
  // Valid shared files handed to the editor of the note just created, in memory.
  const [handoff, setHandoff] = useState<{ noteId: string; files: File[] } | null>(null);
  // A share from another app (kept across sign-in) opens the add-note editor with the shared text.
  // The stash stays until the note is created, compose is cancelled, or the user signs out.
  useEffect(() => {
    let live = true;
    void readShare().then((share) => {
      if (!live || !share) return;
      if (share.files.length > 0) setSharedFiles(share.files);
      if (share.text !== undefined) setText((current) => current || (share.text ?? ''));
      if (pathname !== ROUTES.compose) open(ROUTES.compose, true);
    });
    return () => {
      live = false;
    };
    // Once per mount: the pending share is read when the screen first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const notes = useNotes();
  const taxonomy = useTaxonomy();
  const settings = useSettings();
  const workspaces = useWorkspaces();
  // Mobile quick actions next to "New Note", in canonical order; the default while settings load.
  const quickActions = QuickAction.options.filter(
    (a) =>
      (settings.data?.quickActions ?? DEFAULT_QUICK_ACTIONS).includes(a) &&
      (a !== 'workspaces' || onWorkspaces),
  );
  const quickHandlers: Record<QuickAction, () => void> = {
    workspaces: () => onWorkspaces?.(),
    record: () => open(ROUTES.compose, false, { record: true }),
    import: () => open(ROUTES.import),
  };
  const quickLabels: Record<QuickAction, string> = {
    workspaces: t('workspaces.menu'),
    record: t('voice.record'),
    import: t('import.open'),
  };
  // Toasts and their undo state live in `NotesToasts`; the screen only tells it what to show.
  const toasts = useRef<NotesToastsHandle>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [filter, setFilter] = useState<NoteFilter>(
    initialTagId === null
      ? { ...EMPTY_FILTER, ...workspace?.defaultFilter }
      : { ...EMPTY_FILTER, tagIds: [initialTagId] },
  );
  // Search text lags the input so typing stays responsive while every body is scanned.
  const deferredText = useDeferredValue(filter.text);
  // Smart search: the sentence becomes a filter. `understood` is that filter object, so any edit
  // (a new object) drops the "הבנתי:" label; the notice belongs to the text it was raised for.
  const [smartPending, setSmartPending] = useState(false);
  const [understood, setUnderstood] = useState<NoteFilter | null>(null);
  const [smartNotice, setSmartNotice] = useState<{
    kind: 'offline' | 'failed';
    text: string;
  } | null>(null);
  const smartMutation = useFilterFromText();
  const smartSearch = (text: string) => {
    if (!online) {
      setSmartNotice({ kind: 'offline', text: filter.text });
      return;
    }
    setSmartNotice(null);
    setSmartPending(true);
    smartMutation.mutate(
      { text, today: localToday(), locale: apiLocale(i18n.language) },
      {
        onSuccess: (res) => {
          setFilter(res.filter);
          setUnderstood(res.filter);
        },
        onError: (err) => {
          if (err instanceof ApiNetworkError) reportNetworkFailure();
          setSmartNotice({ kind: 'failed', text: filter.text });
        },
        onSettled: () => setSmartPending(false),
      },
    );
  };
  // Apply a workspace's saved default when the workspace changes (adjusting state during render,
  // so open child routes are not remounted).
  const [appliedFor, setAppliedFor] = useState(workspace?.id);
  if (workspace?.id !== appliedFor) {
    setAppliedFor(workspace?.id);
    setFilter({ ...EMPTY_FILTER, ...workspace?.defaultFilter });
  }
  const editWorkspace = useEditWorkspace();
  const saveSort = useSaveSettings();

  const meta = (clientId: string = crypto.randomUUID(), workspaceId = workspace?.id) => ({
    clientId,
    ...(workspaceId ? { workspaceId } : {}),
    today: localToday(),
    locale: apiLocale(i18n.language),
  });
  /** The draft is ready: review it. From compose it replaces the page, so back returns to the list. */
  const onDraft = async (draft: NoteCreated, fromCompose = true) => {
    clearErrors();
    const problems = checkSharedFiles(sharedFiles);
    const files = sharedFiles.filter((_, i) => problems[i] === null);
    setHandoff(files.length > 0 ? { noteId: draft.note.id, files } : null);
    setSharedFiles([]);
    void clearShare();
    open(ROUTES.review, fromCompose, draft);
  };
  const online = useOnline();
  const [allWorkspaces, setAllWorkspaces] = useState(false);
  const [outbox, setOutbox] = useState(readOutbox);
  const [outboxDismissed, setOutboxDismissed] = useState(false);
  const waiting = !online && outbox.length > 0 && (
    <section aria-labelledby="pending-title" className="flex flex-col gap-2">
      <h3 id="pending-title" className="text-sm font-semibold text-muted">
        {t('offline.pending', { count: outbox.length })}
      </h3>
      <ul className="flex flex-col gap-2">
        {outbox.map((e) => (
          <li key={e.clientId} dir="auto" className="card p-3 text-sm">
            {e.body || t('offline.voiceNote')}
          </li>
        ))}
      </ul>
    </section>
  );

  /** Queue a note on the device instead of sending it. */
  const saveOffline = async (
    body: string,
    audio?: Blob,
    clientId: string = crypto.randomUUID(),
    title: string = '',
  ) => {
    const ok = await addToOutbox(
      {
        clientId,
        body,
        ...(title.trim() ? { title } : {}),
        ...(workspace ? { workspaceId: workspace.id } : {}),
      },
      audio,
    );
    setOutbox(readOutbox());
    toasts.current?.showOffline(ok ? 'saved' : 'failed');
    if (ok) {
      void clearShare();
      setText('');
      setTitle('');
      goBack();
    }
  };
  /** A network-level failure (no HTTP answer) means we are offline after all. Keeps the clientId so a retry is safe. */
  const queueOnNetworkError = async (
    err: unknown,
    body: string,
    clientId: string,
    audio?: Blob,
    title?: string,
  ) => {
    if (err instanceof ApiNetworkError) {
      reportNetworkFailure();
      await saveOffline(body, audio, clientId, title);
    }
  };
  const create = useCreateNote();
  const createVoice = useCreateVoiceNote();
  // Separate instances for the outbox resend, so its failures never show on the compose form.
  const resend = useCreateNote();
  const resendVoice = useCreateVoiceNote();
  const sendNote = (body: string, title: string, clientId: string) =>
    create.mutate(
      { body, ...(title.trim() ? { title } : {}), ...meta(clientId) },
      {
        onSuccess: (draft) => onDraft(draft),
        onError: (err) => queueOnNetworkError(err, body, clientId, undefined, title),
      },
    );
  const sendVoice = (audio: Blob, title: string, clientId: string) =>
    createVoice.mutate(
      { audio, meta: { ...(title.trim() ? { title } : {}), ...meta(clientId) } },
      {
        onSuccess: (draft) => onDraft(draft),
        onError: (err) => queueOnNetworkError(err, '', clientId, audio, title),
      },
    );

  /** Send one queued note with its own `clientId`; it leaves the outbox only after success. */
  const sendQueued = async (entry: OutboxEntry, body: string) => {
    const queued = meta(entry.clientId, entry.workspaceId ?? workspace?.id);
    let draft: NoteCreated;
    if (entry.hasAudio) {
      const audio = await readOutboxAudio(entry.clientId);
      if (!audio) {
        // The recording is gone, so this note can never be sent; drop it instead of leaving it stuck.
        console.warn('outbox: recording missing; dropping note');
        await removeFromOutbox(entry.clientId);
        setOutbox(readOutbox());
        return;
      }
      draft = await resendVoice.mutateAsync({
        audio,
        meta: { ...(entry.title ? { title: entry.title } : {}), ...queued },
      });
    } else {
      draft = await resend.mutateAsync({
        body,
        ...(entry.title ? { title: entry.title } : {}),
        ...queued,
      });
    }
    await removeFromOutbox(entry.clientId);
    setOutbox(readOutbox());
    await onDraft(draft, false);
  };
  const refreshNotes = useRefreshNotes();
  const submit = useUpdateNote();
  const saveEdit = (id: string, edit: NoteEdit) =>
    submit.mutate(
      { id, edit },
      {
        onSuccess: (saved) => {
          if (workspace && saved.workspaceId !== workspace.id) {
            toasts.current?.showSavedIn(
              workspaces.data?.find((w) => w.id === saved.workspaceId)?.name ?? null,
            );
          }
          setText('');
          setTitle('');
          goBack();
        },
      },
    );
  const changeStatus = useChangeNoteStatus();
  const toggle = useToggleNoteItem();
  const toggleChecklist = useToggleNoteChecklist();
  const pendingId = changeStatus.isPending
    ? changeStatus.variables.id
    : toggle.isPending
      ? toggle.variables.id
      : undefined;
  const clearErrors = () => {
    toggle.reset();
    toggleChecklist.reset();
    submit.reset();
    remove.reset();
    changeStatus.reset();
  };

  const remove = useDeleteNote();
  const removeNote = (id: string) =>
    remove.mutate(id, {
      onSuccess: () => {
        // Leave the editor before the refetch can drop the note and redirect over it.
        goBack();
        toasts.current?.showDeleted(id);
      },
    });
  const snooze = useSnoozeNote();
  const snoozeNote = (id: string, day: string | null, fromUndo = false) =>
    snooze.mutate(
      { id, day },
      {
        onSuccess: () =>
          day !== null && !fromUndo
            ? toasts.current?.showSnoozed(id, day)
            : toasts.current?.hideSnoozed(),
      },
    );

  // Saving a draft leads to the review editor, so fetch it while the user types.
  useEffect(() => {
    if (pathname === ROUTES.compose) void loadEditor();
  }, [pathname]);
  const composeForm = pathname === ROUTES.compose && (
    <ComposeForm
      title={title}
      text={text}
      onTitle={setTitle}
      onText={setText}
      online={online}
      suggesting={create.isPending}
      suggestFailed={create.isError}
      voicePending={createVoice.isPending}
      voiceFailed={createVoice.isError}
      saveFailed={saveFailed}
      autoRecord={autoRecord}
      files={sharedFiles}
      onRemoveFile={(f) => setSharedFiles((cur) => cur.filter((x) => x !== f))}
      onSuggest={() => {
        if (online) sendNote(text, title, crypto.randomUUID());
        else void saveOffline(text, undefined, undefined, title);
      }}
      onVoice={(audio) =>
        online
          ? sendVoice(audio, title, crypto.randomUUID())
          : void saveOffline('', audio, undefined, title)
      }
      onCancel={() => {
        void clearShare();
        setSharedFiles([]);
        goBack();
      }}
    />
  );
  const pickPlaceholder = (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted">
      <p className="font-medium">{t('notes.pick')}</p>
      <button type="button" onClick={() => open(ROUTES.compose)} className="btn btn-primary">
        <Icon name="plus" size={18} />
        {t('notes.add')}
      </button>
    </div>
  );

  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = localToday();
  const sort = settings.data?.noteSort ?? DEFAULT_NOTE_SORT;
  const acrossWorkspaces = allWorkspaces && (workspaces.data?.length ?? 0) > 1;
  const workspaceId = workspace?.id;
  const noteRows = notes.data;
  const inWorkspace = useMemo(() => {
    const all = noteRows ?? [];
    return workspaceId && !acrossWorkspaces
      ? all.filter((n) => n.workspaceId === workspaceId)
      : all;
  }, [noteRows, workspaceId, acrossWorkspaces]);
  const deferredFilter = useMemo(() => ({ ...filter, text: deferredText }), [filter, deferredText]);
  const visible = useMemo(
    () =>
      todayMode ? [] : sortNotes(filterNotes(inWorkspace, deferredFilter, today), sort, today),
    [todayMode, inWorkspace, deferredFilter, sort, today],
  );
  const groups = useMemo(
    () => (todayMode ? todayGroups(inWorkspace, today, sort) : null),
    [todayMode, inWorkspace, today, sort],
  );
  const workspaceNames = useMemo(
    () =>
      acrossWorkspaces ? new Map((workspaces.data ?? []).map((w) => [w.id, w.name])) : undefined,
    [acrossWorkspaces, workspaces.data],
  );
  // Ranking and search only see notes once a workspace resolves (or across all workspaces),
  // matching the pre-memo `rankingNotes` behaviour.
  const rankingNotes = useMemo(
    () => (workspaceId || acrossWorkspaces ? inWorkspace : []),
    [workspaceId, acrossWorkspaces, inWorkspace],
  );
  // Stable card callbacks: they read the latest handlers through a ref, so a toast or any
  // other screen state change doesn't redraw the memoized cards.
  const latest = useRef({ clearErrors, open, changeStatus, snoozeNote, toggle });
  useEffect(() => {
    latest.current = { clearErrors, open, changeStatus, snoozeNote, toggle };
  });
  const onOpenNote = useCallback((note: Note) => {
    latest.current.clearErrors();
    latest.current.open(notePath(note.id));
  }, []);
  const onStatusNote = useCallback((note: Note, status: NoteStatus | null) => {
    latest.current.changeStatus.mutate({ id: note.id, status });
  }, []);
  const onSnoozeNote = useCallback((note: Note, day: string | null) => {
    latest.current.snoozeNote(note.id, day);
  }, []);
  const onToggleNoteItem = useCallback((note: Note, index: number) => {
    latest.current.toggle.mutate({ id: note.id, body: toggleItem(note.body, index) });
  }, []);
  const hiddenStatuses =
    settings.data?.noteForm.status.hiddenValues ?? DEFAULT_NOTE_FORM.status.hiddenValues;
  const rankCats = taxonomy.data?.categories;
  const ranked = useMemo(
    () => rankCategories(rankingNotes, rankCats ?? []),
    [rankingNotes, rankCats],
  );

  useNoteShortcuts({
    onNew: () => {
      if (pathname !== ROUTES.compose) open(ROUTES.compose);
    },
  });
  // Esc closes the open note on desktop; open sheets handle their own Esc.
  useEscape((e) => {
    if (detailOpen && shouldCloseOnEscape(e)) goBack();
  });

  // Every return goes through `screen`, so the toasts keep one slot (and their state) even when a
  // branch swaps the rest, e.g. the redirect after deleting the note open in the view.
  const screen = (content: ReactNode) => (
    <>
      {content}
      <NotesToasts
        ref={toasts}
        outboxCount={outbox.length}
        onShowUnread={() => setFilter({ ...EMPTY_FILTER, unreadLinksOnly: true })}
        onUndoSnooze={(id) => snoozeNote(id, null, true)}
        onSaveFailedChange={setSaveFailed}
      />
    </>
  );

  if (!notes.data) {
    if (notes.isError || !online) {
      return screen(
        <Panes
          detail={composeForm}
          list={
            <section className="flex flex-col items-start gap-4">
              {online ? (
                <Notice tone="danger">{t('notes.error')}</Notice>
              ) : (
                <Notice tone="info">{t('offline.noData')}</Notice>
              )}
              <button
                type="button"
                onClick={() => open(ROUTES.compose)}
                className="btn btn-primary"
              >
                <Icon name="plus" size={18} />
                {t('notes.add')}
              </button>
              {waiting}
            </section>
          }
        />,
      );
    }
    return screen(
      composeForm ? (
        <Panes list={null} detail={composeForm} />
      ) : (
        <Loading label={t('status.checking')} />
      ),
    );
  }

  // The saved notes show before the categories do: an empty taxonomy stands in until they arrive.
  const taxonomyReady = taxonomy.data !== undefined;
  const taxonomyData = taxonomy.data ?? EMPTY_TAXONOMY;

  let editor: ReactNode = null;
  if (viewId !== undefined) {
    const viewed = notes.data.find((n) => n.id === viewId);
    // A missing note is a redirect guard: skip the list so it never flashes.
    if (!viewed) return screen(<Navigate to={ROUTES.notes} replace />);
    editor = (
      <NoteView
        key={viewed.id}
        note={viewed}
        taxonomy={taxonomyData}
        onBack={goBack}
        onEdit={() => open(editPath(viewed.id))}
        onToggleItem={(note, index) =>
          toggle.mutate({ id: note.id, body: toggleItem(note.body, index) })
        }
        togglePending={toggle.isPending}
        onToggleChecklist={(note, itemId) =>
          toggleChecklist.mutate({
            id: note.id,
            checklist: note.checklist.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
          })
        }
        checklistDisabled={!online}
        checklistError={toggleChecklist.isError}
        workspaceName={workspaces.data?.find((w) => w.id === viewed.workspaceId)?.name}
        today={today}
        onSnooze={onSnoozeNote}
      />
    );
  } else if (pathname === ROUTES.review || editId !== undefined) {
    // History state survives a reload, so it is untrusted like any other input.
    const parsed = pathname === ROUTES.review ? NoteCreated.safeParse(state) : undefined;
    const edited = notes.data.find((n) => n.id === editId);
    const note = parsed?.success ? parsed.data.note : edited;
    if ((parsed && !parsed.success) || !note) {
      // A bad or missing note is a redirect guard, not a mode: skip the list so it never flashes.
      return screen(<Navigate to={ROUTES.notes} replace />);
    } else if (!taxonomyReady) {
      // The pickers would offer no categories, and saving would drop the note's own.
      editor = taxonomy.isError ? (
        <Notice tone="danger">{t('notes.error')}</Notice>
      ) : (
        <Loading label={t('notes.loading')} />
      );
    } else {
      editor = (
        <Suspense fallback={<Loading label={t('notes.loading')} />}>
          <NoteEditor
            key={note.id}
            note={note}
            suggestion={parsed?.success ? parsed.data.suggestion : suggestionOf(note)}
            taxonomy={taxonomyData}
            busy={submit.isPending}
            failed={submit.isError || remove.isError}
            onSubmit={(edit) => saveEdit(note.id, edit)}
            onCancel={goBack}
            canReanalyze
            onDelete={() => removeNote(note.id)}
            today={localToday()}
            attachable
            initialFiles={handoff?.noteId === note.id ? handoff.files : undefined}
            workspaces={workspaces.data}
          />
        </Suspense>
      );
    }
  }

  const chatPanel = chatOpen && (
    <Suspense fallback={<Loading label={t('chat.loading')} />}>
      <ChatPanel
        notes={notes.data}
        onOpenNote={(note) => {
          open(notePath(note.id), true);
        }}
        onClose={goBack}
        onApplied={() => {
          void refreshNotes();
        }}
      />
    </Suspense>
  );
  const showAllWorkspaces = (workspaces.data?.length ?? 0) > 1;
  const shownCount = groups ? todayCount(groups) : visible.length;
  const showContinue =
    view === 'list' &&
    filter.text === '' &&
    sameFilter(filter, { ...EMPTY_FILTER, ...workspace?.defaultFilter });
  const locale = apiLocale(i18n.language);
  return screen(
    <Panes
      wide={boardMode}
      placeholder={pickPlaceholder}
      detail={composeForm || editor || chatPanel}
      list={
        <section className="flex flex-col gap-5">
          {online && taxonomyReady && !outboxDismissed && outbox.length > 0 && (
            <Suspense fallback={null}>
              <OutboxDialog
                entries={outbox}
                taxonomy={taxonomyData}
                onSend={sendQueued}
                onClose={() => setOutboxDismissed(true)}
              />
            </Suspense>
          )}
          {importing && taxonomyReady && (
            <Suspense fallback={<Loading label={t('import.loading')} />}>
              <ImportDialog
                taxonomy={taxonomyData}
                workspaces={workspaces.data ?? []}
                currentWorkspaceId={workspace?.id}
                today={today}
                locale={locale}
                onClose={goBack}
                onImported={(result) => {
                  goBack();
                  toasts.current?.showImported(result);
                  void refreshNotes();
                }}
              />
            </Suspense>
          )}
          <div ref={titleSentinel} aria-hidden="true" className="-mb-5 h-px lg:hidden" />
          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col">
              <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight">
                {todayMode ? t('today.title') : (workspace?.name ?? t('notes.title'))}
              </h2>
              <p className="text-sm text-muted tabular-nums">
                {t('notes.count', { count: shownCount })}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => open(ROUTES.chat)}
                onPointerEnter={() => void loadChat()}
                onFocus={() => void loadChat()}
                className="btn min-h-11"
              >
                <Icon name="spark" size={16} className="text-accent" />
                {t('chat.open')}
              </button>
              <button
                type="button"
                onClick={() => open(ROUTES.compose, false, { record: true })}
                className="btn max-lg:hidden"
              >
                <Icon name="mic" size={16} />
                {t('voice.record')}
              </button>
              <div className="max-lg:fixed max-lg:end-4 max-lg:bottom-[calc(var(--tab-h)+1rem+env(safe-area-inset-bottom))] max-lg:z-20 max-lg:flex max-lg:flex-row-reverse max-lg:items-center max-lg:gap-1.5 lg:contents">
                <button
                  type="button"
                  onClick={() => open(ROUTES.compose)}
                  className="btn btn-primary max-lg:h-14 max-lg:rounded-full max-lg:px-5 max-lg:text-base max-lg:shadow-[0_10px_28px_-8px_color-mix(in_oklab,var(--accent)_55%,transparent)] lg:hidden"
                >
                  <Icon name="plus" size={22} />
                  {t('notes.add')}
                </button>
                {quickActions.map((a) => {
                  const { icon } = QUICK_ICONS[a];
                  const label = quickLabels[a];
                  const iconOnly = quickActions.length > 1;
                  return (
                    <button
                      key={a}
                      type="button"
                      data-quick-action={a}
                      aria-label={iconOnly ? label : undefined}
                      onClick={quickHandlers[a]}
                      className={`btn h-12 rounded-full lg:hidden ${iconOnly ? 'size-12 p-0' : 'px-5'}`}
                    >
                      <Icon name={icon} size={22} />
                      {!iconOnly && label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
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
                taxonomy={taxonomyData}
                taxonomyReady={taxonomyReady}
                allWorkspaces={acrossWorkspaces}
                sheetOpen={filtersOpen}
                onSheetOpenChange={setFiltersOpen}
                notes={rankingNotes}
                ranked={ranked}
                onOpenNote={(id) => open(notePath(id))}
                onSmartSearch={smartSearch}
                smartPending={smartPending}
                understood={understood === filter}
                onAllWorkspaces={setAllWorkspaces}
                showAllWorkspaces={showAllWorkspaces}
                savedDefault={workspace?.defaultFilter ?? null}
                {...(workspace && {
                  onSaveDefault: () => {
                    const { text: _text, ...defaultFilter } = filter;
                    editWorkspace.mutate({ id: workspace.id, patch: { defaultFilter } });
                  },
                })}
                sort={
                  <div className="flex flex-col gap-3">
                    <label className="flex items-center gap-2 text-sm text-muted">
                      <span className="shrink-0">{t('notes.sort.label')}</span>
                      <select
                        value={sort}
                        onChange={(e) => {
                          const next = NoteSort.safeParse(e.target.value);
                          if (next.success) saveSort.mutate({ noteSort: next.data });
                        }}
                        className="field min-h-11 w-auto py-1 text-sm text-fg"
                      >
                        {NoteSort.options.map((o) => (
                          <option key={o} value={o}>
                            {t(`notes.sort.${o}`)}
                          </option>
                        ))}
                      </select>
                    </label>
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
              : understood === filter
                ? visible.length === 0
                  ? t('filters.foundNone')
                  : t('filters.found', { count: visible.length })
                : ''}
          </p>
          {smartNotice !== null && smartNotice.text === filter.text && (
            <Notice tone="info">
              {smartNotice.kind === 'offline'
                ? t('filters.smartOffline')
                : t('filters.smartFailed')}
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
              taxonomy={taxonomyData}
              today={today}
              onOpen={(note) => {
                clearErrors();
                open(notePath(note.id));
              }}
            />
          )}
          <div className="max-sm:pb-[calc(7rem+env(safe-area-inset-bottom))]">
            {groups ? (
              <TodayList
                groups={groups}
                lang={locale}
                onAllNotes={() => void navigate({ pathname: ROUTES.notes })}
                workspaceNames={workspaceNames}
                taxonomy={taxonomyData}
                today={today}
                selectedId={openId}
                onOpen={onOpenNote}
                onStatus={onStatusNote}
                onSnooze={onSnoozeNote}
                onToggleItem={onToggleNoteItem}
                hiddenStatuses={hiddenStatuses}
                statusPendingId={pendingId}
              />
            ) : boardMode ? (
              <BoardList
                visible={visible}
                workspaceNames={workspaceNames}
                taxonomy={taxonomyData}
                today={today}
                selectedId={openId}
                onOpen={onOpenNote}
                onStatus={onStatusNote}
                onSnooze={onSnoozeNote}
                onToggleItem={onToggleNoteItem}
                hiddenStatuses={hiddenStatuses}
                statusPendingId={pendingId}
              />
            ) : (
              <NoteList
                notes={visible}
                filtered={inWorkspace.length > 0}
                workspaceNames={workspaceNames}
                taxonomy={taxonomyData}
                today={today}
                selectedId={openId}
                foldDone={filter.text === '' && filter.statuses.length === 0}
                onOpen={onOpenNote}
                onStatus={onStatusNote}
                onSnooze={onSnoozeNote}
                onToggleItem={onToggleNoteItem}
                hiddenStatuses={hiddenStatuses}
                statusPendingId={pendingId}
                onAdd={() => open(ROUTES.compose)}
              />
            )}
          </div>
          {(changeStatus.isError || toggle.isError || snooze.isError) && (
            <Notice tone="danger">{t('notes.error')}</Notice>
          )}
        </section>
      }
    />,
  );
}
