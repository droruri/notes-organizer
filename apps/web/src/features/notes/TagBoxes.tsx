import type { Taxonomy } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { deletedStyle } from './noteTags';

export function TagBoxes({
  tags,
  limit,
}: {
  tags: Taxonomy['categories'][number]['tags'];
  /** Show this many, then `+N`. */
  limit?: number | undefined;
}) {
  const { t } = useTranslation();
  const shown = tags.slice(0, limit);
  const rest = tags.length - shown.length;
  return (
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
  );
}
