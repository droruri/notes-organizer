import type { Note, NoteStatus } from '@notes/shared';
import { useMemo, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Segmented } from '../../ui/Segmented';
import { NoteList } from './NoteList';

const COLUMNS = ['todo', 'in_progress', 'done'] as const;
type Column = (typeof COLUMNS)[number];

type ListProps = ComponentProps<typeof NoteList>;

/** The list's notes grouped by status: one column with a status switch when narrow, side by side when wide. */
export function BoardList({
  visible,
  ...list
}: { visible: Note[] } & Omit<ListProps, 'notes' | 'filtered' | 'foldDone' | 'compact'>) {
  const { t } = useTranslation();
  const [active, setActive] = useState<Column>('todo');
  const { hiddenStatuses } = list;
  const { groups, columns } = useMemo(() => {
    const groups: Record<Column, Note[]> = { todo: [], in_progress: [], done: [] };
    for (const n of visible) {
      if (n.status === 'todo' || n.status === 'in_progress' || n.status === 'done') {
        groups[n.status].push(n);
      }
    }
    const columns = COLUMNS.filter(
      (c) => c !== 'in_progress' || !hiddenStatuses.includes('in_progress') || groups[c].length > 0,
    );
    return { groups, columns };
  }, [visible, hiddenStatuses]);
  const tracked = groups.todo.length + groups.in_progress.length + groups.done.length;
  if (tracked === 0) {
    return <p className="card p-6 text-center text-sm text-muted">{t('board.empty')}</p>;
  }
  const shown = columns.includes(active) ? active : 'todo';
  const label = (s: NoteStatus | null) =>
    s === null
      ? ''
      : t('board.column', { status: t(`notes.status.${s}`), count: groups[s as Column].length });
  return (
    <div className="@container flex flex-col gap-3">
      <div className="sticky top-0 z-10 -mx-1 bg-bg/90 px-1 py-2 backdrop-blur-md @3xl:hidden">
        <Segmented
          label={t('notes.status.label')}
          options={columns}
          value={shown}
          labelOf={label}
          onChange={(next) => {
            if (next) setActive(next);
          }}
        />
      </div>
      <div
        className={`grid grid-cols-1 gap-4 ${columns.length === 3 ? '@3xl:grid-cols-3' : '@3xl:grid-cols-2'}`}
      >
        {columns.map((c) => (
          <section
            key={c}
            aria-label={t(`notes.status.${c}`)}
            className={`${c === shown ? 'flex' : 'hidden'} min-w-0 flex-col gap-2 @3xl:flex`}
          >
            <h3 className="hidden px-1 text-sm font-semibold text-muted tabular-nums @3xl:block">
              {label(c)}
            </h3>
            {groups[c].length === 0 ? (
              <p className="card p-4 text-center text-sm text-muted">{t('board.emptyColumn')}</p>
            ) : (
              <NoteList {...list} notes={groups[c]} filtered compact />
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
