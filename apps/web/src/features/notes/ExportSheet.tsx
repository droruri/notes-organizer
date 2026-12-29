import type { Note, Taxonomy, Workspace } from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localToday } from '../../lib/i18n';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { Sheet } from '../../ui/Sheet';
import { useTimeout } from '../../ui/useTimeout';
import { notesToMarkdown } from './exportNotes';

/** How long the copy button says "Copied". */
const COPIED_MS = 2000;

function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Copy or download the notes as they were when the sheet opened; a later sync changes nothing. */
export function ExportSheet({
  notes,
  taxonomy,
  workspaces,
  onClose,
}: {
  notes: Note[];
  taxonomy: Taxonomy;
  workspaces: Workspace[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [snapshot] = useState(() => {
    const today = localToday();
    const text = notesToMarkdown({ notes, taxonomy, workspaces, today });
    return { today, text, count: notes.length };
  });
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useTimeout(copiedAt, () => setCopiedAt(null), COPIED_MS);
  const copied = copiedAt !== null;
  const size = new Intl.NumberFormat(i18n.language, { maximumSignificantDigits: 2 }).format(
    snapshot.text.length,
  );

  async function copy() {
    try {
      // A missing clipboard (insecure context) throws here too.
      await navigator.clipboard.writeText(snapshot.text);
      setFailed(false);
      setCopiedAt(Date.now());
    } catch {
      setCopiedAt(null);
      setFailed(true);
    }
  }

  return (
    <Sheet title={t('export.title')} onClose={onClose}>
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1">
          <p className="font-semibold">{t('export.summary', { count: snapshot.count, size })}</p>
          <p className="text-sm text-muted">{t('export.scope')}</p>
          <p className="text-sm text-muted">{t('export.privacy')}</p>
        </div>
        {failed && <Notice tone="danger">{t('export.copyFailed')}</Notice>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => void copy()} className="btn btn-primary sm:flex-1">
            <Icon name={copied ? 'check' : 'copy'} />
            {t(copied ? 'export.copied' : 'export.copy')}
          </button>
          <button
            type="button"
            onClick={() => download(snapshot.text, `notes-${snapshot.today}.md`)}
            className="btn sm:flex-1"
          >
            <Icon name="download" />
            {t('export.download')}
          </button>
        </div>
        <span role="status" className="sr-only">
          {copied ? t('export.copied') : ''}
        </span>
      </div>
    </Sheet>
  );
}
