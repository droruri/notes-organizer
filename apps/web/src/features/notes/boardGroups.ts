import type { Note } from '@notes/shared';

export const COLUMNS = ['todo', 'in_progress', 'done'] as const;
export type Column = (typeof COLUMNS)[number];

/** The board's columns: notes by status, list order kept; drafts and status-less notes are left out. */
export function boardGroups(notes: Note[]): Record<Column, Note[]> {
  const groups: Record<Column, Note[]> = { todo: [], in_progress: [], done: [] };
  for (const n of notes) {
    if (n.status === 'todo' || n.status === 'in_progress' || n.status === 'done') {
      groups[n.status].push(n);
    }
  }
  return groups;
}
