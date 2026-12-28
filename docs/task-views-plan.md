# Task views plan (`epic:task-views`)

Plain-language version: [task-views-plan.simple.md](task-views-plan.simple.md).

## Problem

A task is a note with a status (`todo`, `in_progress`, `done`). The web app shows too few of them
at once and hides some:

- A `NoteCard` is tall (`p-4`, `gap-3`, multi-line 17px heading, a wrapping row of pills and
  buttons). About 5–6 fit on a phone screen.
- Today (`/?view=today`) leaves out every `todo` note that has no due date (`todayGroups.ts`).
- Nothing outside Today says how much is due; `todayCount` is computed but never shown in the
  navigation.
- Done notes sort last but each keeps a full card.
- The only views are the flat list and Today. There is no view by status.

Done means: Today lists no-date to-dos and the navigation shows a due count; done notes fold into
one row; the user can switch the list to one-line rows; the user can see tasks as a board by
status. All in Hebrew RTL and English, mobile from 360px and desktop, light and dark.

## Approaches considered

**Problem:** show roughly twice as many tasks per screen, without losing an action the card
offers. **Constraints:** Tailwind utilities only, no new rules in `styles.css` · 44px targets and
8px between them · title text stays 16px or larger · status and overdue never shown by color
alone · components call hooks from `src/api` only · editing is disabled offline · no new
dependency · the mobile tab bar is full (5 items).

The other three features have one obvious shape each (see Design). The real fork is how compact
rows are built and where the choice is stored, so the comparison is about that.

| #   | Approach | Fit | Footprint | Risk | Tests | Reversible | Cost | Verdict |
| --- | -------- | --- | --------- | ---- | ----- | ---------- | ---- | ------- |
| 1   | `NoteRow` + choice stored on the device | 4 | 4 | 4 | 5 | 5 | 5 | Chosen |
| 2   | `NoteRow` + new `user_settings.list_density` column | 5 | 2 | 3 | 4 | 4 | 4 | Top 3 |
| 3   | Tighten the existing card for everyone | 4 | 5 | 4 | 4 | 4 | 5 | Top 3 |
| 4   | Collapsed `NoteCard` becomes one line for everyone | 3 | 4 | 3 | 3 | 3 | 5 | — |
| 5   | `compact` prop branching inside `NoteCard` | 3 | 4 | 2 | 3 | 5 | 3 | — |
| 6   | CSS-only: `data-density` on the list, `group-data-*` variants in `NoteCard` | 2 | 4 | 2 | 2 | 5 | 3 | Out: hidden buttons stay in the tab order |
| 7   | Automatic: compact below `lg`, comfortable above | 3 | 5 | 4 | 4 | 5 | 5 | — |
| 8   | Density inside the `note_form` JSON setting | 2 | 3 | 3 | 4 | 3 | 4 | — |
| 9   | New generic `ui_prefs` JSON column | 2 | 2 | 3 | 4 | 4 | 3 | — |
| 10  | URL parameter `?density=compact` | 2 | 4 | 3 | 4 | 5 | 4 | — |

<details>
<summary>What each approach is</summary>

1. A new memoized `NoteRow` renders one 44px line. `NoteList` picks row or card. The choice is a
   Zod-parsed `localStorage` value read through `useSyncExternalStore`, as `recent.ts` does.
2. Same `NoteRow`; the choice is a `Settings.listDensity` key: migration, shared schema, the
   `saveSettings` SQL, API test, web mutation.
3. No mode. Reduce the card's padding and gap and clamp the heading to two lines.
4. No mode. The card's collapsed state shows only the heading; the pill row moves into the
   expanded state.
5. One component: `NoteCard` takes `compact` and branches in its JSX.
6. `NoteCard` keeps its DOM; a `data-density` attribute on the `<ul>` hides parts with CSS.
7. No setting: rows on phones, cards on desktop.
8. The choice is a field of `NoteForm`, saved through the existing column.
9. A catch-all JSON column for interface preferences, with density as its first key.
10. The choice lives in the URL, like `?view=today`.

</details>

### Chosen: `NoteRow` + choice stored on the device

