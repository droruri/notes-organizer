import type { CategoryColor, Importance } from '@notes/shared';

export type Kind = 'category' | 'tag';

/** What a taxonomy row needs from the screen: the shared edit state and every write. */
export type RowActions = {
  busy: boolean;
  draft: string;
  setDraft: (value: string) => void;
  cancel: () => void;
  isRenaming: (kind: Kind, id: string) => boolean;
  isAddingTag: (categoryId: string) => boolean;
  startRename: (kind: Kind, id: string, name: string) => void;
  startAddTag: (categoryId: string) => void;
  submitRename: (kind: Kind, id: string) => void;
  submitTag: (categoryId: string) => void;
  remove: (kind: Kind, id: string) => void;
  restore: (kind: Kind, id: string) => void;
  setImportance: (id: string, importance: Importance | null) => void;
  setColor: (id: string, color: CategoryColor) => void;
  setPinned: (id: string, pinned: boolean) => void;
};

/** API error code → locale key of the message shown for it. */
const ERROR_KEYS = new Map([
  ['name_taken', 'chat.action.nameTaken'],
  ['category_deleted', 'taxonomy.errors.categoryDeleted'],
  ['invalid_name', 'taxonomy.errors.invalidName'],
]);

export const errorKey = (code: string | undefined): string =>
  (code !== undefined ? ERROR_KEYS.get(code) : undefined) ?? 'taxonomy.errors.generic';
