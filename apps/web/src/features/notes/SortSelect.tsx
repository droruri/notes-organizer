import { NoteSort } from '@notes/shared';
import { useTranslation } from 'react-i18next';

export function SortSelect({
  value,
  onChange,
}: {
  value: NoteSort;
  onChange: (next: NoteSort) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span className="shrink-0">{t('notes.sort.label')}</span>
      <select
        value={value}
        onChange={(e) => {
          const next = NoteSort.safeParse(e.target.value);
          if (next.success) onChange(next.data);
        }}
        className="field min-h-11 w-auto py-1 text-sm text-fg"
      >
        {NoteSort.options.map((o) => (
          <option key={o} value={o}>
            {t(`notes.sort.${o}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
