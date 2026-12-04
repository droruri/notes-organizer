import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { formatSize } from '../attachments/formatSize';
import type { SharedFileProblem } from './checkSharedFiles';

export function SharedTile({
  file,
  problem,
  onRemove,
}: {
  file: File;
  problem: SharedFileProblem | null;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const isImage = file.type.startsWith('image/');
  const url = useMemo(() => (isImage ? URL.createObjectURL(file) : null), [file, isImage]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <li className="flex w-18 shrink-0 flex-col gap-1">
      <div
        className={`relative size-18 overflow-hidden rounded-xl border bg-surface-2 ${
          problem ? 'border-danger' : 'border-line'
        }`}
      >
        {url ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-0.5 p-1">
            <Icon name="file" size={16} className="shrink-0 text-muted" />
            <span dir="auto" className="w-full truncate text-center text-[0.6875rem]">
              {file.name}
            </span>
            <span dir="ltr" className="text-[0.625rem] text-muted">
              {formatSize(file.size)}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('share.remove', { name: file.name })}
          className="absolute end-0 top-0 flex size-11 items-start justify-end p-1"
        >
          <span className="flex size-5 items-center justify-center rounded-full bg-surface">
            <Icon name="close" size={12} />
          </span>
        </button>
      </div>
      {problem && (
        <p role="alert" className="text-[0.6875rem] leading-tight text-danger">
          {t(`share.${problem}`)}
        </p>
      )}
    </li>
  );
}
