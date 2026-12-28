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
  useTaxonomy,
} from '../../api';
import { ApiRequestError } from '../../lib/api';
import { NavBar } from '../../ui/NavBar';
import { Icon } from '../../ui/Icon';
import { Loading } from '../../ui/Loading';
import { CategoryRow } from './CategoryRow';
import { errorKey, type Kind, type RowActions } from './taxonomyActions';
import { Notice } from '../../ui/Notice';

/** What the inline form is open for: renaming an item, or adding a tag to a category. */
type Editing = { type: 'rename'; kind: Kind; id: string } | { type: 'addTag'; categoryId: string };

/** Categories & tags: every category with its tags; add, rename, delete and restore inline. */
export function TaxonomyScreen({
  onBack,
  onTag,
}: {
  onBack: () => void;
  /** Open the notes list filtered to this tag. */
  onTag: (tagId: string) => void;
}) {
  const { t } = useTranslation();
  const [newCategory, setNewCategory] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const taxonomy = useTaxonomy();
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
  const write = <V,>(
    m: {
      mutate: (vars: V, options: { onSuccess: () => void; onError: (err: Error) => void }) => void;
    },
    vars: V,
    onDone?: () => void,
  ) => {
    setError(null);
    m.mutate(vars, {
      onSuccess: () => {
        setEditing(null);
        setDraft('');
        onDone?.();
      },
      onError: showError,
    });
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
        ? write(renameCategory, { id, name: draft })
        : write(renameTag, { id, name: draft }),
    submitTag: (categoryId) => write(createTag, { categoryId, name: draft }),
    remove: (kind, id) => write(kind === 'category' ? deleteCategory : deleteTag, id),
    restore: (kind, id) => write(kind === 'category' ? restoreCategory : restoreTag, id),
    setImportance: (id, importance) => write(setImportance, { id, importance }),
    setColor: (id, color) => write(setColor, { id, color }),
    setPinned: (id, pinned) => write(setPinned, { id, pinned }),
  };

  return (
    <section className="enter-rise detail-screen flex flex-col gap-5">
      <NavBar title={t('taxonomy.title')} onBack={onBack} />

      <form
        className="card flex flex-wrap items-center gap-3 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          // The save settles only after the list refetch: keep a next name typed meanwhile.
          write(createCategory, newCategory, () =>
            setNewCategory((current) => (current === newCategory ? '' : current)),
          );
        }}
      >
        <input
          aria-label={t('taxonomy.newCategory')}
          placeholder={t('taxonomy.newCategory')}
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          required
          className="field min-w-40 flex-1"
        />
        <button type="submit" disabled={busy} className="btn btn-primary">
          <Icon name="plus" size={16} />
          {t('taxonomy.addCategory')}
        </button>
      </form>

      {error && <Notice tone="danger">{error}</Notice>}
      {taxonomy.isPending && <Loading label={t('taxonomy.loading')} />}
      {taxonomy.isError && <Notice tone="danger">{t('taxonomy.errors.generic')}</Notice>}

      {taxonomy.data && (
        <ul className="group-list">
          {taxonomy.data.categories.map((c) => (
            <CategoryRow key={c.id} category={c} actions={actions} onTag={onTag} />
          ))}
        </ul>
      )}
    </section>
  );
}
