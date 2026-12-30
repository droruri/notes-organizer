import type { Workspace } from '@notes/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useCreateWorkspace, useDeleteWorkspace, useEditWorkspace } from '../../api';
import { ApiRequestError } from '../../lib/api';
import { Sheet } from '../../ui/Sheet';
import { Notice } from '../../ui/Notice';
import { WorkspaceRow, type RowMode } from './WorkspaceRow';

/** Bottom sheet: pick the current workspace (a radio list), add one, or rename / make default / delete. */
export function WorkspacesDialog({
  workspaces,
  currentId,
  loadFailed = false,
  onPick,
  onClose,
}: {
  workspaces: Workspace[];
  currentId: string | undefined;
  loadFailed?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const add = useCreateWorkspace({ onSuccess: () => setName('') });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !add.isPending) add.mutate(name);
  };
  const [active, setActive] = useState<{ id: string; mode: RowMode } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const defaultName = workspaces.find((w) => w.isDefault)?.name ?? '';
  const edit = useEditWorkspace({ onSuccess: () => setActive(null) });
  const remove = useDeleteWorkspace({
    onSuccess: (id) => {
      setActive(null);
      const fallback = workspaces.find((w) => w.isDefault);
      if (id === currentId && fallback) onPick(fallback.id);
    },
  });
  const saveRename = (w: Workspace) => {
    const next = renameValue.trim();
    if (next === '' || next === w.name) return setActive(null);
    if (!edit.isPending) edit.mutate({ id: w.id, patch: { name: next } });
  };
  const taken = add.error instanceof ApiRequestError && add.error.code === 'name_taken';
  return (
    <Sheet
      title={t('workspaces.title')}
      onClose={onClose}
      dirty={name !== '' || (active?.mode === 'rename' && renameValue !== '')}
    >
      {(close) => (
        <>
          <div className="flex flex-col gap-2 p-4">
            <div role="radiogroup" aria-label={t('workspaces.title')} className="group-list">
              {workspaces.map((w) => {
                const mode = active?.id === w.id ? active.mode : null;
                const failed = edit.isError ? edit : remove.isError ? remove : null;
                return (
                  <WorkspaceRow
                    key={w.id}
                    workspace={w}
                    current={w.id === currentId}
                    mode={mode}
                    defaultName={defaultName}
                    renameValue={renameValue}
                    renamePending={edit.isPending}
                    deletePending={remove.isPending}
                    error={failed && { value: edit.error ?? remove.error }}
                    onRenameValue={setRenameValue}
                    onPick={() => {
                      onPick(w.id);
                      close();
                    }}
                    onToggleMenu={() => {
                      edit.reset();
                      remove.reset();
                      setActive(mode === 'menu' ? null : { id: w.id, mode: 'menu' });
                    }}
                    onStartRename={() => {
                      setRenameValue(w.name);
                      setActive({ id: w.id, mode: 'rename' });
                    }}
                    onSaveRename={() => saveRename(w)}
                    onCancel={() => setActive(null)}
                    onMakeDefault={() => edit.mutate({ id: w.id, patch: { isDefault: true } })}
                    onAskDelete={() => setActive({ id: w.id, mode: 'confirm' })}
                    onConfirmDelete={() => remove.mutate(w.id)}
                  />
                );
              })}
            </div>
            {loadFailed && <Notice tone="danger">{t('workspaces.loadError')}</Notice>}
          </div>
          <form onSubmit={submit} className="flex flex-col gap-2 border-t border-line p-4">
            <div className="flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                dir="auto"
                aria-label={t('workspaces.nameLabel')}
                placeholder={t('workspaces.nameLabel')}
                className="field min-w-0 flex-1"
              />
              <button
                type="submit"
                disabled={add.isPending || name.trim() === ''}
                className="btn btn-primary"
              >
                {t('workspaces.add')}
              </button>
            </div>
            {add.isError && (
              <Notice tone="danger">
                {taken ? t('workspaces.nameTaken') : t('workspaces.error')}
              </Notice>
            )}
          </form>
        </>
      )}
    </Sheet>
  );
}
