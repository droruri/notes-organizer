import { useTranslation } from 'react-i18next';

/** "Make a checklist" / "Undo" for the body's lines. */
export function ChecklistConvertButton({
  undo,
  count,
  onClick,
}: {
  undo: boolean;
  count: number;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" className="btn btn-sm self-start" onClick={onClick}>
      {undo ? t('notes.checklist.undo') : t('notes.checklist.make', { count })}
    </button>
  );
}
