import { MAX_TITLE_LENGTH } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { NavBar } from '../../ui/NavBar';
import { useKeyboardInset } from '../../ui/useKeyboardInset';
import { checkSharedFiles } from '../share/checkSharedFiles';
import { SharedFiles } from '../share/SharedFiles';
import { VoiceRecorder } from './VoiceRecorder';
import { Notice } from '../../ui/Notice';

const inputDir = (value: string) => (value.trim() ? 'auto' : 'rtl');

/** The add-note form. Mutations live in the parent; this renders the fields and reports intent. */
export function ComposeForm({
  title,
  text,
  onTitle,
  onText,
  online,
  suggesting,
  suggestFailed,
  voicePending,
  voiceFailed,
  saveFailed,
  autoRecord,
  files,
  onRemoveFile,
  onSuggest,
  onVoice,
  onCancel,
}: {
  title: string;
  text: string;
  onTitle: (value: string) => void;
  onText: (value: string) => void;
  online: boolean;
  suggesting: boolean;
  suggestFailed: boolean;
  voicePending: boolean;
  voiceFailed: boolean;
  /** Saving to the offline queue failed. */
  saveFailed: boolean;
  autoRecord: boolean;
  /** Files shared from another app; uploaded after the note is created. */
  files: readonly File[];
  onRemoveFile: (file: File) => void;
  onSuggest: () => void;
  onVoice: (audio: Blob) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const keyboardInset = useKeyboardInset();
  const needsConnection = !online && checkSharedFiles(files).some((p) => p === null);
  return (
    <form
      className="flex flex-col gap-4 max-lg:pb-24 lg:min-h-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || needsConnection) return;
        onSuggest();
      }}
    >
      <NavBar
        title={t('notes.add')}
        onBack={onCancel}
        action={
          <button
            type="submit"
            disabled={suggesting || text.trim() === '' || needsConnection}
            className="btn btn-primary min-h-11"
          >
            {suggesting ? (
              <span aria-hidden="true" className="spinner" />
            ) : (
              <Icon name="spark" size={16} />
            )}
            {suggesting ? t('notes.suggesting') : t('notes.suggest')}
          </button>
        }
      />
      {!online && <Notice tone="info">{t('offline.banner')}</Notice>}
      <div className="enter-rise card flex flex-col gap-3 p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-ink">
        <input
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          maxLength={MAX_TITLE_LENGTH}
          dir={inputDir(title)}
          aria-label={t('notes.noteTitle')}
          placeholder={t('notes.noteTitle')}
          className="w-full bg-transparent px-1 py-1 text-[1.0625rem] font-semibold pointer-coarse:min-h-11 outline-none placeholder:font-normal placeholder:text-muted focus-visible:outline-none"
        />
        <textarea
          autoFocus
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={6}
          dir={inputDir(text)}
          aria-label={t('notes.body')}
          placeholder={t('notes.placeholder')}
          className="w-full resize-none bg-transparent px-1 py-1 text-[1.0625rem] leading-relaxed outline-none placeholder:text-muted focus-visible:outline-none"
        />
      </div>
      <SharedFiles files={files} onRemove={onRemoveFile} />
      {needsConnection && <Notice tone="info">{t('offline.filesNeedConnection')}</Notice>}
      {saveFailed && <Notice tone="danger">{t('offline.saveFailed')}</Notice>}
      {suggestFailed && <Notice tone="danger">{t('notes.error')}</Notice>}
      <div className="flex flex-wrap items-center gap-2 max-lg:hidden">
        <button type="button" onClick={onCancel} className="btn btn-ghost">
          {t('notes.cancel')}
        </button>
      </div>
      <p className="text-sm text-muted">{t('notes.suggestHint')}</p>
      {/* Phones: fixed above the safe area and the keyboard. Desktop: the pane's footer. */}
      <div
        data-slot="recorder"
        className="z-20 border-t border-line bg-bg px-4 py-3 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:sticky lg:-bottom-6 lg:-mx-8 lg:-mb-6 lg:mt-auto lg:px-8"
        style={{ bottom: keyboardInset ? keyboardInset : undefined }}
      >
        <VoiceRecorder
          onSend={onVoice}
          pending={voicePending}
          failed={voiceFailed}
          autoStart={autoRecord}
        />
      </div>
    </form>
  );
}
