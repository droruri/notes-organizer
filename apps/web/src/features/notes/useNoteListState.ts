import {
  EMPTY_FILTER,
  filterNotes,
  sortNotes,
  type Note,
  type NoteFilter,
  type NoteSort,
  type Taxonomy,
  type Workspace,
} from '@notes/shared';
import { useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFilterFromText } from '../../api';
import { ApiNetworkError } from '../../lib/api';
import { apiLocale, localToday } from '../../lib/i18n';
import { reportNetworkFailure, useOnline } from '../offline/useOnline';
import { rankCategories } from './categoryRank';
import { todayGroups } from './todayGroups';

/**
 * The list's filter, smart search and the lists derived from them (visible notes, Today groups,
 * ranked categories, workspace names).
 */
export function useNoteListState({
  notes,
  taxonomy,
  workspaces,
  workspace,
  todayMode,
  sort,
  allWorkspaces,
  initialTagId = null,
}: {
  notes: Note[] | undefined;
  taxonomy: Taxonomy | undefined;
  workspaces: Workspace[] | undefined;
  workspace: Workspace | undefined;
  todayMode: boolean;
  sort: NoteSort;
  allWorkspaces: boolean;
  initialTagId?: string | null;
}) {
  const { i18n } = useTranslation();
  const online = useOnline();
  const [filter, setFilter] = useState<NoteFilter>(
    initialTagId === null
      ? { ...EMPTY_FILTER, ...workspace?.defaultFilter }
      : { ...EMPTY_FILTER, tagIds: [initialTagId] },
  );
  // Search text lags the input so typing stays responsive while every body is scanned.
  const deferredText = useDeferredValue(filter.text);
  // Smart search: the sentence becomes a filter. `understood` is that filter object, so any edit
  // (a new object) drops the "הבנתי:" label; the notice belongs to the text it was raised for.
  const [smartPending, setSmartPending] = useState(false);
  const [understood, setUnderstood] = useState<NoteFilter | null>(null);
  const [smartNotice, setSmartNotice] = useState<{
    kind: 'offline' | 'failed';
    text: string;
  } | null>(null);
  const smartMutation = useFilterFromText();
  const smartSearch = (text: string) => {
    if (!online) {
      setSmartNotice({ kind: 'offline', text: filter.text });
      return;
    }
    setSmartNotice(null);
    setSmartPending(true);
    smartMutation.mutate(
      { text, today: localToday(), locale: apiLocale(i18n.language) },
      {
        onSuccess: (res) => {
          setFilter(res.filter);
          setUnderstood(res.filter);
        },
        onError: (err) => {
          if (err instanceof ApiNetworkError) reportNetworkFailure();
          setSmartNotice({ kind: 'failed', text: filter.text });
        },
        onSettled: () => setSmartPending(false),
      },
    );
  };
  // Apply a workspace's saved default when the workspace changes (adjusting state during render,
  // so open child routes are not remounted).
  const [appliedFor, setAppliedFor] = useState(workspace?.id);
  if (workspace?.id !== appliedFor) {
    setAppliedFor(workspace?.id);
    setFilter({ ...EMPTY_FILTER, ...workspace?.defaultFilter });
  }

  const today = localToday();
  const acrossWorkspaces = allWorkspaces && (workspaces?.length ?? 0) > 1;
  const workspaceId = workspace?.id;
  const inWorkspace = useMemo(() => {
    const all = notes ?? [];
    return workspaceId && !acrossWorkspaces
      ? all.filter((n) => n.workspaceId === workspaceId)
      : all;
  }, [notes, workspaceId, acrossWorkspaces]);
  const deferredFilter = useMemo(() => ({ ...filter, text: deferredText }), [filter, deferredText]);
  const visible = useMemo(
    () =>
      todayMode ? [] : sortNotes(filterNotes(inWorkspace, deferredFilter, today), sort, today),
    [todayMode, inWorkspace, deferredFilter, sort, today],
  );
  const groups = useMemo(
    () => (todayMode ? todayGroups(inWorkspace, today, sort) : null),
    [todayMode, inWorkspace, today, sort],
  );
  const workspaceNames = useMemo(
    () => (acrossWorkspaces ? new Map((workspaces ?? []).map((w) => [w.id, w.name])) : undefined),
    [acrossWorkspaces, workspaces],
  );
  // Ranking and search only see notes once a workspace resolves (or across all workspaces).
  const rankingNotes = useMemo(
    () => (workspaceId || acrossWorkspaces ? inWorkspace : []),
    [workspaceId, acrossWorkspaces, inWorkspace],
  );
  const rankCats = taxonomy?.categories;
  const ranked = useMemo(
    () => rankCategories(rankingNotes, rankCats ?? []),
    [rankingNotes, rankCats],
  );

  return {
    filter,
    setFilter,
    smartSearch,
    smartPending,
    /** The current filter is the one smart search just produced. */
    isUnderstood: understood === filter,
    /** The offline/failed notice, only while the search text is the one it was raised for. */
    smartNotice: smartNotice !== null && smartNotice.text === filter.text ? smartNotice.kind : null,
    acrossWorkspaces,
    inWorkspace,
    visible,
    groups,
    rankingNotes,
    ranked,
    workspaceNames,
  };
}
