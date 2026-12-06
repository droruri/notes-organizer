import { ChoiceDisplay, Importance, Urgency } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Segmented } from '../../ui/Segmented';
import { Chip } from './Chip';
import type { ChoiceField } from './noteFormDraft';

/** Under a shown importance / urgency row: how the form shows it, and which values it offers. */
export function ChoiceFieldOptions({
  field,
  display,
  hiddenValues,
  onDisplay,
  onOffered,
}: {
  field: ChoiceField;
  display: ChoiceDisplay;
  hiddenValues: readonly string[];
  onDisplay: (next: ChoiceDisplay) => void;
  onOffered: (value: string, offered: boolean) => void;
}) {
  const { t } = useTranslation();
  const all: readonly string[] = field === 'importance' ? Importance.options : Urgency.options;
  const offeredCount = all.filter((x) => !hiddenValues.includes(x)).length;
  return (
    <>
      <div className="mt-2 flex w-full items-center gap-3 text-sm text-muted">
        <span>{t('notes.formSettings.displayAs')}</span>
        <Segmented
          label={t('notes.formSettings.displayAs')}
          options={ChoiceDisplay.options}
          value={display}
          labelOf={(o) => (o ? t(`notes.formSettings.display.${o}`) : '')}
          onChange={(next) => {
            if (next) onDisplay(next);
          }}
        />
      </div>
      <div className="mt-2 flex w-full flex-wrap items-center gap-2 text-sm text-muted">
        <span>{t('notes.formSettings.values')}</span>
        {all.map((v) => {
          const offered = !hiddenValues.includes(v);
          return (
            <Chip
              key={v}
              label={t(`notes.${field}Values.${v}`)}
              selected={offered}
              disabled={offered && offeredCount === 1}
              onClick={() => onOffered(v, !offered)}
            />
          );
        })}
        <p className="w-full">{t('notes.formSettings.lastValue')}</p>
      </div>
    </>
  );
}
