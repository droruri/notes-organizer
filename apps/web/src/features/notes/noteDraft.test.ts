import { EMPTY_SUGGESTION, type Note, type Suggestion, type Taxonomy } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { localInputToIso } from './remindAt';
import { draftReducer, initDraft, toEdit, type DraftState } from './noteDraft';

const ID = '00000000-0000-4000-8000-000000000001';
const WS = '00000000-0000-4000-8000-0000000000f1';
const WS2 = '00000000-0000-4000-8000-0000000000f2';
const CAT = '11111111-1111-4111-8111-111111111111';
const TAG = '22222222-2222-4222-8222-222222222222';

const note = (over: Partial<Note> = {}): Note => ({
  id: ID,
  clientId: ID,
  title: null,
  body: 'pay rent',
  status: 'draft',
  workspaceId: WS,
  importance: null,
  urgency: null,
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: [],
  categoryIds: [],
  tagIds: [],
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: '',
  updatedAt: '',
  ...over,
});
const suggest = (over: Partial<Suggestion> = {}): Suggestion => ({ ...EMPTY_SUGGESTION, ...over });
const taxonomy: Taxonomy = {
  categories: [
    {
      id: CAT,
      name: 'Money',
      deleted: false,
      importance: 'important',
      color: 'slate',
      pinned: false,
      tags: [{ id: TAG, categoryId: CAT, name: 'rent', deleted: false }],
    },
  ],
};
const init = (n = note(), s = suggest()) => initDraft({ note: n, suggestion: s });
const run = (state: DraftState, ...actions: Parameters<typeof draftReducer>[1][]) =>
  actions.reduce(draftReducer, state);

describe('initDraft', () => {
  it('starts a draft from the suggestion', () => {
    const s = initDraft({
      note: note(),
      suggestion: suggest({
        dueDate: '2026-01-02',
        importance: 'important',
        tracksStatus: true,
        workspaceId: WS2,
      }),
    });
    expect(s).toMatchObject({
      title: '',
      body: 'pay rent',
      dueDate: '2026-01-02',
      importance: 'important',
      importanceHint: null,
      status: 'todo',
      tracksStatus: true,
      workspaceId: WS2,
      undoBody: null,
    });
  });

  it('starts an edit from the note', () => {
    const s = init(
      note({ status: 'in_progress', title: 'T', remindAt: null, snoozedUntil: '2026-02-01' }),
      suggest({ tracksStatus: false }),
    );
    expect(s).toMatchObject({
      title: 'T',
      status: 'in_progress',
      tracksStatus: true,
      workspaceId: WS,
      snoozedUntil: '2026-02-01',
    });
    expect(init(note({ status: null })).tracksStatus).toBe(false);
    expect(init(note({ status: null })).status).toBe('todo');
  });
});

describe('draftReducer field actions', () => {
  it('sets each field', () => {
    const s = run(
      init(),
      { type: 'title', value: 'x' },
      { type: 'body', value: 'b' },
      { type: 'items', value: [{ id: 'i1', text: 'a', done: false }] },
      { type: 'workspace', value: WS2 },
      { type: 'dueDate', value: '2026-03-03' },
      { type: 'snoozedUntil', value: '2026-04-04' },
      { type: 'remind', value: '2026-05-05T10:00' },
      { type: 'urgency', value: 'urgent' },
      { type: 'status', value: 'done' },
      { type: 'tracksStatus', value: true },
    );
    expect(s).toMatchObject({
      title: 'x',
      body: 'b',
      items: [{ id: 'i1', text: 'a', done: false }],
      workspaceId: WS2,
      dueDate: '2026-03-03',
      snoozedUntil: '2026-04-04',
      remind: '2026-05-05T10:00',
      urgency: 'urgent',
      status: 'done',
      tracksStatus: true,
    });
  });

  it('clears the importance hint when importance is set by hand', () => {
    const s = run(
      { ...init(), importanceHint: 'Money' },
      { type: 'importance', value: 'not_important' },
    );
    expect(s).toMatchObject({ importance: 'not_important', importanceHint: null });
  });
});

