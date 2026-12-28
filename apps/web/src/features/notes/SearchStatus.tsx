import { useTranslation } from 'react-i18next';
import { Notice } from '../../ui/Notice';
import type { useNoteListState } from './useNoteListState';

/** Screen-reader result count for a smart search, and the notice when smart search failed. */
export function SearchStatus({
  list,
  todayMode,
}: {
  list: ReturnType<typeof useNoteListState>;
  todayMode: boolean;
}) {
  const { t } = useTranslation();
  const { visible } = list;
  return (
    <>
      <p role="status" className="sr-only">
        {todayMode
          ? ''
          : list.isUnderstood
            ? visible.length === 0
              ? t('filters.foundNone')
              : t('filters.found', { count: visible.length })
            : ''}
      </p>
      {list.smartNotice !== null && (
        <Notice tone="info">
          {list.smartNotice === 'offline' ? t('filters.smartOffline') : t('filters.smartFailed')}
        </Notice>
      )}
    </>
  );
}
