import type { OutboxEntry } from '../offline/outbox';
import { useTranslation } from 'react-i18next';

/** The offline "waiting" list: notes saved on this device that are not sent yet. */
export function PendingOutbox({ entries }: { entries: readonly OutboxEntry[] }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="pending-title" className="flex flex-col gap-2">
      <h3 id="pending-title" className="text-sm font-semibold text-muted">
        {t('offline.pending', { count: entries.length })}
      </h3>
      <ul className="flex flex-col gap-2">
        {entries.map((e) => (
          <li key={e.clientId} dir="auto" className="card p-3 text-sm">
            {e.body || t('offline.voiceNote')}
          </li>
        ))}
      </ul>
    </section>
  );
}
