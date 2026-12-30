import {
  EMPTY_FILTER,
  Importance,
  NoteStatus,
  Urgency,
  type NoteFilter,
  type SavedFilter,
  type Taxonomy,
} from '@notes/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DateRangeField } from '../../ui/DateRangeField';
import { FieldGroup } from '../../ui/FieldGroup';
import { Sheet } from '../../ui/Sheet';
import { SidePanel } from '../../ui/SidePanel';
import { useIsWide } from '../../ui/useIsWide';
import { useOnline } from '../offline/useOnline';
import { Chip } from './Chip';
import { activeCount, matchesDefault, toggle } from './filterState';
import { TaxonomyFilterGroups } from './TaxonomyFilterGroups';

/**
 * The filters: sort, taxonomy, status, importance, urgency, dates, clear / save default.
 * A side panel on desktop, a bottom sheet below `lg`.
 */
export function FilterSheet({
  filter,
  onChange,
  taxonomy,
  taxonomyReady,
  sort,
  allWorkspaces,
  onSaveDefault,
  savedDefault,
  onClose,
}: {
  filter: NoteFilter;
  onChange: (next: NoteFilter) => void;
  taxonomy: Taxonomy;
  taxonomyReady: boolean;
  sort?: ReactNode;
  allWorkspaces: boolean;
  onSaveDefault?: (() => void) | undefined;
  savedDefault: SavedFilter | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const Panel = useIsWide() ? SidePanel : Sheet;
  const isDefault = savedDefault !== null && matchesDefault(filter, savedDefault);
  const set = (patch: Partial<NoteFilter>) => onChange({ ...filter, ...patch });
  return (
    <Panel title={t('filters.sheetTitle')} onClose={onClose}>
      <div className="flex flex-col gap-4 p-4">
        {sort}
        {taxonomyReady && <TaxonomyFilterGroups filter={filter} taxonomy={taxonomy} set={set} />}
        <FieldGroup legend={t('filters.status')}>
          {NoteStatus.options.map((s) => (
            <Chip
              key={s}
              label={t(`notes.status.${s}`)}
              selected={filter.statuses.includes(s)}
              onClick={() => set({ statuses: toggle(filter.statuses, s) })}
            />
          ))}
        </FieldGroup>
        <FieldGroup legend={t('notes.importance')}>
          {Importance.options.map((i) => (
            <Chip
              key={i}
              label={t(`notes.importanceValues.${i}`)}
              selected={filter.importances.includes(i)}
              onClick={() => set({ importances: toggle(filter.importances, i) })}
            />
          ))}
        </FieldGroup>
        <FieldGroup legend={t('notes.urgency')}>
          {Urgency.options.map((u) => (
            <Chip
              key={u}
              label={t(`notes.urgencyValues.${u}`)}
              selected={filter.urgencies.includes(u)}
              onClick={() => set({ urgencies: toggle(filter.urgencies, u) })}
            />
          ))}
        </FieldGroup>
        <FieldGroup legend={t('links.filter')}>
          <Chip
            label={t('links.filter')}
            selected={filter.unreadLinksOnly}
            onClick={() => set({ unreadLinksOnly: !filter.unreadLinksOnly })}
          />
        </FieldGroup>
        <FieldGroup legend={t('snooze.filter')}>
          <Chip
            label={t('snooze.filter')}
            selected={filter.snoozedOnly}
            onClick={() => set({ snoozedOnly: !filter.snoozedOnly })}
          />
        </FieldGroup>
        <DateRangeField
          label={t('notes.created')}
          from={filter.createdFrom}
          to={filter.createdTo}
          onFromChange={(v) => set({ createdFrom: v })}
          onToChange={(v) => set({ createdTo: v })}
        />
        <DateRangeField
          label={t('notes.dueDate')}
          from={filter.dueFrom}
          to={filter.dueTo}
          onFromChange={(v) => set({ dueFrom: v })}
          onToChange={(v) => set({ dueTo: v })}
        />
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTER)}
          disabled={activeCount(filter) === 0 && filter.text === ''}
          className="btn btn-ghost btn-sm self-start text-muted"
        >
          {t('filters.clear')}
        </button>
        {onSaveDefault && !allWorkspaces && (
          <button
            type="button"
            onClick={onSaveDefault}
            disabled={isDefault || !online}
            className="btn btn-ghost btn-sm self-start text-muted"
          >
            {isDefault ? t('filters.isDefault') : t('filters.saveDefault')}
          </button>
        )}
        <button type="button" onClick={onClose} className="btn btn-primary min-h-11">
          {t('filters.done')}
        </button>
      </div>
    </Panel>
  );
}
