import { type Attachment } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { FileRow } from './FileRow';
import { Thumbnail } from './Thumbnail';

/** One saved file: thumbnail or file row, plus a two-tap remove button when editable. */
export function AttachmentItem({
  noteId,
  a,
  editable,
  confirming,
  onDownload,
  onRemove,
  onBlurRemove,
}: {
  noteId: string;
  a: Attachment;
  editable: boolean;
  confirming: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onBlurRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1">
        {a.mime.startsWith('image/') ? (
          <Thumbnail noteId={noteId} a={a} onDownload={onDownload} />
        ) : (
          <FileRow a={a} onOpen={onDownload} label={t('attachments.open', { name: a.name })} />
        )}
      </div>
      {editable && (
        <button
          type="button"
          onClick={onRemove}
          onBlur={onBlurRemove}
          aria-label={
            confirming
              ? t('attachments.confirmRemoveNamed', { name: a.name })
              : t('attachments.remove', { name: a.name })
          }
          className={`btn btn-sm shrink-0 ${confirming ? '' : 'btn-icon'}`}
        >
          {confirming ? t('attachments.confirmRemove') : <Icon name="close" size={14} />}
        </button>
      )}
    </li>
  );
}
