import type { NewTag } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Chip } from './Chip';
import type { Picked, TagRow } from './pickerState';

/** The "tags" fieldset: one row of chips per category, offered category or unplaced new tags. */
export function TagRows({
  rows,
  value,
  onToggleTag,
  onRemoveNewTag,
}: {
  rows: TagRow[];
  value: Picked;
  onToggleTag: (categoryId: string, id: string) => void;
  onRemoveNewTag: (tag: NewTag) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">{t('notes.picker.tags')}</legend>
      <p aria-hidden="true" className="text-sm font-medium text-muted">
        {t('notes.picker.tags')}
      </p>
      {rows.map((row) => (
        <fieldset key={row.key} className={`flex flex-wrap items-center gap-2 ${row.hidden ?? ''}`}>
          {row.label !== '' && <legend className="mb-1 text-xs text-muted">{row.label}</legend>}
          {row.tags.map((tag) => (
            <Chip
              key={tag.id}
              tag
              label={tag.name}
              selected={value.tagIds.includes(tag.id)}
              onClick={() => row.categoryId !== undefined && onToggleTag(row.categoryId, tag.id)}
            />
          ))}
          {row.newTags.map((tag) => (
            <Chip
              key={`new-${tag.name}-${value.newTags.indexOf(tag)}`}
              tag
              label={tag.name}
              isNew
              selected
              onClick={() => onRemoveNewTag(tag)}
            />
          ))}
        </fieldset>
      ))}
    </fieldset>
  );
}
