import type { NoteCreated } from '@notes/shared';
import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { ROUTES, notePath } from '../shell/routes';
import { pushWithTransition, useViewTransitionCommit } from '../../ui/viewTransition';
import { routeNoteId } from './noteRoute';
import { recordOpen } from './recent';

/** Compose, review and edit slide in as pushed screens. */
const isPushed = (to: string) =>
  to === ROUTES.compose || to === ROUTES.review || to.startsWith(notePath(''));

/** The URL is untrusted: only exactly `view=today` or `view=board` leave the list view. */
const ListView = z.enum(['today', 'board']);

/** Where the notes screen is, and how it moves: `open` keeps the list's `?tag=` on every page. */
export function useNotesNavigation() {
  const navigate = useNavigate();
  const { pathname, search, state: locationState } = useLocation();
  const [searchParams] = useSearchParams();
  const parsed = ListView.safeParse(searchParams.get('view'));
  const view: 'list' | 'today' | 'board' = parsed.success ? parsed.data : 'list';
  const openId = routeNoteId(pathname);
  useEffect(() => {
    if (openId !== undefined) recordOpen(openId);
  }, [openId]);
  useViewTransitionCommit(pathname);
  const open = (to: string, replace = false, routeState?: NoteCreated | { record: true }) => {
    const go = () => void navigate({ pathname: to, search }, { replace, state: routeState });
    if (isPushed(to)) pushWithTransition(go);
    else go();
  };
  // react-router types the history state as `any`; it stays untrusted until `parseNoteRoute` parses it.
  const state: unknown = locationState;
  return { pathname, state, view, openId, open };
}
