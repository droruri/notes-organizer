import { Importance, Urgency, type HideableField, type NoteForm } from '@notes/shared';
import type { Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceField } from './ChoiceField';
import type { DraftAction, DraftState } from './noteDraft';

/** The due date / importance / urgency grid; hidden fields (per the note form settings) are left out. */
export function NoteMetaFields({
  draft,
  noteForm,
  hidden,
  dispatch,
}: {
  draft: DraftState;
  noteForm: NoteForm;
  hidden: ReadonlySet<HideableField>;
  dispatch: Dispatch<DraftAction>;
}) {
  const { t } = useTranslation();
  const { dueDate, importance, importanceHint, urgency } = draft;
  const shown = (['dueDate', 'importance', 'urgency'] satisfies HideableField[]).filter(
    (f) => !hidden.has(f),
  );
  if (shown.length === 0) return null;
  return (
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]">
      {!hidden.has('dueDate') && (
        <label className="label">
          {t('notes.dueDate')}
          <input
            type="date"
            value={dueDate}
            onChange={(e) => dispatch({ type: 'dueDate', value: e.target.value })}
            className="field text-fg"
          />
        </label>
      )}
      {!hidden.has('importance') && (
        <ChoiceField
          label={t('notes.importance')}
          options={Importance.options}
          parse={(v) => {
            const r = Importance.safeParse(v);
            return r.success ? r.data : null;
          }}
          labelOf={(o) => (o ? t(`notes.importanceValues.${o}`) : t('notes.none'))}
          display={noteForm.importance.display}
          hiddenValues={noteForm.importance.hiddenValues}
          value={importance}
          onChange={(value) => dispatch({ type: 'importance', value })}
        >
          {importanceHint && (
            <span className="text-sm font-normal text-muted">
              {t('notes.importanceFromCategory', { name: importanceHint })}
            </span>
          )}
        </ChoiceField>
      )}
      {!hidden.has('urgency') && (
        <ChoiceField
          label={t('notes.urgency')}
          options={Urgency.options}
          parse={(v) => {
            const r = Urgency.safeParse(v);
            return r.success ? r.data : null;
          }}
          labelOf={(o) => (o ? t(`notes.urgencyValues.${o}`) : t('notes.none'))}
          display={noteForm.urgency.display}
          hiddenValues={noteForm.urgency.hiddenValues}
          value={urgency}
          onChange={(value) => dispatch({ type: 'urgency', value })}
        />
      )}
    </div>
  );
}
