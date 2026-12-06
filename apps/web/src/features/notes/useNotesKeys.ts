import { useEscape } from '../../ui/useEscape';
import { ROUTES } from '../shell/routes';
import { hasDetail, type NoteRoute } from './noteRoute';
import { shouldCloseOnEscape, useNoteShortcuts } from './useNoteShortcuts';

/** Keyboard: "n" opens the add-note form; Esc closes the open note on desktop. */
export function useNotesKeys({
  route,
  pathname,
  open,
  goBack,
}: {
  route: NoteRoute;
  pathname: string;
  open: (to: string) => void;
  goBack: () => void;
}) {
  useNoteShortcuts({
    onNew: () => {
      if (pathname !== ROUTES.compose) open(ROUTES.compose);
    },
  });
  // Open sheets handle their own Esc.
  useEscape((e) => {
    if (route.kind !== 'chat' && hasDetail(route) && shouldCloseOnEscape(e)) goBack();
  });
}