describe('applySuggestion', () => {
  const next = suggest({ title: 'AI', dueDate: '2026-06-06', importance: 'important' });

  it('fills an empty title, resets the hint, sets tracks-status for drafts', () => {
    const s = run(
      { ...init(), importanceHint: 'Money' },
      { type: 'applySuggestion', suggestion: { ...next, tracksStatus: true }, isDraft: true },
    );
    expect(s).toMatchObject({
      title: 'AI',
      dueDate: '2026-06-06',
      importance: 'important',
      importanceHint: null,
      tracksStatus: true,
    });
  });

  it('keeps a title typed meanwhile', () => {
    const s = run(
      init(),
      { type: 'title', value: 'mine' },
      {
        type: 'applySuggestion',
        suggestion: next,
        isDraft: true,
      },
    );
    expect(s.title).toBe('mine');
  });

  it('keeps tracks-status and workspace for edits / no workspace', () => {
    const s = run(init(note({ status: 'todo' })), {
      type: 'applySuggestion',
      suggestion: { ...next, tracksStatus: false, workspaceId: null },
      isDraft: false,
    });
    expect(s.tracksStatus).toBe(true);
    expect(s.workspaceId).toBe(WS);
  });
});

describe('pick', () => {
  const none = init().picked;

  it('raises importance for a directly added category and sets the hint', () => {
    const s = run(init(), {
      type: 'pick',
      next: { ...none, categoryIds: [CAT] },
      taxonomy,
    });
    expect(s).toMatchObject({ importance: 'important', importanceHint: 'Money' });
    expect(s.picked.categoryIds).toEqual([CAT]);
  });

  it('raises importance for a tag via its category', () => {
    const s = run(init(), { type: 'pick', next: { ...none, tagIds: [TAG] }, taxonomy });
    expect(s).toMatchObject({ importance: 'important', importanceHint: 'Money' });
  });

  it('does not raise for a category that was already picked', () => {
    const base = run(init(), { type: 'pick', next: { ...none, categoryIds: [CAT] }, taxonomy });
    const s = run(
      base,
      { type: 'importance', value: null },
      { type: 'pick', next: { ...base.picked, tagIds: [] }, taxonomy },
    );
    expect(s.importance).toBeNull();
  });
});

describe('toggleChecklistConversion', () => {
  it('makes then undoes', () => {
    const made = run(init(), { type: 'toggleChecklistConversion', items: ['a', 'b'] });
    expect(made).toMatchObject({ body: '- [ ] a\n- [ ] b', undoBody: 'pay rent' });
    const undone = run(made, { type: 'toggleChecklistConversion', items: ['a', 'b'] });
    expect(undone).toMatchObject({ body: 'pay rent', undoBody: null });
  });
});

describe('toEdit', () => {
  it('omits unchanged snooze / reminder and workspace for one workspace', () => {
    const e = toEdit(run(init(), { type: 'tracksStatus', value: false }), note(), {
      multiWorkspace: false,
    });
    expect(e).not.toHaveProperty('snoozedUntil');
    expect(e).not.toHaveProperty('remindAt');
    expect(e).not.toHaveProperty('workspaceId');
    expect(e).toMatchObject({ title: null, dueDate: null, status: null });
  });

  it('includes changed snooze / reminder and the workspace', () => {
    const s = run(
      init(),
      { type: 'snoozedUntil', value: '2026-04-04' },
      { type: 'remind', value: '2026-05-05T10:00' },
      { type: 'title', value: '  T ' },
      {
        type: 'items',
        value: [
          { id: 'i1', text: ' a ', done: false },
          { id: 'i1', text: ' ', done: false },
        ],
      },
    );
    const e = toEdit(s, note(), { multiWorkspace: true });
    expect(e).toMatchObject({
      title: 'T',
      snoozedUntil: '2026-04-04',
      workspaceId: WS,
      checklist: [{ id: 'i1', text: 'a', done: false }],
    });
    expect(e.remindAt).toEqual(localInputToIso('2026-05-05T10:00'));
  });

  it('sends the status only when tracking', () => {
    const s = run(
      init(),
      { type: 'status', value: 'in_progress' },
      { type: 'tracksStatus', value: true },
    );
    expect(toEdit(s, note(), { multiWorkspace: false }).status).toBe('in_progress');
  });
});
