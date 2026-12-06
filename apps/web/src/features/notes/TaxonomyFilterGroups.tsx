import type { NoteFilter, Taxonomy } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { FieldGroup } from '../../ui/FieldGroup';
import { Chip } from './Chip';
import { toggle } from './filterState';

/** Category and tag chips of the filters sheet. Deleted taxonomy is greyed but still filters. */
export function TaxonomyFilterGroups({
  filter,
  taxonomy,
  set,
}: {
  filter: NoteFilter;
  taxonomy: Taxonomy;
  set: (patch: Partial<NoteFilter>) => void;
}) {
  const { t } = useTranslation();
  const tags = taxonomy.categories.flatMap((c) => c.tags);
  return (
    <>
      <FieldGroup legend={t('notes.picker.categories')}>
        {taxonomy.categories.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            color={c.color}
            deleted={c.deleted}
            selected={filter.categoryIds.includes(c.id)}
            onClick={() => set({ categoryIds: toggle(filter.categoryIds, c.id) })}
          />
        ))}
      </FieldGroup>
      <FieldGroup legend={t('filters.tags')}>
        {tags.map((tag) => (
          <Chip
            key={tag.id}
            label={tag.name}
            tag
            deleted={tag.deleted}
            selected={filter.tagIds.includes(tag.id)}
            onClick={() => set({ tagIds: toggle(filter.tagIds, tag.id) })}
          />
        ))}
      </FieldGroup>
    </>
  );
}
