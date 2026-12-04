import { useTranslation } from 'react-i18next';

/** The reminder date-time input with a clear button. */
export function RemindField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-end gap-2">
      <label className="label flex-1">
        {t('notes.remindAt')}
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field text-fg"
        />
      </label>
      {value !== '' && (
        <button type="button" onClick={() => onChange('')} className="btn btn-sm">
          {t('notes.clearRemind')}
        </button>
      )}
    </div>
  );
}
