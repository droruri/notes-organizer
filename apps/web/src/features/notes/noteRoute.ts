import { NoteCreated, type Note } from '@notes/shared';
import { matchPath } from 'react-router';
import { z } from 'zod';
import { ROUTES } from '../shell/routes';

/** What the notes screen shows, decided from the URL and the (untrusted) history state. */
export type NoteRoute =
  | { kind: 'list' }
  | { kind: 'compose'; autoRecord: boolean }
  | { kind: 'review'; created: NoteCreated }
  | { kind: 'view'; note: Note }
  | { kind: 'edit'; note: Note }
  | { kind: 'chat' }
  | { kind: 'import' }
  /** A bad or missing note: the screen navigates to the list instead of rendering it. */
  | { kind: 'redirect' };

/** The id in `/notes/:id` or `/notes/:id/edit`, if the path is one of those. */
export function routeNoteId(pathname: string): string | undefined {
  const edit = matchPath('/notes/:id/edit', pathname)?.params.id;
  return edit ?? matchPath('/notes/:id', pathname)?.params.id;
}

const RecordState = z.object({ record: z.literal(true) });

export function parseNoteRoute(
  pathname: string,
  state: unknown,
  notes: readonly Note[],
): NoteRoute {
  const editId = matchPath('/notes/:id/edit', pathname)?.params.id;
  const viewId = matchPath('/notes/:id', pathname)?.params.id;
  if (viewId !== undefined) {
    const note = notes.find((n) => n.id === viewId);
    return note ? { kind: 'view', note } : { kind: 'redirect' };
  }
  if (editId !== undefined) {
    const note = notes.find((n) => n.id === editId);
    return note ? { kind: 'edit', note } : { kind: 'redirect' };
  }
  if (pathname === ROUTES.review) {
    const created = NoteCreated.safeParse(state);
    return created.success ? { kind: 'review', created: created.data } : { kind: 'redirect' };
  }
  if (pathname === ROUTES.compose) {
    return { kind: 'compose', autoRecord: RecordState.safeParse(state).success };
  }
  if (pathname === ROUTES.chat) return { kind: 'chat' };
  if (pathname === ROUTES.import) return { kind: 'import' };
  return { kind: 'list' };
}

/** The routes that fill the detail pane. */
export const hasDetail = (route: NoteRoute) =>
  ['compose', 'review', 'view', 'edit', 'chat'].includes(route.kind);
