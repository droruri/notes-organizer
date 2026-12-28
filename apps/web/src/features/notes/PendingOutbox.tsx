import { OutboxList } from '../offline/OutboxList';
import type { OutboxEntry } from '../offline/outbox';
import { useTranslation } from 'react-i18next';

/** The offline "waiting" list: notes saved on this device that are not sent yet. */
export function PendingOutbox({
  entries,
  onDelete,
}: {
  entries: readonly OutboxEntry[];
  onDelete: (clientIds: string[]) => boolean;
}) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="pending-title" className="flex min-w-0 flex-col gap-2 self-stretch">
      <h3 id="pending-title" className="text-sm font-semibold text-muted">
        {t('offline.pending', { count: entries.length })}
      </h3>
      <OutboxList entries={entries} onDelete={onDelete} />
    </section>
  );
}
