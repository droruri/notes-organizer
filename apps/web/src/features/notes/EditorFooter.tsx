import { isSnoozed, type Note, type Suggestion } from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnalyzeNote } from '../../api';
import { apiLocale, localToday } from '../../lib/i18n';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { useSlow } from '../../ui/useSlow';
import { formatDate } from './formatDate';
import { SnoozeSheet } from './SnoozeSheet';

/** The error notice plus the Snooze / Re-analyze / Delete row (sticky on phones, static on desktop). */
export function EditorFooter({
  note,
  today,
  snoozedUntil,
  failed,
  canReanalyze,
  onDelete,
  onSnooze,
  onSuggestion,
}: {
  note: Note;
  today: string | undefined;
  snoozedUntil: string | null;
  failed: boolean;
  canReanalyze: boolean | undefined;
  onDelete: (() => void) | undefined;
  onSnooze: (day: string | null) => void;
  /** Receives a fresh suggestion from Re-analyze; nothing is saved until Submit. */
  onSuggestion: (next: Suggestion) => void;
}) {
  const { t, i18n } = useTranslation();
  const [snoozing, setSnoozing] = useState(false);
  const analyze = useAnalyzeNote();
  const analyzing = analyze.isPending;
  const slowReanalyze = useSlow(analyzing);

  const reanalyze = () =>
    analyze.mutate(
      { id: note.id, input: { today: localToday(), locale: apiLocale(i18n.language) } },
      { onSuccess: onSuggestion },
    );

  return (
    <>
      {(failed || analyze.isError) && <Notice tone="danger">{t('notes.error')}</Notice>}
      {/* Phones: sticky above the safe area. Desktop: a static footer in the pane. */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line py-3 max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:bg-bg/90 max-lg:px-4 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:backdrop-blur-md">
        {today !== undefined && note.status !== 'draft' && (
          <button type="button" onClick={() => setSnoozing(true)} className="btn">
            <Icon name="clock" size={16} />
            {snoozedUntil !== null && isSnoozed({ snoozedUntil }, today)
              ? t('snooze.until', { date: formatDate(snoozedUntil, i18n.language) })
              : t('snooze.button')}
          </button>
        )}
        {canReanalyze && (
          <button type="button" onClick={reanalyze} disabled={analyzing} className="btn">
            {analyzing ? (
              <span aria-hidden="true" className="spinner" />
            ) : (
              <Icon name="spark" size={16} className="text-accent-ink" />
            )}
            {analyzing
              ? t(slowReanalyze ? 'notes.reanalyzingSlow' : 'notes.reanalyzing')
              : t('notes.reanalyze')}
          </button>
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} className="btn btn-ghost btn-danger ms-auto">
            <Icon name="trash" size={16} />
            {t('notes.delete')}
          </button>
        )}
      </div>
      {snoozing && today !== undefined && (
        <SnoozeSheet
          today={today}
          snoozedUntil={snoozedUntil}
          onClose={() => setSnoozing(false)}
          onPick={(day) => {
            onSnooze(day);
            setSnoozing(false);
          }}
        />
      )}
    </>
  );
}