A separate row keeps `NoteCard` (219 lines, with expand and snooze state) untouched, and the
board reuses the row. Density depends on the screen, not the person: compact suits a phone,
cards suit a desktop, so one value per device is the right grain, and it works offline, where a
server setting could not be saved. The stress test walked a 360px phone with 40 notes: the user
picks Compact in the filters-and-sort sheet, `NoteList` re-renders from the store, taps the status
mark on "Call the bank", and the existing `onStatus(note, nextStatus(...))` path runs unchanged.
It turned up one fix: when `localStorage` is blocked (private mode) a store that only reads
storage would ignore the tap, so the store keeps the value in memory and mirrors it to storage.

### Why not the others

- **`list_density` column** — a migration, a seventh positional parameter in the `saveSettings`
  SQL, and a control that must be disabled offline, to sync a choice that differs per device.
- **Tighten the card** — the heading, pill row and 44px buttons still take three lines; it gains
  about one card per screen, not double.
- **One-line collapsed card for everyone** — removes the due date and status button from every
  user's default list, with no way back.
- **`compact` prop in `NoteCard`** — every element gets a second branch in a component that
  already holds expand and snooze state; the board would inherit all of it.
- **CSS-only** — buttons hidden with CSS stay focusable and are still read by screen readers.
- **Automatic by breakpoint** — the user cannot choose; someone who likes cards on the phone
  loses them.
- **Inside `note_form`** — that setting describes the note form; list density is a different
  concern.
- **`ui_prefs` column** — a general mechanism for one value.
- **URL parameter** — lost on the next visit, and it competes with `?view=` and `?tag=`.

### What would change the choice

- If the choice should follow the user to a new device, approach 2 replaces only the store in
  `density.ts`; `NoteRow` and the control stay.

## Architecture

Terms from `/mattpocock-skills:codebase-design`. Explored (scoped to `features/notes`, `features/shell`,
`ui/`; hot spots from `git log`: `NotesScreen`, `NoteList`, `NoteCard`):

| Candidate | Strength | In this epic |
|---|---|---|
| `ui/Section` gains a `collapsible` mode. Two callers need the same disclosure (Today "No date", list "Done"); without it each writes its own button, `aria-expanded` and chevron. | Strong | Ticket 1 |
| `NotesScreen` reads the view as one parsed value (`list` / `today` / `board`) instead of the `todayMode` boolean, so a third view is one more case, not a second boolean. | Strong | Ticket 5 |
| `localToday()` is private to `NotesScreen`; the shell needs it for the badge. Move it to `formatDate.ts`, one definition. | Strong | Ticket 2 |
| A shared device-store module for `recent.ts` and the new `density.ts` (about ten shared lines: listeners, guarded read). | Worth exploring | Not folded: the two shapes differ (a capped list, one enum) and `recent.ts` is tested and stable. |
| `TodayList` hand-writes the list props that `NoteList` already declares. | Worth exploring | Not folded; `BoardList` takes them as `ComponentProps<typeof NoteList>`. |

Modules after the epic:

- **`todayGroups.ts`** (pure) — still the one place that decides which section a note is in. Gains
  the `noDate` group and `dueNowCount(groups)`. The badge and the Today view read the same rule.
- **`ui/Section`** — small interface (`title`, `count`, `collapsible`), hides the disclosure
  state, ARIA and chevron.
- **`NoteList`** — its interface grows by one prop (`foldDone`) and it reads density itself, so
  no caller threads a density prop. `BoardList` forces rows with `compact`.
- **`NoteRow`** — a memoized one-line note; same callbacks as `NoteCard`.
- **`density.ts`** — `useDensity()` and `setDensity()`; hides storage, parsing and the in-memory
  fallback.
- **`BoardList`** — takes the already filtered and sorted notes; hides the split by status, the
  narrow/wide layout and the status switch.

No API route, domain function or port changes, and no migration. **No log lines are added**, so
no ticket has a captured-log test.

## Design

### 1. Today lists to-dos with no date

- `todayGroups`: after the existing chain, a note with `status === 'todo'` and `dueDate === null`
  goes to a new `noDate` group, ordered by the saved sort. Snoozed, draft, done and status-less
  notes stay out, as today. `todayCount` includes it, so the empty state shows only when every
  group is empty.
