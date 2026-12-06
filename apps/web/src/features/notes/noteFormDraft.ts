import {
  DEFAULT_NOTE_FORM,
  DEFAULT_QUICK_ACTIONS,
  HideableStatus,
  Importance,
  QuickAction,
  Urgency,
  type ChoiceDisplay,
  type HideableField,
  type NoteForm,
  type Settings,
} from '@notes/shared';
import { useState } from 'react';

export type ChoiceField = 'importance' | 'urgency';

/** Local edits of the settings sheet on top of the stored settings; nothing is sent until `payload()` is saved. */
export function useNoteFormDraft(settings: Settings | undefined) {
  const stored = settings?.noteForm ?? DEFAULT_NOTE_FORM;
  // Null until the user changes a switch; until the stored choice loads, nothing is hidden.
  const [edited, setEdited] = useState<ReadonlyArray<HideableField> | null>(null);
  const [displays, setDisplays] = useState<Partial<Record<ChoiceField, ChoiceDisplay>>>({});
  const [hiddenValues, setHiddenValues] = useState<Partial<Record<ChoiceField, readonly string[]>>>(
    {},
  );
  const [quickEdited, setQuickEdited] = useState<ReadonlyArray<QuickAction> | null>(null);
  const [statusEdited, setStatusEdited] = useState<ReadonlyArray<HideableStatus> | null>(null);

  const hidden = edited ?? stored.hiddenFields;
  const quick = quickEdited ?? settings?.quickActions ?? DEFAULT_QUICK_ACTIONS;
  const statusHidden = statusEdited ?? stored.status.hiddenValues;
  const displayOf = (f: ChoiceField) => displays[f] ?? stored[f].display;
  const hiddenOf = (f: ChoiceField): readonly string[] => hiddenValues[f] ?? stored[f].hiddenValues;

  return {
    hidden,
    quick,
    statusHidden,
    displayOf,
    hiddenOf,
    dirty:
      edited !== null ||
      quickEdited !== null ||
      statusEdited !== null ||
      Object.keys(displays).length > 0 ||
      Object.keys(hiddenValues).length > 0,
    setShown: (f: HideableField, shown: boolean) =>
      setEdited(shown ? hidden.filter((x) => x !== f) : [...hidden, f]),
    setDisplay: (f: ChoiceField, next: ChoiceDisplay) => setDisplays({ ...displays, [f]: next }),
    setOffered: (f: ChoiceField, value: string, offered: boolean) =>
      setHiddenValues({
        ...hiddenValues,
        [f]: offered ? hiddenOf(f).filter((x) => x !== value) : [...hiddenOf(f), value],
      }),
    setStatusOn: (s: HideableStatus, on: boolean) =>
      setStatusEdited(on ? statusHidden.filter((x) => x !== s) : [...statusHidden, s]),
    setQuickOn: (a: QuickAction, on: boolean) =>
      setQuickEdited(on ? [...quick, a] : quick.filter((x) => x !== a)),
    /** The body of the save call, with every list in its canonical order. */
    payload: () => ({
      noteForm: {
        hiddenFields: [...hidden],
        importance: {
          display: displayOf('importance'),
          hiddenValues: Importance.options.filter((v) => hiddenOf('importance').includes(v)),
        },
        urgency: {
          display: displayOf('urgency'),
          hiddenValues: Urgency.options.filter((v) => hiddenOf('urgency').includes(v)),
        },
        status: { hiddenValues: HideableStatus.options.filter((v) => statusHidden.includes(v)) },
      } satisfies NoteForm,
      quickActions: QuickAction.options.filter((a) => quick.includes(a)),
    }),
  };
}
