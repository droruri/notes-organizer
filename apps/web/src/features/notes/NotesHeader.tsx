import type { QuickAction } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { loadChat } from './loadChat';

const QUICK_ICONS: Record<QuickAction, 'layers' | 'mic' | 'upload'> = {
  workspaces: 'layers',
  record: 'mic',
  import: 'upload',
};

/** Title and count, the chat and record buttons, and the mobile floating quick actions. */
export function NotesHeader({
  title,
  count,
  quickActions,
  onChat,
  onRecord,
  onQuick,
}: {
  title: string;
  count: number;
  /** Mobile quick actions floating above the tab bar, in display order. */
  quickActions: readonly QuickAction[];
  onChat: () => void;
  onRecord: () => void;
  onQuick: (action: QuickAction) => void;
}) {
  const { t } = useTranslation();
  const labels: Record<QuickAction, string> = {
    workspaces: t('workspaces.menu'),
    record: t('voice.record'),
    import: t('import.open'),
  };
  const iconOnly = quickActions.length > 1;
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col">
        <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h2>
        <p className="text-sm text-muted tabular-nums">{t('notes.count', { count })}</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onChat}
          onPointerEnter={() => void loadChat()}
          onFocus={() => void loadChat()}
          className="btn min-h-11"
        >
          <Icon name="spark" size={16} className="text-accent-ink" />
          {t('chat.open')}
        </button>
        <button type="button" onClick={onRecord} className="btn max-lg:hidden">
          <Icon name="mic" size={16} />
          {t('voice.record')}
        </button>
        <div className="max-lg:fixed max-lg:end-4 max-lg:bottom-[calc(var(--tab-h)+1rem+env(safe-area-inset-bottom))] max-lg:z-20 max-lg:flex max-lg:flex-row-reverse max-lg:items-center max-lg:gap-1.5 lg:contents">
          {quickActions.map((a) => (
            <button
              key={a}
              type="button"
              data-quick-action={a}
              aria-label={iconOnly ? labels[a] : undefined}
              onClick={() => onQuick(a)}
              className={`btn h-12 rounded-full lg:hidden ${iconOnly ? 'size-12 p-0' : 'px-5'}`}
            >
              <Icon name={QUICK_ICONS[a]} size={22} />
              {!iconOnly && labels[a]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
