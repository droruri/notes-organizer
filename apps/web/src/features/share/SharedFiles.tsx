import { useTranslation } from 'react-i18next';
import { checkSharedFiles } from './checkSharedFiles';
import { SharedTile } from './SharedTile';

/** The files another app shared, under the compose text field. Invalid ones are flagged, not uploaded. */
export function SharedFiles({
  files,
  onRemove,
}: {
  files: readonly File[];
  onRemove: (file: File) => void;
}) {
  const { t } = useTranslation();
  const problems = checkSharedFiles(files);
  if (files.length === 0) return null;
  const valid = problems.filter((p) => p === null).length;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-muted">{t('share.header', { count: valid })}</h3>
      <ul
        aria-label={t('share.list')}
        className="flex gap-2 overflow-x-auto p-1 lg:flex-wrap lg:overflow-visible"
      >
        {files.map((f, i) => (
          <SharedTile
            key={`${f.name}:${f.size}:${i}`}
            file={f}
            problem={problems[i] ?? null}
            onRemove={() => onRemove(f)}
          />
        ))}
      </ul>
    </section>
  );
}