- `Section` gets `collapsible`: the heading becomes a 44px button with `aria-expanded`, the count
  and a chevron (rotation under `motion-safe:`, 150ms, as in `NoteCard`). Children are rendered
  only while open. It starts closed.
- `TodayList` renders `noDate` last, as a collapsible `Section` titled "To do, no date".
- Mobile and desktop: the same full-width row at the end of the Today list (the list pane on
  desktop).

### 2. Due count on the Today navigation item

- `dueNowCount(groups)` = overdue + due today.
- `Screens` already owns the current workspace. It calls `useNotes()` (same cache key, no extra
  request), filters to the workspace, and passes the count to `TabBar` and `Sidebar`. The count
  ignores the list's "all workspaces" switch, which is state inside `NotesScreen`.
- Display: a small pill with the number (`tabular-nums`, `99+` above 99), hidden at zero. The
  item's accessible name becomes "Today, 3 due" through a plural string (`_one`, `_two`,
  `_other` in Hebrew); the visible number is `aria-hidden`.
- Mobile: at the top inline-end corner of the Today tab icon. Desktop: at the inline end of the
  Today row in the sidebar.

### 3. Done notes fold into one row

- `NoteList` takes `foldDone`. When set and the list has both open and done notes, it renders the
  open notes, then a collapsible `Section` "Done" with the count; opened, it renders a nested
  `NoteList` of the done notes (which pages on its own).
- `NotesScreen` passes `foldDone` only when the filter has no search text and no status filter.
  A search that matches a done note, or a filter on Done, shows a flat list as today, so no result
  hides behind a closed row. Today and the board never fold.
- A note marked done moves into the row and the count goes up by one; that count is the static
  cue.
- Mobile and desktop: the same full-width 44px row at the end of the list.

### 4. Compact list

- `density.ts`: `Density = z.enum(['comfortable', 'compact'])`, key `listDensity`, default
  `comfortable`. A module variable holds the value (read and parsed once from storage; anything
  invalid is the default); `setDensity` updates it, tries to persist, and notifies.
- `NoteRow` (one `<li>`, `min-h-11`), in reading order:
  - status mark: a 44px button with the existing `notes.status.advance` label, calling
    `onStatus(note, nextStatus(...))`. The mark differs by shape, not only color: empty ring
    (to do), ring with a filled center (in progress), check (done). A draft shows the "Draft"
    pill instead; a note with no status shows an empty spacer of the same width.
  - title: `noteHeading(note)`, one line, truncated, 16px; it is the button that opens the note
    and preloads the editor on hover and focus, as the card does.
  - checklist `done/total` when `checklistProgress` returns one.
  - due date; when overdue it sits in the danger pill with an `sr-only` "Overdue".
  - first category: a color dot with the name as `sr-only` text; from a `@lg` container width
    the `cat-pill` with the name.
- Compact rows sit in one `card` list with dividers, not one card per note. Each row keeps
  `content-visibility: auto` with a 2.75rem intrinsic size.
- `NoteList` reads `useDensity()` and renders rows when it is `compact` or when its `compact`
  prop forces it.
- The card's snooze button has no place in a row, and `NoteView` has no snooze today. So
  `NoteView` gains a Snooze button that opens the existing `SnoozeSheet`; nothing the card can do
  is lost in compact mode.
- Control: a `Segmented` "Comfortable / Compact" next to the sort select, in the `sort` slot
  `NotesScreen` already passes to `NoteFilters`. Mobile: inside the filters-and-sort bottom
  sheet. Desktop: the same sheet, shown as a centered dialog. It works offline.

### 5. Board

- URL `/?view=board`. `NotesScreen` parses `view` once into `list | today | board`; anything else
  is `list`.
- View switch: a `Segmented` "List / Board" under the search block, hidden in Today. It
  navigates with `replace`, so Back does not walk through view changes. No new tab or sidebar
  item. Opening a note keeps `?view=board` in the URL, so Back returns to the board.
