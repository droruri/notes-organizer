import { DEFAULT_QUICK_ACTIONS, QuickAction, type Settings } from '@notes/shared';
import { ROUTES } from '../shell/routes';

/** Mobile quick actions next to "New Note", in canonical order, and what each one does. */
export function useQuickActions(
  settings: Settings | undefined,
  onWorkspaces: (() => void) | undefined,
  open: (to: string, replace?: boolean, state?: { record: true }) => void,
) {
  // The default applies while settings load.
  const quickActions = QuickAction.options.filter(
    (a) =>
      (settings?.quickActions ?? DEFAULT_QUICK_ACTIONS).includes(a) &&
      (a !== 'workspaces' || onWorkspaces),
  );
  const quickHandlers: Record<QuickAction, () => void> = {
    workspaces: () => onWorkspaces?.(),
    record: () => open(ROUTES.compose, false, { record: true }),
    import: () => open(ROUTES.import),
  };
  return { quickActions, quickHandlers };
}
