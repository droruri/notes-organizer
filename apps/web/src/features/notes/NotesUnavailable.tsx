import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { Panes } from '../../ui/Panes';
import type { OutboxEntry } from '../offline/outbox';
import { PendingOutbox } from './PendingOutbox';

/** The screen while no notes are loaded and none can be: an error or offline notice. */
export function NotesUnavailable({
  online,
  outbox,
  onDelete,
  detail,
  onAdd,
}: {
  online: boolean;
  outbox: OutboxEntry[];
  onDelete: (clientIds: string[]) => boolean;
  /** The add-note form, when compose is open. */
  detail: ReactNode;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Panes
      detail={detail}
      list={
        <section className="flex flex-col items-start gap-4">
          {online ? (
            <Notice tone="danger">{t('notes.error')}</Notice>
          ) : (
            <Notice tone="info">{t('offline.noData')}</Notice>
          )}
          <button type="button" onClick={onAdd} className="btn btn-primary">
            <Icon name="plus" size={18} />
            {t('notes.add')}
          </button>
          {!online && outbox.length > 0 && <PendingOutbox entries={outbox} onDelete={onDelete} />}
        </section>
      }
    />
  );
}
