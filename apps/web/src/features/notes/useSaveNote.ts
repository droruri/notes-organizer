import type { NoteEdit, Workspace } from '@notes/shared';
import type { RefObject } from 'react';
import { useUpdateNote, useWorkspaces } from '../../api';
import type { NotesToastsHandle } from './NotesToasts';

/** Saves the edit or review form; a note that lands in another workspace says so in a toast. */
export function useSaveNote({
  workspace,
  toasts,
  onSaved,
}: {
  workspace: Workspace | undefined;
  toasts: RefObject<NotesToastsHandle | null>;
  onSaved: () => void;
}) {
  const update = useUpdateNote();
  const workspaces = useWorkspaces();
  return {
    pending: update.isPending,
    failed: update.isError,
    reset: update.reset,
    onSubmit: (id: string, edit: NoteEdit) =>
      update.mutate(
        { id, edit },
        {
          onSuccess: (saved) => {
            if (workspace && saved.workspaceId !== workspace.id) {
              const name = workspaces.data?.find((w) => w.id === saved.workspaceId)?.name ?? null;
              toasts.current?.showSavedIn(name);
            }
            onSaved();
          },
        },
      ),
  };
}
