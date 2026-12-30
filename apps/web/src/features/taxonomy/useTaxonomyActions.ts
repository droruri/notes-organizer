import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useCreateCategory,
  useCreateTag,
  useDeleteCategory,
  useDeleteTag,
  useRenameCategory,
  useRenameTag,
  useRestoreCategory,
  useRestoreTag,
  useSetCategoryColor,
  useSetCategoryImportance,
  useSetCategoryPinned,
} from '../../api';
import { ApiRequestError } from '../../lib/api';
import { errorKey, type Kind, type RowActions } from './taxonomyActions';

/** What the inline form is open for: renaming an item, or adding a tag to a category. */
type Editing = { type: 'rename'; kind: Kind; id: string } | { type: 'addTag'; categoryId: string };

/** The taxonomy screen's writes and the one inline form they share. */
export function useTaxonomyActions() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createCategory = useCreateCategory();
  const renameCategory = useRenameCategory();
  const setColor = useSetCategoryColor();
  const setPinned = useSetCategoryPinned();
  const setImportance = useSetCategoryImportance();
  const deleteCategory = useDeleteCategory();
  const restoreCategory = useRestoreCategory();
  const createTag = useCreateTag();
  const renameTag = useRenameTag();
  const deleteTag = useDeleteTag();
  const restoreTag = useRestoreTag();
  const busy = [
    createCategory,
    renameCategory,
    setColor,
    setPinned,
    setImportance,
    deleteCategory,
    restoreCategory,
    createTag,
    renameTag,
    deleteTag,
    restoreTag,
  ].some((m) => m.isPending);

  const showError = (err: unknown) =>
    setError(t(errorKey(err instanceof ApiRequestError ? err.code : undefined)));
  const write = <TVars>(
    m: {
      mutate: (
        vars: TVars,
        options: { onSuccess: () => void; onError: (err: Error) => void },
      ) => void;
    },
    vars: TVars,
    onDone?: () => void,
  ) => {
    setError(null);
    m.mutate(vars, { onSuccess: () => onDone?.(), onError: showError });
  };
  // Close only the form that was submitted: a newer one may be open by the time the save lands.
  const closeSubmitted = () => {
    const submitted = editing;
    return () => setEditing((current) => (current === submitted ? null : current));
  };
  const startEdit = (next: Editing, value: string) => {
    setError(null);
    setEditing(next);
    setDraft(value);
  };
  const actions: RowActions = {
    busy,
    draft,
    setDraft,
    cancel: () => setEditing(null),
    isRenaming: (kind, id) =>
      editing?.type === 'rename' && editing.kind === kind && editing.id === id,
    isAddingTag: (categoryId) => editing?.type === 'addTag' && editing.categoryId === categoryId,
    startRename: (kind, id, name) => startEdit({ type: 'rename', kind, id }, name),
    startAddTag: (categoryId) => startEdit({ type: 'addTag', categoryId }, ''),
    submitRename: (kind, id) =>
      kind === 'category'
        ? write(renameCategory, { id, name: draft }, closeSubmitted())
        : write(renameTag, { id, name: draft }, closeSubmitted()),
    submitTag: (categoryId) => write(createTag, { categoryId, name: draft }, closeSubmitted()),
    remove: (kind, id) => write(kind === 'category' ? deleteCategory : deleteTag, id),
    restore: (kind, id) => write(kind === 'category' ? restoreCategory : restoreTag, id),
    setImportance: (id, importance) => write(setImportance, { id, importance }),
    setColor: (id, color) => write(setColor, { id, color }),
    setPinned: (id, pinned) => write(setPinned, { id, pinned }),
  };
  const addCategory = (name: string, onDone: (id: string) => void) => {
    setError(null);
    createCategory.mutate(name, {
      onSuccess: (created) => onDone(created.id),
      onError: showError,
    });
  };

  return { actions, addCategory, error };
}
