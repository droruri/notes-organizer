import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NEW_CATEGORY, byName, withAdded, type Picked, type UsableCategory } from './pickerState';

/** Name input + target select + Add: creates a new category or a new tag. */
export function NewTaxonomyForm({
  usable,
  value,
  onChange,
}: {
  usable: UsableCategory[];
  value: Picked;
  onChange: (next: Picked) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [target, setTarget] = useState(NEW_CATEGORY);
  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const next = withAdded(value, usable, target, trimmed);
    if (next !== value) onChange(next);
    setName('');
  };
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('notes.picker.createLabel')}
        placeholder={t('notes.picker.createLabel')}
        className="field pointer-fine:min-h-9 min-w-40 flex-1 py-1 text-sm"
      />
      <select
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        aria-label={t('notes.picker.createIn')}
        className="field pointer-fine:min-h-9 w-auto py-1 text-sm"
      >
        <option value={NEW_CATEGORY}>{t('notes.picker.newCategory')}</option>
        {usable.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        {[...value.newCategories].sort(byName).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <button type="button" onClick={add} className="btn btn-sm">
        {t('notes.picker.add')}
      </button>
    </div>
  );
}
