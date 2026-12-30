import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { useVoiceRecorder } from './useVoiceRecorder';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Record and discard a voice note; stopping sends the recording to `onSend`. */
export function VoiceRecorder({
  onSend,
  pending,
  failed,
  autoStart = false,
}: {
  onSend: (audio: Blob) => void;
  pending: boolean;
  failed: boolean;
  /** Start recording once on mount; if the browser refuses, the idle button stays. */
  autoStart?: boolean;
}) {
  const { t } = useTranslation();
  const { phase, seconds, problem, audio, start, stop, discard } = useVoiceRecorder({
    onSend,
    autoStart,
  });

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {phase === 'idle' && (
        <div className="flex w-full flex-col items-center gap-2 lg:flex-row lg:justify-center lg:gap-3">
          <button
            type="button"
            onClick={start}
            aria-label={t('voice.record')}
            className="flex size-16 items-center justify-center lg:size-12 rounded-full bg-accent-soft text-accent-ink transition-[scale,background-color] duration-150 ease-out motion-safe:active:scale-[0.96]"
          >
            <Icon name="mic" size={28} />
          </button>
          <span className="text-sm text-muted">{t('voice.record')}</span>
        </div>
      )}
      {phase !== 'idle' && (
        <span className="flex items-center gap-2 px-1 font-medium">
          <span
            aria-hidden="true"
            className={`size-2.5 rounded-full ${
              phase === 'recording' ? 'bg-danger motion-safe:animate-pulse' : 'bg-muted'
            }`}
          />
          <span
            role="timer"
            aria-label={t('voice.elapsed')}
            className="text-[1.0625rem] tabular-nums"
          >
            {clock(seconds)}
          </span>
        </span>
      )}
      {phase === 'recording' && (
        <button type="button" onClick={stop} className="btn">
          <Icon name="stop" size={16} />
          {t('voice.stop')}
        </button>
      )}
      {phase === 'recorded' && pending && (
        <span role="status" className="flex items-center gap-2 text-muted">
          <span aria-hidden="true" className="spinner" />
          {t('voice.sending')}
        </span>
      )}
      {phase === 'recorded' && failed && !pending && audio && (
        <button type="button" onClick={() => onSend(audio)} className="btn btn-primary">
          <Icon name="send" size={16} />
          {t('voice.send')}
        </button>
      )}
      {phase !== 'idle' && (
        <button
          type="button"
          onClick={discard}
          disabled={pending}
          className="btn btn-ghost btn-danger"
        >
          <Icon name="trash" size={16} />
          {t('voice.discard')}
        </button>
      )}
      {(problem || failed) && (
        <Notice tone="danger" className="w-full">
          {t(problem ? `voice.${problem}` : 'voice.uploadFailed')}
        </Notice>
      )}
    </div>
  );
}
