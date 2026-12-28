import type { Note, NoteStatus } from '@notes/shared';
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import {
  useChangeNoteStatus,
  useDeleteNote,
  useSnoozeNote,
  useToggleNoteChecklist,
  useToggleNoteItem,
} from '../../api';
import { notePath } from '../shell/routes';
import { toggleItem } from './checklist';
import type { NotesToastsHandle } from './NotesToasts';

/**
 * What a note card can do: status, snooze, item toggles and delete, behind callbacks whose
 * identity never changes (they read the latest handlers through a ref), so memoized cards
 * don't redraw.
 */
export function useNoteCardActions({
  open,
  toasts,
  goBack,
  onClearErrors,
}: {
  open: (to: string) => void;
  toasts: RefObject<NotesToastsHandle | null>;
  goBack: () => void;
  /** Resets mutations owned by the caller, together with this hook's own. */
  onClearErrors?: () => void;
}) {
  const changeStatus = useChangeNoteStatus();
  const toggle = useToggleNoteItem();
  const toggleChecklist = useToggleNoteChecklist();
  const snooze = useSnoozeNote();
  const remove = useDeleteNote();
  const pendingId = changeStatus.isPending
    ? changeStatus.variables.id
    : toggle.isPending
      ? toggle.variables.id
      : undefined;
  const clearErrors = () => {
    toggle.reset();
    toggleChecklist.reset();
    remove.reset();
    changeStatus.reset();
    onClearErrors?.();
  };
  const removeNote = (id: string) =>
    remove.mutate(id, {
      onSuccess: () => {
        // Leave the editor before the refetch can drop the note and redirect over it.
        goBack();
        toasts.current?.showDeleted(id);
      },
    });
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

  const latest = useRef({ clearErrors, open, changeStatus, snoozeNote, toggle });
  useEffect(() => {
    latest.current = { clearErrors, open, changeStatus, snoozeNote, toggle };
  });
  const onOpen = useCallback((note: Note) => {
    latest.current.clearErrors();
    latest.current.open(notePath(note.id));
  }, []);
  const onStatus = useCallback((note: Note, status: NoteStatus | null) => {
    latest.current.changeStatus.mutate({ id: note.id, status });
  }, []);
  const onSnooze = useCallback((note: Note, day: string | null) => {
    latest.current.snoozeNote(note.id, day);
  }, []);
  const onToggleItem = useCallback((note: Note, index: number) => {
    latest.current.toggle.mutate({ id: note.id, body: toggleItem(note.body, index) });
  }, []);

  return {
    onOpen,
    onStatus,
    onSnooze,
    onToggleItem,
    snoozeNote,
    removeNote,
    removeFailed: remove.isError,
    toggle,
    toggleChecklist,
    pendingId,
    failed: changeStatus.isError || toggle.isError || snooze.isError,
    clearErrors,
  };
}
