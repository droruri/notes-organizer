import { HideableStatus, QuickAction, type HideableField } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { useSaveSettings, useSettings } from '../../api';
import { Notice } from '../../ui/Notice';
import { Section } from '../../ui/Section';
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

/** App settings: a grouped bottom sheet on the phone, a two-column dialog on desktop. */
export function NoteFormSettings({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const settings = useSettings();
  const draft = useNoteFormDraft(settings.data);
  const save = useSaveSettings();
  const show = (name: string) => t('notes.formSettings.show', { field: name });

  return (
    <Sheet title={t('notes.formSettings.title')} onClose={onClose} dirty={draft.dirty} wide>
      {(close) => (
        <>
          <div className="grid gap-4 p-4 lg:grid-cols-2 lg:items-start">
            <Section sub title={t('notes.formSettings.fieldsTitle')}>
              <ul className="group-list">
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
              </ul>
            </Section>
            <div className="flex flex-col gap-4">
              <Section sub title={t('notes.formSettings.statusesTitle')}>
                <ul className="group-list">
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
                </ul>
              </Section>
              <Section sub title={t('notes.formSettings.quickActionsTitle')}>
                <ul className="group-list">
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
              </Section>
              <RemindersSettings />
            </div>
          </div>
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
