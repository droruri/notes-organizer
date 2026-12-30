import type { Workspace } from '@notes/shared';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiRequestError } from '../../lib/api';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';

export type RowMode = 'menu' | 'rename' | 'confirm';

const rowErrorKey = (err: unknown) => {
  if (!(err instanceof ApiRequestError)) return 'workspaces.error';
  if (err.code === 'name_taken') return 'workspaces.nameTaken';
  if (err.code === 'invalid_name') return 'workspaces.invalidName';
  if (err.code === 'is_default') return 'workspaces.isDefault';
  if (err.code === 'not_found') return 'workspaces.notFound';
  return 'workspaces.error';
};

/** One workspace in the dialog: the radio to pick it, and its menu / rename / confirm-delete state. */
export function WorkspaceRow({
  workspace: w,
  current,
  mode,
  defaultName,
  renameValue,
  renamePending,
  deletePending,
  error,
  onRenameValue,
  onPick,
  onToggleMenu,
  onStartRename,
  onSaveRename,
  onCancel,
  onMakeDefault,
  onAskDelete,
  onConfirmDelete,
}: {
  workspace: Workspace;
  current: boolean;
  mode: RowMode | null;
  defaultName: string;
  renameValue: string;
  renamePending: boolean;
  deletePending: boolean;
  /** The failed edit/delete of this row, shown while the row is open. */
  error: { value: unknown } | null;
  onRenameValue: (value: string) => void;
  onPick: () => void;
  onToggleMenu: () => void;
  onStartRename: () => void;
  onSaveRename: () => void;
  onCancel: () => void;
  onMakeDefault: () => void;
  onAskDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const { t } = useTranslation();
  const onRenameKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCancel();
    }
  };
  return (
    <div className="flex flex-col p-1">
      {mode === 'rename' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveRename();
          }}
          className="flex items-center gap-1"
        >
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => onRenameValue(e.target.value)}
            onKeyDown={onRenameKey}
            enterKeyHint="done"
            dir="auto"
            aria-label={t('workspaces.renameLabel')}
            className="field min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={renamePending}
            aria-label={t('workspaces.save')}
            className="btn btn-ghost btn-icon min-h-11 min-w-11"
          >
            <Icon name="check" size={18} />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-1">
          <button
            type="button"
            role="radio"
            aria-checked={current}
            onClick={onPick}
            className={`menu-item min-w-0 flex-1 ${current ? 'text-accent-ink font-semibold' : ''}`}
          >
            <span
              aria-hidden="true"
              className={`size-4 shrink-0 rounded-full border-2 ${current ? 'border-accent-ink bg-accent' : 'border-line'}`}
            />
            <span dir="auto" className="min-w-0 flex-1 truncate text-start">
              {w.name}
            </span>
            {w.isDefault && <span className="pill">{t('workspaces.default')}</span>}
          </button>
          <button
            type="button"
            aria-label={t('workspaces.actions', { name: w.name })}
            aria-expanded={mode === 'menu'}
            onClick={onToggleMenu}
            className="btn btn-ghost btn-icon min-h-11 min-w-11"
          >
            <Icon name="menu" size={16} />
          </button>
        </div>
      )}
      {mode === 'menu' && (
        <div className="flex flex-wrap gap-2 px-3 py-1">
          <button type="button" className="btn btn-sm" onClick={onStartRename}>
            {t('workspaces.rename')}
          </button>
          {!w.isDefault && (
            <button type="button" className="btn btn-sm" onClick={onMakeDefault}>
              {t('workspaces.makeDefault')}
            </button>
          )}
          {!w.isDefault && (
            <button type="button" className="btn btn-sm" onClick={onAskDelete}>
              {t('workspaces.delete')}
            </button>
          )}
        </div>
      )}
      {mode === 'confirm' && (
        <div className="flex flex-col gap-2 px-3 py-1">
          <p>{t('workspaces.confirmDelete', { name: w.name, target: defaultName })}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-sm"
              disabled={deletePending}
              onClick={onConfirmDelete}
            >
              {t('workspaces.confirm')}
            </button>
            <button type="button" className="btn btn-sm" onClick={onCancel}>
              {t('workspaces.cancel')}
            </button>
          </div>
        </div>
      )}
      {mode && error && <Notice tone="danger">{t(rowErrorKey(error.value))}</Notice>}
    </div>
  );
}
