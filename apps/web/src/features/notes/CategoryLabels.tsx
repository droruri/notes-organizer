import type { Taxonomy } from '@notes/shared';
import { deletedStyle } from './noteTags';

/** Tinted category labels. With `footer`, below `lg` they form a card's full-bleed footer. */
export function CategoryLabels({
  categories,
  footer = false,
}: {
  categories: Taxonomy['categories'];
  footer?: boolean;
}) {
  return (
    <div
      className={
        footer
          ? 'flex flex-col max-lg:-ms-4 max-lg:-me-3 max-lg:-mb-3 lg:flex-row lg:flex-wrap lg:gap-1.5'
          : 'flex flex-wrap gap-1.5'
      }
    >
      {categories.map((c) => (
        <span
          key={c.id}
          data-color={c.color}
          className={`cat-pill min-w-0 wrap-anywhere ${footer ? 'max-lg:rounded-none max-lg:border-0 max-lg:py-1 max-lg:ps-4 max-lg:pe-3' : ''} ${deletedStyle(c.deleted)}`}
        >
          {c.name}
        </span>
      ))}
    </div>
  );
}
