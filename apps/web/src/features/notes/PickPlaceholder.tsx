import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** The empty detail pane on desktop: asks to pick a note or add one. */
export function PickPlaceholder({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted">
      <p className="font-medium">{t('notes.pick')}</p>
      <button type="button" onClick={onAdd} className="btn btn-primary">
        <Icon name="plus" size={18} />
        {t('notes.add')}
      </button>
    </div>
  );
}
