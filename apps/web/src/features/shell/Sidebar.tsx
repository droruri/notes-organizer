import type { Note, Workspace } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Icon } from '../../ui/Icon';
import { AppMenu } from './AppMenu';
import { DueBadge } from './DueBadge';
import { NAV_ITEMS, ROUTES, todayPath, type NavId } from './routes';
import { SidebarRecent } from './SidebarRecent';

type Actions = {
  onPick: (id: NavId) => void;
  onSignOut: () => void;
  isAdmin: boolean;
  /** Tasks overdue or due today, shown on the Today row. */
  dueCount: number;
};

/** Desktop (>= 1024px): the 16rem sidebar. */
export function Sidebar({
  workspaces,
  currentId,
  onSwitch,
  onManage,
  notes,
  today,
  dueCount,
  ...menu
}: Actions & {
  workspaces: Workspace[];
  currentId: string | undefined;
  onSwitch: (id: string) => void;
  onManage: () => void;
  /** Notes of the current workspace. */
  notes: Note[];
  today: string;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isToday = useSearchParams()[0].get('view') === 'today';
  const newNote = () => void navigate(ROUTES.compose);
  const link = (id: 'notes' | 'today' | 'chat', to: string) => {
    const item = NAV_ITEMS.find((i) => i.id === id);
    if (!item) return null;
    const active =
      id === 'notes'
        ? pathname === to && !isToday
        : id === 'today'
          ? pathname === ROUTES.notes && isToday
          : pathname === to;
    return (
      <button
        key={id}
        type="button"
        onClick={() => void navigate(to)}
        {...(id === 'today' && dueCount > 0
          ? { 'aria-label': t('today.badge', { count: dueCount }) }
          : {})}
        {...(active ? { 'aria-current': 'page' as const } : {})}
        className={`menu-item ${active ? 'bg-accent-soft text-accent-ink font-semibold' : ''}`}
      >
        <Icon name={item.icon} size={18} />
        {t(item.label)}
        {id === 'today' && <DueBadge count={dueCount} className="ms-auto" />}
      </button>
    );
  };
  return (
    <aside className="border-line bg-surface-2 fixed inset-y-0 start-0 z-20 hidden w-64 flex-col gap-3 overflow-y-auto overscroll-contain [&>*]:shrink-0 border-e p-3 lg:flex">
      <div className="flex items-center gap-2.5 px-2 pt-1 text-lg font-bold tracking-tight">
        <span className="bg-accent grid size-8 place-items-center rounded-[var(--r-sm)] text-[var(--accent-fg)]">
          <Icon name="note" size={18} />
        </span>
        {t('app.name')}
      </div>
      {/* Gray, one step darker than the sidebar it sits on. */}
      <button
        type="button"
        onClick={newNote}
        className="btn bg-surface-hover min-h-11 hover:brightness-95 dark:hover:brightness-125"
      >
        <Icon name="plus" size={18} />
        {t('notes.add')}
      </button>
      <SidebarRecent notes={notes} today={today} />
      <section aria-label={t('workspaces.menu')} className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={onManage}
          className="menu-item text-muted text-xs font-semibold"
        >
          <Icon name="layers" size={16} />
          {t('workspaces.menu')}
        </button>
        {workspaces.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => onSwitch(w.id)}
            {...(w.id === currentId ? { 'aria-current': 'true' as const } : {})}
            className={`menu-item ${w.id === currentId ? 'bg-accent-soft text-accent-ink font-semibold' : ''}`}
          >
            <span className="truncate">{w.name}</span>
          </button>
        ))}
      </section>
      <div className="border-line mt-auto flex flex-col gap-0.5 border-t pt-2">
        <h2 className="text-muted px-3 py-1 text-xs font-semibold">{t('sidebar.more')}</h2>
        <nav aria-label={t('app.name')} className="flex flex-col gap-0.5">
          {link('notes', ROUTES.notes)}
          {link('today', todayPath)}
          {link('chat', ROUTES.chat)}
        </nav>
        <AppMenu {...menu} />
      </div>
    </aside>
  );
}