- `BoardList` receives `visible` (the list's notes after search, filters, category strip and
  sort), drops drafts and notes with no status, and splits the rest into To do, In progress,
  Done. The In progress column is omitted when that status is hidden in settings and no note has
  it. Rows are always `NoteRow`.
- Layout by container width (`@container`, as `ContinueRow` does):
  - narrow (phones, and the desktop list pane while a note is open): one column, with a sticky
    `Segmented` of the statuses, each label carrying its count.
  - wide (`@3xl`): the columns side by side, each with a heading and count; the `Segmented` is
    hidden. All columns are in the DOM in both layouts; CSS shows one or all.
- Desktop width: the list pane is 20–26rem, too narrow for three columns. `Panes` gets a `wide`
  prop: with no detail open it spans the whole area (a Tailwind class on its root, no placeholder
  rendered). Opening a note brings the two panes back, and the board in the list pane falls to
  the narrow layout.
- Moving a task: the row's status mark. No drag.
- Empty: no tracked notes → "No tasks yet. A note with a status shows up here." An empty column
  → "Nothing here." in muted text.
- The page scrolls; columns do not scroll on their own.

## Runtime safety

- `localStorage` is untrusted: `Density.safeParse` on read, default on any failure; reads and
  writes are wrapped in `try/catch`.
- `?view=` is untrusted: only `today` and `board` are recognised.
- `nextStatus` returns the current status when nothing else is offered; the status mark is
  disabled while that note's save is pending, and all status marks are disabled offline.
- A note whose first category id is missing from the taxonomy shows no dot (`Map.get` result is
  checked, as in `ContinueRow`).
- An empty column and an empty board each have a defined output; `BoardList` never passes an
  empty array to `NoteList`, whose empty state is the full-page one.

## Tickets

Order is work order. `ralph-epic` runs unblocked tickets in parallel worktrees, so tickets that
edit the same file are chained.

```
1 ──► 2
 └──► 3 ──► 4 ──► 5
```

### 1. Today lists to-dos with no date

**Blocked by:** None (can start immediately)

**Delivers:** in Today, a closed "To do, no date (N)" row at the end; opening it lists every
`todo` note with no due date, in the saved sort.

**Files:** modify `ui/Section.tsx`, `features/notes/todayGroups.ts`, `features/notes/TodayList.tsx`,
`locales/he.json`, `locales/en.json`, their tests, `e2e/today.e2e.ts`, `docs/plan.md` (Today view
paragraph). Create `ui/Section.test.tsx` if none exists.

**Acceptance:**

- [ ] A `todo` note with no due date appears under "To do, no date"; snoozed, draft, done and
      status-less notes do not.
- [ ] An `in_progress` note with no due date stays under "In progress".
- [ ] The row is a button with `aria-expanded`, starts closed, and shows the count.
- [ ] With only no-date to-dos, Today shows that row instead of the empty state.
- [ ] `Section` without `collapsible` renders as before.
- [ ] Checked by the `e2e` agent at 360px and desktop, Hebrew and English, light and dark.

### 2. Due count on the Today navigation item

**Blocked by:** 1 (both edit `todayGroups.ts`)

**Delivers:** the Today tab (mobile) and the Today sidebar row (desktop) show how many tasks are
overdue or due today in the current workspace.

**Files:** modify `features/notes/todayGroups.ts`, `features/notes/formatDate.ts` (takes
`localToday`), `features/notes/NotesScreen.tsx` (imports it), `features/shell/Screens.tsx`,
`TabBar.tsx`, `Sidebar.tsx`, both locale files, their tests, `docs/plan.md`.

**Acceptance:**

- [ ] The number equals overdue + due today for the current workspace; it changes when a note is
      marked done or the workspace is switched.
- [ ] No badge at zero; `99+` above 99.
- [ ] The Today item's accessible name includes the count, with correct Hebrew forms for 1, 2
      and more.
- [ ] `localToday` has one definition.
- [ ] Checked by the `e2e` agent at 360px and desktop, light and dark.

### 3. Done notes fold into one row

**Blocked by:** 1 (uses the collapsible `Section`)

**Delivers:** in the notes list, done notes sit behind one "Done (N)" row at the end.

