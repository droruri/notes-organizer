import { noteHeading, type Note } from '@notes/shared';
import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { recentNotes, useRecentNoteIds } from '../notes/recent';
import { notePath } from './routes';

/** The sidebar's recently opened notes; renders nothing when there are none. */
export function SidebarRecent({
  notes,
  today,
}: {
  /** Notes of the current workspace. */
  notes: Note[];
  today: string;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const recentIds = useRecentNoteIds();
  const items = useMemo(() => recentNotes(notes, recentIds, today), [notes, recentIds, today]);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-0.5">
      <h2 id={titleId} className="text-muted px-3 py-1 text-xs font-semibold">
        {t('sidebar.recent')}
      </h2>
      {items.map((note) => {
        const to = notePath(note.id);
        const active = pathname === to;
        return (
          <button
            key={note.id}
            type="button"
            // The query stays, so the list behind keeps its view and tag filter.
            onClick={() => void navigate({ pathname: to, search })}
            {...(active ? { 'aria-current': 'page' as const } : {})}
            className={`menu-item ${active ? 'bg-accent-soft text-accent-ink font-semibold' : ''}`}
          >
            <span dir="auto" className="truncate">
              {noteHeading(note).text || t('sidebar.untitled')}
            </span>
          </button>
        );
      })}
    </section>
  );
}
