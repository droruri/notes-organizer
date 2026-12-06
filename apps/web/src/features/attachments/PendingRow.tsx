import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** An upload in flight (spinner) or failed (message + retry). */
export function PendingRow({
  name,
  error,
  onRetry,
}: {
  name: string;
  error: string | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-2 text-sm">
      {error === null ? (
        <span aria-hidden="true" className="spinner" />
      ) : (
        <Icon name="file" size={16} className="shrink-0 text-muted" />
      )}
      <span dir="auto" className="min-w-0 flex-1 truncate">
        {name}
      </span>
      {error === null ? (
        <span className="sr-only">{t('attachments.uploading')}</span>
      ) : (
        <>
          <span role="alert" className="text-danger">
            {error}
          </span>
          <button type="button" onClick={onRetry} className="btn btn-sm shrink-0">
            {t('attachments.retry')}
          </button>
        </>
      )}
    </li>
  );
}
