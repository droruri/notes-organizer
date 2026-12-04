import type { Tag } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { InlineEditForm } from '../../ui/InlineEditForm';
import type { RowActions } from './taxonomyActions';

/** One tag: its chip (opens the notes filtered to it) with rename, delete and restore. */
export function TagRow({
  tag,
  actions: a,
  onTag,
}: {
  tag: Tag;
  actions: RowActions;
  onTag: (tagId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <li
      className={`flex flex-wrap items-center gap-2 ${tag.deleted ? 'text-muted opacity-70' : ''}`}
    >
      {a.isRenaming('tag', tag.id) ? (
        <InlineEditForm
          label={t('taxonomy.renameLabel', { name: tag.name })}
          value={a.draft}
          onChange={a.setDraft}
          onSubmit={() => a.submitRename('tag', tag.id)}
          onCancel={a.cancel}
          disabled={a.busy}
          saveLabel={t('taxonomy.save')}
          cancelLabel={t('taxonomy.cancel')}
        />
      ) : (
        <>
          {tag.deleted ? (
            <span className="me-auto">
              {tag.name}
              <span className="pill ms-2">{t('taxonomy.deleted')}</span>
            </span>
          ) : (
            <button type="button" className="chip chip-tag me-auto" onClick={() => onTag(tag.id)}>
              {tag.name}
            </button>
          )}
          {tag.deleted ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={t('taxonomy.restoreItem', { name: tag.name })}
              disabled={a.busy}
              onClick={() => a.restore('tag', tag.id)}
            >
              {t('taxonomy.restore')}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={t('taxonomy.renameItem', { name: tag.name })}
                disabled={a.busy}
                onClick={() => a.startRename('tag', tag.id, tag.name)}
              >
                {t('taxonomy.rename')}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-danger"
                aria-label={t('taxonomy.deleteItem', { name: tag.name })}
                disabled={a.busy}
                onClick={() => a.remove('tag', tag.id)}
              >
                {t('taxonomy.delete')}
              </button>
            </>
          )}
        </>
      )}
    </li>
  );
}
