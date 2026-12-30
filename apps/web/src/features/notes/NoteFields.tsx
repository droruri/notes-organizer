import type { HideableField, NoteForm, Taxonomy, Workspace } from '@notes/shared';
import type { Dispatch } from 'react';
import { useTranslation } from 'react-i18next';
import type { DraftAction, DraftState } from './noteDraft';
import { NoteMetaFields } from './NoteMetaFields';
import { RemindField } from './RemindField';
import { StatusSelect } from './StatusSelect';
import { TaxonomyPicker } from './TaxonomyPicker';
import { WorkspaceSelect } from './WorkspaceSelect';

/** Everything the editor sets about a note besides its text: in a draft, what Claude suggested. */
export function NoteFields({
  draft,
  isDraft,
  taxonomy,
  workspaces,
  noteForm,
  hidden,
  dispatch,
}: {
  draft: DraftState;
  isDraft: boolean;
  taxonomy: Taxonomy;
  workspaces: readonly Workspace[];
  noteForm: NoteForm;
  hidden: ReadonlySet<HideableField>;
  dispatch: Dispatch<DraftAction>;
}) {
  const { t } = useTranslation();
  const { workspaceId, remind, picked, status, tracksStatus } = draft;
  return (
    <>
      {workspaces.length > 1 && (
        <WorkspaceSelect
          value={workspaceId}
          workspaces={workspaces}
          onChange={(value) => dispatch({ type: 'workspace', value })}
        />
      )}
      {!isDraft && (
        <RemindField value={remind} onChange={(value) => dispatch({ type: 'remind', value })} />
      )}
      {!hidden.has('categories') && (
        <TaxonomyPicker
          taxonomy={taxonomy}
          value={picked}
          onChange={(next) => dispatch({ type: 'pick', next, taxonomy })}
        />
      )}
      <NoteMetaFields draft={draft} noteForm={noteForm} hidden={hidden} dispatch={dispatch} />
      <label className="flex items-center gap-3">
        <span>{t('notes.tracksStatus')}</span>
        <input
          type="checkbox"
          role="switch"
          checked={tracksStatus}
          onChange={(e) => dispatch({ type: 'tracksStatus', value: e.target.checked })}
          className="ms-auto h-5 w-9 accent-[var(--accent-ink)]"
        />
      </label>
      {!isDraft && tracksStatus && (
        <StatusSelect
          status={status}
          hiddenValues={noteForm.status.hiddenValues}
          onChange={(next) => {
            if (next) dispatch({ type: 'status', value: next });
          }}
        />
      )}
    </>
  );
}
