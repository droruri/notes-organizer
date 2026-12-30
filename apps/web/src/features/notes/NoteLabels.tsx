import type { Note, Taxonomy } from '@notes/shared';
import { CategoryLabels } from './CategoryLabels';
import { noteTags } from './noteTags';
import { TagBoxes } from './TagBoxes';

/**
 * A note's tags (up to `tagLimit`, then `+N`) and its tinted category labels, in taxonomy order.
 * With `footer`, below `lg` the categories form a full-bleed footer, so the parent must be a card
 * padded `p-3 ps-4` that clips its corners.
 */
export function NoteLabels({
  note,
  categories,
  tagLimit,
  footer = false,
}: {
  note: Pick<Note, 'tagIds'>;
  /** This note's categories, in taxonomy order. */
  categories: Taxonomy['categories'];
  tagLimit?: number | undefined;
  footer?: boolean;
}) {
  if (categories.length === 0) return null;
  const tags = noteTags(note, categories);
  return (
    <div className="mt-auto flex flex-col gap-2 text-sm">
      {tags.length > 0 && <TagBoxes tags={tags} limit={tagLimit} />}
      <CategoryLabels categories={categories} footer={footer} />
    </div>
  );
}
