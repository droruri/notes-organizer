import {
  raiseImportance,
  type ChecklistItem,
  type Importance,
  type Note,
  type NoteEdit,
  type NoteStatus,
  type Suggestion,
  type Taxonomy,
  type Urgency,
} from '@notes/shared';
import { nonEmptyItems, toChecklist } from './checklist';
import { pickedFrom } from './picked';
import { isoToLocalInput, localInputToIso } from './remindAt';
import type { Picked } from './TaxonomyPicker';

/** Every form field of the note editor. */
export type DraftState = {
  title: string;
  body: string;
  items: ChecklistItem[];
  /** The body before "make checklist"; non-null while the conversion can be undone. */
  undoBody: string | null;
  aiChecklist: string[];
  workspaceId: string;
  picked: Picked;
  unreadLinks: Suggestion['unreadLinks'];
  dueDate: string;
  snoozedUntil: string | null;
  remind: string;
  importance: Importance | null;
  /** Name of the category that raised importance; cleared when the field is changed by hand. */
  importanceHint: string | null;
  urgency: Urgency | null;
  status: NoteStatus;
  tracksStatus: boolean;
};

export type DraftAction =
  | { type: 'title'; value: string }
  | { type: 'body'; value: string }
  | { type: 'items'; value: ChecklistItem[] }
  | { type: 'workspace'; value: string }
  | { type: 'dueDate'; value: string }
  | { type: 'snoozedUntil'; value: string | null }
  | { type: 'remind'; value: string }
  | { type: 'importance'; value: Importance | null }
  | { type: 'urgency'; value: Urgency | null }
  | { type: 'status'; value: NoteStatus }
  | { type: 'tracksStatus'; value: boolean }
  | { type: 'applySuggestion'; suggestion: Suggestion; isDraft: boolean }
  | { type: 'pick'; next: Picked; taxonomy: Taxonomy }
  /** Make the body a checklist of `items`, or undo that when it was done. */
  | { type: 'toggleChecklistConversion'; items: string[] };

/** Review starts from the AI's guess, edit from whether the note has a status. */
export function initDraft({
  note,
  suggestion,
}: {
  note: Note;
  suggestion: Suggestion;
}): DraftState {
  return {
    title: note.title ?? '',
    body: note.body,
    items: note.checklist,
    undoBody: null,
    aiChecklist: suggestion.checklist,
    workspaceId: suggestion.workspaceId ?? note.workspaceId,
    picked: pickedFrom(suggestion),
    unreadLinks: suggestion.unreadLinks,
    dueDate: suggestion.dueDate ?? '',
    snoozedUntil: note.snoozedUntil,
    remind: isoToLocalInput(note.remindAt),
    importance: suggestion.importance,
    importanceHint: null,
    urgency: suggestion.urgency,
    status: note.status === 'draft' || note.status === null ? 'todo' : note.status,
    tracksStatus: note.status === 'draft' ? suggestion.tracksStatus : note.status !== null,
  };
}

/** Only categories added by this change (directly or via a tag) can raise importance. */
function pick(state: DraftState, next: Picked, taxonomy: Taxonomy): DraftState {
  const tagCategory = (id: string) =>
    taxonomy.categories.find((c) => c.tags.some((tg) => tg.id === id))?.id;
  const added = [
    ...next.categoryIds.filter((id) => !state.picked.categoryIds.includes(id)),
    ...next.tagIds
      .filter((id) => !state.picked.tagIds.includes(id))
      .map(tagCategory)
      .filter((id): id is string => id !== undefined),
  ];
  const raised = raiseImportance(state.importance, added, taxonomy);
  if (raised === state.importance) return { ...state, picked: next };
  const hint =
    taxonomy.categories.find((c) => added.includes(c.id) && c.importance === raised)?.name ?? null;
  return { ...state, picked: next, importance: raised, importanceHint: hint };
}

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case 'title':
      return { ...state, title: action.value };
    case 'body':
      return { ...state, body: action.value };
    case 'items':
      return { ...state, items: action.value };
    case 'workspace':
      return { ...state, workspaceId: action.value };
    case 'dueDate':
      return { ...state, dueDate: action.value };
    case 'snoozedUntil':
      return { ...state, snoozedUntil: action.value };
    case 'remind':
      return { ...state, remind: action.value };
    case 'importance':
      return { ...state, importance: action.value, importanceHint: null };
    case 'urgency':
      return { ...state, urgency: action.value };
    case 'status':
      return { ...state, status: action.value };
    case 'tracksStatus':
      return { ...state, tracksStatus: action.value };
    case 'applySuggestion': {
      const next = action.suggestion;
      return {
        ...state,
        // A title typed while the AI ran must not be overwritten.
        title: state.title.trim() ? state.title : (next.title ?? ''),
        picked: pickedFrom(next),
        aiChecklist: next.checklist,
        unreadLinks: next.unreadLinks,
        workspaceId: next.workspaceId || state.workspaceId,
        tracksStatus: action.isDraft ? next.tracksStatus : state.tracksStatus,
        dueDate: next.dueDate ?? '',
        importance: next.importance,
        importanceHint: null,
        urgency: next.urgency,
      };
    }
    case 'pick':
      return pick(state, action.next, action.taxonomy);
    case 'toggleChecklistConversion':
      return state.undoBody !== null
        ? { ...state, body: state.undoBody, undoBody: null }
        : { ...state, undoBody: state.body, body: toChecklist(action.items) };
  }
}

/** The edit sent on submit: unchanged snooze/reminder are left out. */
export function toEdit(
  state: DraftState,
  note: Note,
  { multiWorkspace }: { multiWorkspace: boolean },
): NoteEdit {
  return {
    title: state.title.trim() || null,
    body: state.body,
    checklist: nonEmptyItems(state.items),
    ...state.picked,
    dueDate: state.dueDate || null,
    ...(state.snoozedUntil !== note.snoozedUntil ? { snoozedUntil: state.snoozedUntil } : {}),
    ...(state.remind !== isoToLocalInput(note.remindAt)
      ? { remindAt: localInputToIso(state.remind) }
      : {}),
    importance: state.importance,
    urgency: state.urgency,
    status: state.tracksStatus ? state.status : null,
    unreadLinks: state.unreadLinks,
    ...(multiWorkspace ? { workspaceId: state.workspaceId } : {}),
  };
}

/** Whether Claude filled in any field; comparing JSON would depend on key order. */
export function hasSuggestedContent(suggestion: Suggestion): boolean {
  const {
    workspaceId: _workspace,
    tracksStatus: _tracks,
    checklist: _checklist,
    ...content
  } = suggestion;
  return Object.values(content).some((v) =>
    Array.isArray(v) ? v.length > 0 : v !== null && v !== '',
  );
}
