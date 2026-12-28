import { suggestionOf, type NoteEdit } from '@notes/shared';
import { lazy, Suspense, useEffect } from 'react';
import { useNotes, useRefreshNotes, useTaxonomy, useWorkspaces } from '../../api';
import { useOnline } from '../offline/useOnline';
import { EMPTY_TAXONOMY } from './taxonomyOrEmpty';
import { useTranslation } from 'react-i18next';
import { localToday } from '../../lib/i18n';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { editPath, notePath } from '../shell/routes';
import { toggleItem } from './checklist';
import { ComposeForm } from './ComposeForm';
import { loadChat } from './loadChat';
import { loadEditor } from './loadEditor';
import type { NoteRoute } from './noteRoute';
import { NoteView } from './NoteView';
import type { useNoteCardActions } from './useNoteCardActions';

// The editor and chat open only on request, so they load in their own chunks.
const NoteEditor = lazy(() => loadEditor().then((m) => ({ default: m.NoteEditor })));
const ChatPanel = lazy(() => loadChat().then((m) => ({ default: m.ChatPanel })));

/** The detail pane: a note's view, its review or edit form, the add-note form, or the chat. */
export function NoteDetail({
  route,
  compose,
  queries,
  actions,
  save,
  handoff,
  open,
  onBack,
}: {
  route: NoteRoute;
  compose: React.ComponentProps<typeof ComposeForm>;
  /** Already observed by the screen: reading them here avoids a second observer refetching. */
  queries: {
    notes: ReturnType<typeof useNotes>;
    taxonomy: ReturnType<typeof useTaxonomy>;
    workspaces: ReturnType<typeof useWorkspaces>;
  };
  actions: ReturnType<typeof useNoteCardActions>;
  save: { pending: boolean; failed: boolean; onSubmit: (id: string, edit: NoteEdit) => void };
  handoff: { noteId: string; files: File[] } | null;
  open: (to: string, replace?: boolean) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const composing = route.kind === 'compose';
  // Saving a draft leads to the review editor, so fetch it while the user types.
  useEffect(() => {
    if (composing) void loadEditor();
  }, [composing]);
  const notes = queries.notes.data ?? [];
  const workspaces = queries.workspaces.data;
  const refreshNotes = useRefreshNotes();
  const taxonomy = queries.taxonomy.data ?? EMPTY_TAXONOMY;
  const taxonomyReady = queries.taxonomy.data !== undefined;
  if (route.kind === 'compose') return <ComposeForm {...compose} />;
  if (route.kind === 'chat') {
    return (
      <Suspense fallback={<Loading label={t('chat.loading')} />}>
        <ChatPanel
          notes={notes}
          onOpenNote={(note) => {
            open(notePath(note.id), true);
          }}
          onClose={onBack}
          onApplied={() => void refreshNotes()}
        />
      </Suspense>
    );
  }
  if (route.kind === 'view') {
    const viewed = route.note;
    const { toggle, toggleChecklist } = actions;
    return (
      <NoteView
        key={viewed.id}
        note={viewed}
        taxonomy={taxonomy}
        onBack={onBack}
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
        workspaceName={workspaces?.find((w) => w.id === viewed.workspaceId)?.name}
        today={localToday()}
        onSnooze={actions.onSnooze}
      />
    );
  }
  if (route.kind !== 'review' && route.kind !== 'edit') return null;
  // The pickers would offer no categories, and saving would drop the note's own.
  if (!taxonomyReady) {
    return queries.taxonomy.isError ? (
      <Notice tone="danger">{t('notes.error')}</Notice>
    ) : (
      <Loading label={t('notes.loading')} />
    );
  }
  const note = route.kind === 'review' ? route.created.note : route.note;
  return (
    <Suspense fallback={<Loading label={t('notes.loading')} />}>
      <NoteEditor
        key={note.id}
        note={note}
        suggestion={route.kind === 'review' ? route.created.suggestion : suggestionOf(note)}
        taxonomy={taxonomy}
        busy={save.pending}
        failed={save.failed}
        onSubmit={(edit) => save.onSubmit(note.id, edit)}
        onCancel={onBack}
        canReanalyze
        onDelete={() => actions.removeNote(note.id)}
        today={localToday()}
        attachable
        initialFiles={handoff?.noteId === note.id ? handoff.files : undefined}
        workspaces={workspaces}
      />
    </Suspense>
  );
}
