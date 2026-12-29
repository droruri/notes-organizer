import { EMPTY_SUGGESTION, type Note, type Taxonomy } from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NoteEditor } from '../notes/NoteEditor';
import { Sheet } from '../../ui/Sheet';
import { AudioPreview } from './AudioPreview';
import { OutboxList } from './OutboxList';
import type { OutboxEntry } from './outbox';

const draftOf = (e: OutboxEntry): Note => ({
  id: e.clientId,
  clientId: e.clientId,
  title: e.title ?? null,
  body: e.body,
  status: 'draft',
  workspaceId: e.workspaceId ?? '00000000-0000-4000-8000-000000000000',
  importance: null,
  urgency: null,
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: [],
  categoryIds: [],
  tagIds: [],
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: e.createdAt,
  updatedAt: e.createdAt,
});

/** Notes captured offline: pick one, review it in the editor, confirm to send. */
export function OutboxDialog({
  entries,
  taxonomy,
  onSend,
  onDelete,
  onClose,
}: {
  entries: OutboxEntry[];
  taxonomy: Taxonomy;
  /** Sends one note; rejects when it failed (the item stays queued). */
  onSend: (entry: OutboxEntry, body: string) => Promise<void>;
  /** Deletes notes from the device (with undo); true when it worked. */
  onDelete: (clientIds: string[]) => boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // After a delete, room at the bottom keeps the undo toast from covering the buttons. It stays
  // until the dialog closes, so nothing jumps when the toast goes away.
  const [deleted, setDeleted] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = entries.find((e) => e.clientId === openId);

  const send = async (entry: OutboxEntry, body: string) => {
    setBusy(true);
    setFailed(false);
    try {
      await onSend(entry, body);
      setOpenId(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('offline.dialogTitle')}
      onClose={onClose}
      // The open editor may hold unsaved edits; closing the sheet would drop them.
      dirty={open !== undefined}
      wide
    >
      {(close) => (
        <div
          className={`flex w-full flex-col gap-5 p-5 text-start ${deleted ? 'pb-32 lg:pb-16' : ''}`}
        >
          {open ? (
            <>
              {open.hasAudio && <AudioPreview clientId={open.clientId} />}
              <NoteEditor
                key={open.clientId}
                note={draftOf(open)}
                suggestion={EMPTY_SUGGESTION}
                taxonomy={taxonomy}
                busy={busy}
                failed={failed}
                onSubmit={(edit) => void send(open, edit.body ?? open.body)}
                onCancel={() => setOpenId(null)}
              />
            </>
          ) : (
            <>
              <p className="text-muted">{t('offline.dialogHint', { count: entries.length })}</p>
              <OutboxList
                entries={entries}
                disabled={busy}
                onOpen={(e) => setOpenId(e.clientId)}
                onDelete={(ids) => {
                  const ok = onDelete(ids);
                  if (ok) setDeleted(true);
                  // The last notes are gone: the parent unmounts the sheet, so pop its history entry now.
                  if (ok && ids.length >= entries.length) close(true);
                  return ok;
                }}
              />
              <button type="button" onClick={onClose} className="btn self-start">
                {t('offline.later')}
              </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
