import { useTranslation } from 'react-i18next';
import { useSlow } from '../../ui/useSlow';

/** The NavBar actions: Cancel (desktop) and Submit. */
export function EditorActions({
  busy,
  canSubmit,
  onCancel,
}: {
  busy: boolean;
  canSubmit: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const slow = useSlow(busy);
  return (
    <>
      <button type="button" onClick={onCancel} className="btn btn-ghost max-lg:hidden">
        {t('notes.cancel')}
      </button>
      <button
        type="submit"
        disabled={busy || !canSubmit}
        className="btn btn-primary min-h-11 lg:min-h-0"
      >
        {busy && <span aria-hidden="true" className="spinner" />}
        {busy ? (slow ? t('notes.submittingSlow') : t('notes.submitting')) : t('notes.submit')}
      </button>
    </>
  );
}
