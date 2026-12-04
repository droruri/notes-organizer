import type { Workspace } from '@notes/shared';
import { useTranslation } from 'react-i18next';

/** The workspace picker for a note. */
export function WorkspaceSelect({
  value,
  workspaces,
  onChange,
}: {
  value: string;
  workspaces: readonly Workspace[];
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="label">
      {t('notes.workspace')}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field text-fg">
        {workspaces.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
    </label>
  );
}
