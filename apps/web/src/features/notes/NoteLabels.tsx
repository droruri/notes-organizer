import type { Note, Taxonomy } from '@notes/shared';
import { useTranslation } from 'react-i18next';

const deletedStyle = (deleted: boolean) => (deleted ? 'line-through opacity-60' : '');

/**
 * A note's tags (up to `tagLimit`, then `+N`) and its tinted category labels, in taxonomy order.
 * Below `lg` the categories form a full-bleed footer, so the parent must be a card padded
 * `p-3 ps-4` that clips its corners.
 */
export function NoteLabels({
  note,
  categories,
  tagLimit,
}: {
  note: Pick<Note, 'tagIds'>;
  /** This note's categories, in taxonomy order. */
  categories: Taxonomy['categories'];
  tagLimit?: number | undefined;
}) {
  const { t } = useTranslation();
  if (categories.length === 0) return null;
  const tags = categories.flatMap((c) => c.tags).filter((tag) => note.tagIds.includes(tag.id));
  const shown = tags.slice(0, tagLimit);
  const rest = tags.length - shown.length;
  return (
    <div className="mt-auto flex flex-col gap-2 text-sm">
      {shown.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {shown.map((tag) => (
            <span
              key={tag.id}
              className={`tag-box max-w-full min-w-0 wrap-anywhere ${deletedStyle(tag.deleted)}`}
            >
              {tag.name}
            </span>
          ))}
          {rest > 0 && (
            <span className="text-muted tabular-nums">
              <span aria-hidden="true" dir="ltr">
                +{rest}
              </span>
              <span className="sr-only">{t('notes.moreTags', { count: rest })}</span>
            </span>
          )}
        </div>
      )}
      <div className="flex flex-col max-lg:-ms-4 max-lg:-me-3 max-lg:-mb-3 lg:flex-row lg:flex-wrap lg:gap-1.5">
        {categories.map((c) => (
          <span
            key={c.id}
            data-color={c.color}
            className={`cat-pill min-w-0 wrap-anywhere max-lg:rounded-none max-lg:border-0 max-lg:py-1 max-lg:ps-4 max-lg:pe-3 ${deletedStyle(c.deleted)}`}
          >
            {c.name}
          </span>
        ))}
      </div>
    </div>
  );
}
