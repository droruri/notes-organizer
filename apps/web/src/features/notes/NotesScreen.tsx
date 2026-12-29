import { DEFAULT_NOTE_SORT, EMPTY_FILTER, type NoteCreated, type Workspace } from '@notes/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { useNotes, useSettings, useTaxonomy, useWorkspaces } from '../../api';
import { Loading } from '../../ui/Loading';
import { Panes } from '../../ui/Panes';
import { useOnline } from '../offline/useOnline';
import { ROUTES, useGoBack } from '../shell/routes';
import { composeFormProps } from './composeFormProps';
import { NoteDetail } from './NoteDetail';
import { hasDetail, parseNoteRoute } from './noteRoute';
import { NotesListPane } from './NotesListPane';
import { NotesToasts, type NotesToastsHandle } from './NotesToasts';
import { NotesUnavailable } from './NotesUnavailable';
import { PickPlaceholder } from './PickPlaceholder';
import { EMPTY_TAXONOMY } from './taxonomyOrEmpty';
import { useNoteCapture } from './useNoteCapture';
import { useNoteCardActions } from './useNoteCardActions';
import { useNoteListState } from './useNoteListState';
import { useNotesNavigation } from './useNotesNavigation';
import { useNotesKeys } from './useNotesKeys';
import { useSaveNote } from './useSaveNote';
import { useSharedFiles, useShareIntake } from './useSharedFiles';

/** Reads the route, wires the hooks and lays out the list and detail panes. */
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
  const { t } = useTranslation();
  const goBack = useGoBack();
  const { pathname, state, view, openId, open } = useNotesNavigation();
  const online = useOnline();
  const notes = useNotes();
  const taxonomy = useTaxonomy();
  const workspaces = useWorkspaces();
  // Toasts and their undo state live in `NotesToasts`; the screen only tells it what to show.
  const toasts = useRef<NotesToastsHandle>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [allWorkspaces, setAllWorkspaces] = useState(false);
  const settings = useSettings();
  const sort = settings.data?.noteSort ?? DEFAULT_NOTE_SORT;
  const list = useNoteListState({
    notes: notes.data,
    taxonomy: taxonomy.data,
    workspaces: workspaces.data,
    workspace,
    todayMode: view === 'today',
    sort,
    allWorkspaces,
    initialTagId,
  });
  const shared = useSharedFiles();
  /** The draft is ready: review it. From compose it replaces the page, so back returns to the list. */
  const onDraft = async (draft: NoteCreated, fromCompose = true) => {
    actions.clearErrors();
    shared.handOffTo(draft.note.id);
    open(ROUTES.review, fromCompose, draft);
  };
  const capture = useNoteCapture({ workspace, onDraft, toasts, goBack });
  useShareIntake({
    pathname,
    setSharedFiles: shared.setSharedFiles,
    setText: capture.setText,
    openCompose: () => open(ROUTES.compose, true),
  });
  const save = useSaveNote({
    workspace,
    toasts,
    onSaved: () => {
      capture.clear();
      goBack();
    },
  });
  const actions = useNoteCardActions({ open, toasts, goBack, onClearErrors: save.reset });
  const route = parseNoteRoute(pathname, state, notes.data ?? []);
  useNotesKeys({ route, pathname, open, goBack });
  const detail = hasDetail(route) && (
    <NoteDetail
      route={route}
      compose={composeFormProps({
        capture,
        shared,
        online,
        saveFailed,
        autoRecord: route.kind === 'compose' && route.autoRecord,
        goBack,
      })}
      queries={{ notes, taxonomy, workspaces }}
      actions={actions}
      save={{ ...save, failed: save.failed || actions.removeFailed, onSubmit: save.onSubmit }}
      handoff={shared.handoff}
      open={open}
      onBack={goBack}
    />
  );
  const composing = route.kind === 'compose' && detail;

  // Every branch goes through one fragment, so the toasts keep one slot (and their state) even when
  // a branch swaps the rest, e.g. the redirect after deleting the note open in the view.
  let body;
  if (!notes.data) {
    body =
      notes.isError || !online ? (
        <NotesUnavailable
          online={online}
          outbox={capture.outbox}
          onDelete={capture.deleteQueued}
          detail={composing}
          onAdd={() => open(ROUTES.compose)}
        />
      ) : composing ? (
        <Panes list={null} detail={composing} />
      ) : (
        <Loading label={t('status.checking')} />
      );
  } else if (route.kind === 'redirect') {
    body = <Navigate to={ROUTES.notes} replace />;
  } else {
    body = (
      <Panes
        wide={view === 'board'}
        placeholder={<PickPlaceholder onAdd={() => open(ROUTES.compose)} />}
        detail={detail}
        list={
          <NotesListPane
            view={view}
            importing={route.kind === 'import'}
            list={list}
            actions={actions}
            taxonomy={taxonomy.data ?? EMPTY_TAXONOMY}
            taxonomyReady={taxonomy.data !== undefined}
            workspace={workspace}
            workspaces={workspaces.data}
            settings={settings.data}
            online={online}
            outbox={capture.outbox}
            sendQueued={capture.sendQueued}
            deleteQueued={capture.deleteQueued}
            openId={openId}
            toasts={toasts}
            open={open}
            onWorkspaces={onWorkspaces}
            onAllWorkspaces={setAllWorkspaces}
            onClose={goBack}
          />
        }
      />
    );
  }
  return (
    <>
      {body}
      <NotesToasts
        ref={toasts}
        outboxCount={capture.outbox.length}
        onShowUnread={() => list.setFilter({ ...EMPTY_FILTER, unreadLinksOnly: true })}
        onUndoQueuedDelete={capture.restoreQueued}
        onUndoSnooze={(id) => actions.snoozeNote(id, null, true)}
        onSaveFailedChange={setSaveFailed}
      />
    </>
  );
}
