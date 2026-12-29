import { HideableStatus, QuickAction, type HideableField } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { useSaveSettings, useSettings } from '../../api';
import { Notice } from '../../ui/Notice';
import { Sheet } from '../../ui/Sheet';
import { RemindersSettings } from '../reminders/RemindersSettings';
import { ChoiceFieldOptions } from './ChoiceFieldOptions';
import { useNoteFormDraft } from './noteFormDraft';
import { SettingsSwitchRow } from './SettingsSwitchRow';

/** Rows in the order the form shows them; body is required, so it has no switch. */
const ROWS: ReadonlyArray<HideableField | 'body'> = [
  'title',
  'body',
  'categories',
  'dueDate',
  'importance',
  'urgency',
];

const SECTION_TITLE = 'bg-bg px-4 pt-3 pb-2 text-sm font-bold text-muted';

/** App settings bottom sheet: the optional fields of the note form, and the mobile quick actions. */
export function NoteFormSettings({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const draft = useNoteFormDraft(settings.data);
  const save = useSaveSettings();
  const show = (name: string) => t('notes.formSettings.show', { field: name });

  return (
    <Sheet title={t('notes.formSettings.title')} onClose={onClose} dirty={draft.dirty}>
      {(close) => (
        <>
          <ul className="group-list m-4">
            {ROWS.map((row) => {
              const name = t(`notes.formSettings.fields.${row}`);
              if (row === 'body') {
                return (
                  <li key={row} className="flex items-center gap-3 px-4 py-3 text-muted">
                    <span>{name}</span>
                    <span className="ms-auto text-sm">{t('notes.formSettings.always')}</span>
                  </li>
                );
              }
              const shown = !draft.hidden.includes(row);
              return (
                <li
                  key={row}
                  className={`flex flex-wrap items-center gap-x-3 px-4 py-3 ${shown ? '' : 'text-muted'}`}
                >
                  <label className="flex w-full items-center gap-3">
                    <span>{name}</span>
                    {!shown && (
                      <span className="ms-auto text-sm">{t('notes.formSettings.hidden')}</span>
                    )}
                    <input
                      type="checkbox"
                      role="switch"
                      checked={shown}
                      aria-label={show(name)}
                      onChange={(e) => draft.setShown(row, e.target.checked)}
                      className={`h-5 w-9 accent-[var(--accent-ink)] ${shown ? 'ms-auto' : ''}`}
                    />
                  </label>
                  {shown && (row === 'importance' || row === 'urgency') && (
                    <ChoiceFieldOptions
                      field={row}
                      display={draft.displayOf(row)}
                      hiddenValues={draft.hiddenOf(row)}
                      onDisplay={(next) => draft.setDisplay(row, next)}
                      onOffered={(value, offered) => draft.setOffered(row, value, offered)}
                    />
                  )}
                </li>
              );
            })}
            <li className={SECTION_TITLE}>{t('notes.formSettings.statusesTitle')}</li>
            {HideableStatus.options.map((s) => {
              const name = t(`notes.status.${s}`);
              return (
                <SettingsSwitchRow
                  key={s}
                  name={name}
                  ariaLabel={show(name)}
                  on={!draft.statusHidden.includes(s)}
                  onChange={(on) => draft.setStatusOn(s, on)}
                />
              );
            })}
            <li className={SECTION_TITLE}>{t('notes.formSettings.quickActionsTitle')}</li>
            {QuickAction.options.map((a) => {
              const name = t(`notes.formSettings.quickAction.${a}`);
              return (
                <SettingsSwitchRow
                  key={a}
                  name={name}
                  ariaLabel={show(name)}
                  on={draft.quick.includes(a)}
                  onChange={(on) => draft.setQuickOn(a, on)}
                />
              );
            })}
          </ul>
          <RemindersSettings />
          {save.isError && (
            <Notice tone="danger" className="mx-5">
              {t('notes.formSettings.error')}
            </Notice>
          )}
          <div className="flex gap-2 border-t border-line px-5 py-3">
            <button
              type="button"
              onClick={() => save.mutate(draft.payload(), { onSuccess: () => close(true) })}
              disabled={!settings.data || save.isPending}
              className="btn btn-primary"
            >
              {save.isPending ? t('notes.formSettings.saving') : t('notes.formSettings.save')}
            </button>
            <button type="button" onClick={() => close()} className="btn btn-ghost">
              {t('notes.formSettings.cancel')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
