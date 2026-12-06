import type { Taxonomy } from '@notes/shared';

/** Stands in for the categories until they load, so the saved notes show without waiting for them. */
export const EMPTY_TAXONOMY: Taxonomy = { categories: [] };
