import type { Note, Taxonomy, Workspace } from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { boardGroups, COLUMNS } from './boardGroups';
import { ExportSheet } from './ExportSheet';

/** "Export" for the notes the list or board is showing, in the shown order. */
export function ExportButton({
  view,
  notes,
  taxonomy,
  workspaces,
}: {
  view: 'list' | 'today' | 'board';
  notes: Note[];
  taxonomy: Taxonomy;
  workspaces: Workspace[] | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const groups = view === 'board' ? boardGroups(notes) : undefined;
  const shown = groups ? COLUMNS.flatMap((c) => groups[c]) : notes;
  return (
    <>
      <button
        type="button"
        disabled={shown.length === 0}
        onClick={() => setOpen(true)}
        className="btn ms-auto min-h-11"
      >
        <Icon name="download" />
        {t('export.button')}
      </button>
      {open && (
        <ExportSheet
          notes={shown}
          taxonomy={taxonomy}
          workspaces={workspaces ?? []}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
