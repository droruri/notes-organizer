import { ATTACHMENT_MIMES } from '@notes/shared';
import { useRef, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** Hidden file inputs (files, camera) and the buttons that open them. */
export function UploadControls({ onPick }: { onPick: (e: ChangeEvent<HTMLInputElement>) => void }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ATTACHMENT_MIMES.join(',')}
        aria-label={t('attachments.add')}
        data-testid="attachment-input"
        onChange={onPick}
      />
      <input
        ref={camera}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        aria-label={t('attachments.takePhoto')}
        data-testid="attachment-camera-input"
        onChange={onPick}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => input.current?.click()} className="btn btn-sm">
          <Icon name="paperclip" size={14} />
          {t('attachments.add')}
        </button>
        <button type="button" onClick={() => camera.current?.click()} className="btn btn-sm">
          <Icon name="camera" size={14} />
          {t('attachments.takePhoto')}
        </button>
      </div>
    </>
  );
}
