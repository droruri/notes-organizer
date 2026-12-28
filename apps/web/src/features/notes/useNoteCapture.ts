import type { NoteCreated, Workspace } from '@notes/shared';
import { useEffect, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useCreateNote, useCreateVoiceNote } from '../../api';
import { ApiNetworkError } from '../../lib/api';
import { apiLocale, localToday } from '../../lib/i18n';
import {
  addToOutbox,
  readOutbox,
  readOutboxAudio,
  purgeOutbox,
  removeFromOutbox,
  setOutboxDeleted,
  type OutboxEntry,
} from '../offline/outbox';
import { clearShare } from '../share/shareTarget';
import type { NotesToastsHandle } from './NotesToasts';

/**
 * Capturing a note: the compose text and title, sending text or voice, queueing on the device
 * when offline (or on a network error), and resending queued notes.
 */
export function useNoteCapture({
  workspace,
  onDraft,
  toasts,
  goBack,
}: {
  workspace: Workspace | undefined;
  /** The draft is ready; `fromCompose` is false for a resent queued note. */
  onDraft: (draft: NoteCreated, fromCompose?: boolean) => Promise<void>;
  toasts: RefObject<NotesToastsHandle | null>;
  /** Leaves the compose page once a note is queued. */
  goBack: () => void;
}) {
  const { i18n } = useTranslation();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [outbox, setOutbox] = useState(readOutbox);
  const create = useCreateNote();
  const createVoice = useCreateVoiceNote();
  // Separate instances for the outbox resend, so its failures never show on the compose form.
  const resend = useCreateNote();
  const resendVoice = useCreateVoiceNote();

  // Notes deleted a minute or more ago are removed for good, with their recordings.
  useEffect(() => void purgeOutbox(), []);

  const meta = (clientId: string = crypto.randomUUID(), workspaceId = workspace?.id) => ({
    clientId,
    ...(workspaceId ? { workspaceId } : {}),
    today: localToday(),
    locale: apiLocale(i18n.language),
  });

  const clear = () => {
    setText('');
    setTitle('');
  };

  /** Queue a note on the device instead of sending it. */
  const saveOffline = async (
    body: string,
    audio?: Blob,
    clientId: string = crypto.randomUUID(),
    noteTitle: string = '',
  ) => {
    const ok = await addToOutbox(
      {
        clientId,
        body,
        ...(noteTitle.trim() ? { title: noteTitle } : {}),
        ...(workspace ? { workspaceId: workspace.id } : {}),
      },
      audio,
    );
    setOutbox(readOutbox());
    toasts.current?.showOffline(ok ? 'saved' : 'failed');
    if (ok) {
      void clearShare();
      clear();
      goBack();
    }
  };
  /** A network-level failure (no HTTP answer) means we are offline after all. Keeps the clientId so a retry is safe. */
  const queueOnNetworkError = async (
    err: unknown,
    body: string,
    clientId: string,
    audio?: Blob,
    noteTitle?: string,
  ) => {
    if (err instanceof ApiNetworkError) {
      await saveOffline(body, audio, clientId, noteTitle);
    }
  };
  const sendNote = (body: string, noteTitle: string, clientId: string) =>
    create.mutate(
      { body, ...(noteTitle.trim() ? { title: noteTitle } : {}), ...meta(clientId) },
      {
        onSuccess: (draft) => onDraft(draft),
        onError: (err) => queueOnNetworkError(err, body, clientId, undefined, noteTitle),
      },
    );
  const sendVoice = (audio: Blob, noteTitle: string, clientId: string) =>
    createVoice.mutate(
      { audio, meta: { ...(noteTitle.trim() ? { title: noteTitle } : {}), ...meta(clientId) } },
      {
        onSuccess: (draft) => onDraft(draft),
        onError: (err) => queueOnNetworkError(err, '', clientId, audio, noteTitle),
      },
    );

  /** Send one queued note with its own `clientId`; it leaves the outbox only after success. */
  const sendQueued = async (entry: OutboxEntry, body: string) => {
    const queued = meta(entry.clientId, entry.workspaceId ?? workspace?.id);
    let draft: NoteCreated;
    if (entry.hasAudio) {
      const audio = await readOutboxAudio(entry.clientId);
      if (!audio) {
        // The recording is gone, so this note can never be sent; drop it instead of leaving it stuck.
        console.warn('outbox: recording missing; dropping note');
        await removeFromOutbox(entry.clientId);
        setOutbox(readOutbox());
        return;
      }
      draft = await resendVoice.mutateAsync({
        audio,
        meta: { ...(entry.title ? { title: entry.title } : {}), ...queued },
      });
    } else {
      draft = await resend.mutateAsync({
        body,
        ...(entry.title ? { title: entry.title } : {}),
        ...queued,
      });
    }
    await removeFromOutbox(entry.clientId);
    setOutbox(readOutbox());
    await onDraft(draft, false);
  };

  /** Delete queued notes from the device with an undo toast. False (and a notice) when storage refuses. */
  const deleteQueued = (ids: string[]) => {
    const ok = setOutboxDeleted(ids, true);
    if (!ok) {
      toasts.current?.showOffline('deleteFailed');
      return false;
    }
    setOutbox(readOutbox());
    toasts.current?.showQueuedDeleted(ids);
    void purgeOutbox();
    return true;
  };
  const restoreQueued = (ids: string[]) => {
    if (!setOutboxDeleted(ids, false)) toasts.current?.showOffline('deleteFailed');
    setOutbox(readOutbox());
  };

  return {
    text,
    setText,
    title,
    setTitle,
    outbox,
    /** Send the compose text, or queue it when the device is offline. The server is always tried first. */
    submitText: () => {
      if (navigator.onLine) sendNote(text, title, crypto.randomUUID());
      else void saveOffline(text, undefined, undefined, title);
    },
    /** Send a recording, or queue it when the device is offline. */
    submitVoice: (audio: Blob) =>
      navigator.onLine
        ? sendVoice(audio, title, crypto.randomUUID())
        : void saveOffline('', audio, undefined, title),
    sendQueued,
    deleteQueued,
    restoreQueued,
    clear,
    textPending: create.isPending,
    textFailed: create.isError,
    voicePending: createVoice.isPending,
    voiceFailed: createVoice.isError,
  };
}