**Files:** modify `features/notes/NoteList.tsx`, `features/notes/NotesScreen.tsx` (one prop),
both locale files, their tests, the E2E specs that expect a done card in the list (check
`chat-note-done`, `happy-paths`, `quick-actions`), `docs/plan.md` (Main screen paragraph).

**Acceptance:**

- [ ] With no search text and no status filter, done notes are behind a closed "Done (N)" row;
      opening it shows them in the saved sort.
- [ ] With search text or a status filter, the list is flat, as before.
- [ ] A list with only done notes is flat (no row with nothing above it).
- [ ] Marking a note done raises the count by one.
- [ ] Today is unchanged.
- [ ] The full E2E suite is green; checked by the `e2e` agent at 360px and desktop.

### 4. Compact list

**Blocked by:** 3 (both edit `NoteList.tsx`; the Done row's list must follow the density)

**Delivers:** a "Comfortable / Compact" choice in the filters-and-sort sheet. Compact shows one
44px row per note in the list, Today and the Done row, and is remembered on the device. The note
view gains Snooze.

**Files:** create `features/notes/density.ts`, `features/notes/NoteRow.tsx`, and their tests.
Modify `features/notes/NoteList.tsx`, `features/notes/NotesScreen.tsx` (the control; `onSnooze`
to `NoteView`), `features/notes/NoteView.tsx`, both locale files, their tests, `docs/plan.md`.
New E2E spec `e2e/compact-list.e2e.ts`.

**Acceptance:**

- [ ] Picking Compact turns cards into rows at once and survives a reload; it works offline.
- [ ] With storage blocked the choice still applies for the session; an invalid stored value
      means Comfortable.
- [ ] A row shows the status mark, a one-line title, checklist progress, the due date and the
      first category; every tap target is at least 44px.
- [ ] The status mark advances the status with the same label as the card's button, is disabled
      while saving and offline, and each status has a distinct shape.
- [ ] An overdue date is announced as overdue to a screen reader.
- [ ] The note view has a Snooze button that opens the same sheet as the card.
- [ ] Comfortable mode renders exactly as before.
- [ ] Checked by the `e2e` agent at 360px and desktop, Hebrew RTL and English, light and dark.

### 5. Board

**Blocked by:** 4 (uses `NoteRow`)

**Delivers:** a "List / Board" switch on the notes screen. Board shows the same filtered notes
by status: three columns on a wide screen, one column with a status switch on a phone.

**Files:** create `features/notes/BoardList.tsx` and its test. Modify
`features/notes/NotesScreen.tsx` (parsed `view`, the switch, `wide`), `ui/Panes.tsx`, both locale
files, their tests, `docs/plan.md`. New E2E spec `e2e/board.e2e.ts`.

**Acceptance:**

- [ ] `/?view=board` opens the board; any other `view` value opens the list.
- [ ] The board shows the list's notes after search, filters and category strip, without drafts
      and status-less notes, each column in the saved sort.
- [ ] At 360px: one column and a status switch whose labels carry counts.
- [ ] On desktop with no note open: columns side by side across the full width.
- [ ] Opening a note on desktop shows the two panes; closing it returns to the wide board. Back
      from a note returns to the board on mobile.
- [ ] Tapping a row's status mark moves it to the next column and both counts change.
- [ ] In progress is omitted when hidden in settings and unused.
- [ ] Empty board and empty column show their messages.
- [ ] `Panes` without `wide` renders as before.
- [ ] Checked by the `e2e` agent at 360px and desktop, Hebrew RTL and English, light and dark.

## Every ticket

- Strings in `he.json` and `en.json` through `t()`; Hebrew plural forms where a count shows.
- Tailwind utilities and `@theme` tokens; logical utilities; padded containers; no `style={{}}`
  except the category color, which is a runtime value; no new rule in `styles.css`.
- New components at module level; lists stay memoized with the stable callbacks `NotesScreen`
  already builds; groups and counts derived in render with `useMemo`.
- Vitest and React Testing Library next to the code, spying on `api`.
- `pnpm lint && pnpm typecheck && pnpm test`, then the `e2e` agent.

## Not in this epic

Drag and drop, a week view, group-by, bulk select, list keys, counts on category chips.
