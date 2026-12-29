import type { Taxonomy, Workspace } from '@notes/shared';
import { lazy, Suspense, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useRefreshNotes } from '../../api';
import { Loading } from '../../ui/Loading';
import type { OutboxEntry } from '../offline/outbox';
import type { NotesToastsHandle } from './NotesToasts';

// The outbox and import dialogs open only on request, so they load in their own chunks.
const OutboxDialog = lazy(() =>
  import('../offline/OutboxDialog').then((m) => ({ default: m.OutboxDialog })),
);
const ImportDialog = lazy(() =>
  import('../import/ImportDialog').then((m) => ({ default: m.ImportDialog })),
);

/** The queued-notes dialog (when back online) and the import dialog (when on the import route). */
export function NotesDialogs({
  online,
  taxonomy,
  taxonomyReady,
  outbox,
  sendQueued,
  deleteQueued,
  importing,
  workspace,
  workspaces,
  today,
  locale,
  toasts,
  onClose,
}: {
  online: boolean;
  taxonomy: Taxonomy;
  taxonomyReady: boolean;
  outbox: OutboxEntry[];
  sendQueued: (entry: OutboxEntry, body: string) => Promise<void>;
  deleteQueued: (clientIds: string[]) => boolean;
  importing: boolean;
  workspace: Workspace | undefined;
  workspaces: Workspace[] | undefined;
  today: string;
  locale: 'en' | 'he';
  toasts: RefObject<NotesToastsHandle | null>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const refreshNotes = useRefreshNotes();
  const [outboxDismissed, setOutboxDismissed] = useState(false);
  return (
    <>
      {online && taxonomyReady && !outboxDismissed && outbox.length > 0 && (
        <Suspense fallback={null}>
          <OutboxDialog
            entries={outbox}
            taxonomy={taxonomy}
            onSend={sendQueued}
            onDelete={deleteQueued}
            onClose={() => setOutboxDismissed(true)}
          />
        </Suspense>
      )}
      {importing && taxonomyReady && (
        <Suspense fallback={<Loading label={t('import.loading')} />}>
          <ImportDialog
            taxonomy={taxonomy}
            workspaces={workspaces ?? []}
            currentWorkspaceId={workspace?.id}
            today={today}
            locale={locale}
            onClose={onClose}
            onImported={(result) => {
              onClose();
              toasts.current?.showImported(result);
              void refreshNotes();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
