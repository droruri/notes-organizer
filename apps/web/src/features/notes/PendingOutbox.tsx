import { OutboxList } from '../offline/OutboxList';
import type { OutboxEntry } from '../offline/outbox';
import { useTranslation } from 'react-i18next';
import { Section } from '../../ui/Section';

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
    <div className="min-w-0 self-stretch">
      <Section sub title={t('offline.pending', { count: entries.length })}>
        <OutboxList entries={entries} onDelete={onDelete} />
      </Section>
    </div>
  );
}
