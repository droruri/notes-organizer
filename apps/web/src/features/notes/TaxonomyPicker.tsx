import type { Taxonomy } from '@notes/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { CategoryDialog } from './CategoryDialog';
import { Chip } from './Chip';
import { NewTaxonomyForm } from './NewTaxonomyForm';
import {
  buildTagRows,
  offeredNames,
  toggle,
  usableCategories,
  withCategories,
  withToggledNewCategory,
  withToggledTag,
  type Picked,
} from './pickerState';
import { TagRows } from './TagRows';

export type { Picked };

export function TaxonomyPicker({
  taxonomy,
  value,
  onChange,
}: {
  taxonomy: Taxonomy;
  value: Picked;
  onChange: (next: Picked) => void;
}) {
  const { t } = useTranslation();
  const [pinned, setPinned] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const usable = usableCategories(taxonomy);
  const offered = offeredNames(value);

  const setCategories = (categoryIds: string[]) =>
    onChange(withCategories(value, usable, categoryIds));
  const isInline = (id: string) =>
    (value.suggestedCategoryIds ?? []).includes(id) ||
    value.categoryIds.includes(id) ||
    pinned.includes(id);
  const confirmDialog = (ids: string[]) => {
    setPinned([
      ...pinned,
      ...ids.filter((id) => !pinned.includes(id) && !value.categoryIds.includes(id)),
    ]);
    setCategories(ids);
    setDialogOpen(false);
    moreRef.current?.focus();
  };
  const tagRows = buildTagRows(usable, offered, value, isInline);

  return (
    <fieldset className="card flex min-w-0 flex-col gap-3 p-4">
      <legend className="sr-only">{t('notes.picker.categories')}</legend>
      <p aria-hidden="true" className="text-sm font-medium text-muted">
        {t('notes.picker.categories')}
      </p>
      <div className="flex flex-wrap gap-2">
        {usable.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            color={c.color}
            selected={value.categoryIds.includes(c.id)}
            className={isInline(c.id) ? '' : 'max-sm:hidden'}
            onClick={() => setCategories(toggle(value.categoryIds, c.id))}
          />
        ))}
        {offered.map((n) => (
          <Chip
            key={n}
            label={n}
            isNew
            selected={value.newCategories.includes(n)}
            onClick={() => onChange(withToggledNewCategory(value, n))}
          />
        ))}
        <button
          ref={moreRef}
          type="button"
          onClick={() => setDialogOpen(true)}
          className="chip border-dashed border-line-strong sm:hidden"
        >
          <Icon name="plus" size={14} />
          {t('notes.picker.more')}
        </button>
      </div>
      {dialogOpen && (
        <CategoryDialog
          categories={usable}
          selected={value.categoryIds}
          suggested={value.suggestedCategoryIds ?? []}
          onConfirm={confirmDialog}
          onClose={() => {
            setDialogOpen(false);
            moreRef.current?.focus();
          }}
        />
      )}
      {tagRows.length > 0 && (
        <TagRows
          rows={tagRows}
          value={value}
          onToggleTag={(categoryId, id) => onChange(withToggledTag(value, categoryId, id))}
          onRemoveNewTag={(tag) =>
            onChange({ ...value, newTags: value.newTags.filter((x) => x !== tag) })
          }
        />
      )}
      <NewTaxonomyForm usable={usable} value={value} onChange={onChange} />
    </fieldset>
  );
}
