import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTaxonomy } from '../../api';
import { NavBar } from '../../ui/NavBar';
import { Icon } from '../../ui/Icon';
import { Loading } from '../../ui/Loading';
import { useIsWide } from '../../ui/useIsWide';
import { CategoryList } from './CategoryList';
import { useTaxonomyActions } from './useTaxonomyActions';
import { Notice } from '../../ui/Notice';

/** Categories & tags: the categories listed, one of them open for editing. */
export function TaxonomyScreen({
  onBack,
  onTag,
}: {
  onBack: () => void;
  /** Open the notes list filtered to this tag. */
  onTag: (tagId: string) => void;
}) {
  const { t } = useTranslation();
  const wide = useIsWide();
  const [newCategory, setNewCategory] = useState('');
  // `undefined`: nothing picked yet; `null`: the user closed the open phone row.
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const [revealId, setRevealId] = useState<string | null>(null);
  const taxonomy = useTaxonomy();
  const { actions, addCategory, error } = useTaxonomyActions();

  // Stored, not derived, so a rename or pin that reorders the list cannot switch the editor.
  const categories = taxonomy.data?.categories;
  const first = categories?.[0];
  const missing = wide && !categories?.some((c) => c.id === openId);
  if (first && openId !== first.id && (openId === undefined || missing)) setOpenId(first.id);

  const select = (id: string | null) => {
    setOpenId(id);
    setRevealId(wide ? null : id);
  };

  return (
    <section className="enter-rise detail-screen flex flex-col gap-5">
      <NavBar title={t('taxonomy.title')} onBack={onBack} />

      <form
        className="card flex flex-wrap items-center gap-3 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          // The save settles only after the list refetch: keep a next name typed meanwhile.
          addCategory(newCategory, (id) => {
            setNewCategory((current) => (current === newCategory ? '' : current));
            select(id);
          });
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
        <button type="submit" disabled={actions.busy} className="btn btn-primary">
          <Icon name="plus" size={16} />
          {t('taxonomy.addCategory')}
        </button>
      </form>

      {error && <Notice tone="danger">{error}</Notice>}
      {taxonomy.isPending && <Loading label={t('taxonomy.loading')} />}
      {taxonomy.isError && <Notice tone="danger">{t('taxonomy.errors.generic')}</Notice>}

      {taxonomy.data && (
        <CategoryList
          categories={taxonomy.data.categories}
          wide={wide}
          openId={openId}
          revealId={revealId}
          onSelect={select}
          actions={actions}
          onTag={onTag}
        />
      )}
    </section>
  );
}
