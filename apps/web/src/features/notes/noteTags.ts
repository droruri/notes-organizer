import type { Note, Taxonomy } from '@notes/shared';

/** The note's tags among `categories`, in taxonomy order. */
export const noteTags = (note: Pick<Note, 'tagIds'>, categories: Taxonomy['categories']) =>
  categories.flatMap((c) => c.tags).filter((tag) => note.tagIds.includes(tag.id));

/** A deleted tag or category still shows on its notes, struck through. */
export const deletedStyle = (deleted: boolean) => (deleted ? 'line-through opacity-60' : '');
