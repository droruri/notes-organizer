import type { Category, Tag } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { InlineEditForm } from '../../ui/InlineEditForm';
import { ColorControl } from './ColorControl';
import { ImportanceControl } from './ImportanceControl';
import { TagRow } from './TagRow';
import type { RowActions } from './taxonomyActions';

/** Edits one category: name, importance, pin, color, its tags and the add-tag form. */
export function CategoryEditor({
  category: c,
  actions: a,
  onTag,
  titled,
}: {
  category: Category & { tags: Tag[] };
  actions: RowActions;
  onTag: (tagId: string) => void;
  /** Show the name as a heading; the phone accordion already shows it above. */
  titled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={`flex flex-col gap-3 p-4 ${c.deleted ? 'text-muted opacity-70' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        {a.isRenaming('category', c.id) ? (
          <InlineEditForm
            label={t('taxonomy.renameLabel', { name: c.name })}
            value={a.draft}
            onChange={a.setDraft}
            onSubmit={() => a.submitRename('category', c.id)}
            onCancel={a.cancel}
            disabled={a.busy}
            saveLabel={t('taxonomy.save')}
            cancelLabel={t('taxonomy.cancel')}
          />
        ) : (
          <>
            {titled && (
              <h2 className="me-auto min-w-0 text-lg font-semibold wrap-anywhere">
                {c.name}
                {c.deleted && <span className="pill ms-2">{t('taxonomy.deleted')}</span>}
              </h2>
            )}
            {c.deleted ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={t('taxonomy.restoreItem', { name: c.name })}
                disabled={a.busy}
                onClick={() => a.restore('category', c.id)}
              >
                {t('taxonomy.restore')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={t('taxonomy.renameItem', { name: c.name })}
                  disabled={a.busy}
                  onClick={() => a.startRename('category', c.id, c.name)}
                >
                  {t('taxonomy.rename')}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-danger"
                  aria-label={t('taxonomy.deleteItem', { name: c.name })}
                  disabled={a.busy}
                  onClick={() => a.remove('category', c.id)}
                >
                  {t('taxonomy.delete')}
                </button>
              </>
            )}
          </>
        )}
      </div>

      {c.deleted ? (
        c.importance && (
          <span className="pill self-start">
            {t('taxonomy.importance.pill', { level: t(`taxonomy.importance.${c.importance}`) })}
          </span>
        )
      ) : (
        <ImportanceControl
          name={c.name}
          value={c.importance}
          disabled={a.busy}
          onChange={(next) => a.setImportance(c.id, next)}
        />
      )}

      <button
        type="button"
        aria-pressed={c.pinned}
        disabled={a.busy}
        className="btn btn-ghost min-h-11 max-w-full min-w-11 self-start py-2 text-start wrap-anywhere whitespace-normal"
        onClick={() => a.setPinned(c.id, !c.pinned)}
      >
        <Icon name="pin" aria-hidden="true" />
        {c.pinned
          ? t('taxonomy.pin.unpin', { name: c.name })
          : t('taxonomy.pin.pin', { name: c.name })}
      </button>

      {!c.deleted && (
        <ColorControl
          name={c.name}
          value={c.color}
          disabled={a.busy}
          onChange={(next) => a.setColor(c.id, next)}
        />
      )}

      <ul className="flex flex-col gap-2">
        {c.tags.map((tag) => (
          <TagRow key={tag.id} tag={tag} actions={a} onTag={onTag} />
        ))}
      </ul>

      {!c.deleted &&
        (a.isAddingTag(c.id) ? (
          <InlineEditForm
            label={t('taxonomy.newTagIn', { name: c.name })}
            value={a.draft}
            onChange={a.setDraft}
            onSubmit={() => a.submitTag(c.id)}
            onCancel={a.cancel}
            disabled={a.busy}
            saveLabel={t('taxonomy.save')}
            cancelLabel={t('taxonomy.cancel')}
          />
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm self-start"
            aria-label={t('taxonomy.addTagTo', { name: c.name })}
            disabled={a.busy}
            onClick={() => a.startAddTag(c.id)}
          >
            <Icon name="plus" size={14} />
            {t('taxonomy.addTag')}
          </button>
        ))}
    </div>
  );
}
