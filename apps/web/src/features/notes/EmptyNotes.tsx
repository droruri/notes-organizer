import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** The empty list: no notes at all, or none that match the filter. */
export function EmptyNotes({
  filtered,
  onAdd,
}: {
  filtered: boolean;
  onAdd?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <div className="enter-fade flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong/60 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent-ink">
        <Icon name={filtered ? 'search' : 'note'} size={22} />
      </span>
      <p className="font-medium">{t(filtered ? 'notes.noMatches' : 'notes.empty')}</p>
      {!filtered && <p className="max-w-xs text-sm text-muted">{t('notes.emptyHint')}</p>}
      {!filtered && onAdd && (
        <button type="button" onClick={onAdd} className="btn btn-primary mt-2 max-sm:hidden">
          <Icon name="plus" size={18} />
          {t('notes.add')}
        </button>
      )}
    </div>
  );
}
