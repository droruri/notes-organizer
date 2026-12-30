# Redesign: neutral surfaces, one azure accent (Nowted desktop, Makarya phone)

## Context

The app's teal-on-green-gray look feels heavy, and several controls sit above the first note. The user asked for a redesign based on two Figma kits, with blue as the primary color, and settled the direction through mock screens in chat.

**References:** Nowted (desktop: neutral gray, square corners, sidebar + list + reading pane) and Makarya Notes (phone: white pages, heavy titles, card footers, center "+"). Both are CC BY 4.0. We take the layout ideas and draw our own artwork, so no Figma asset ships.

**Decisions made by the user**

| Topic | Decision |
|---|---|
| Primary color | Azure `#0B66C3` |
| Color amount | Neutral surfaces. Color only on actions, the current selection, category labels, Claude's yellow marker and overdue red |
| Categories | Tinted label with the name, everywhere a note appears. The phone card footer is tinted |
| Tags in the list | Up to 2, then `+N` |
| Font | The operating system's own font |
| Light / dark | Follows the device, as today |
| Phone home | Two-column cards |
| Phone tab bar | "+" in the center; "שאלה" stays in the header only |
| Behavior changes | Categories edited one at a time; desktop filters beside the list; recorder at the bottom of a new note |

**Outcome:** the approved look on every screen, in both themes and both directions, with no feature lost.

**Scope:** `apps/web` only. No API route, domain function, port, schema or migration changes, so there are **no new log lines** and no captured-log tests.

## Approaches considered

**Problem:** give the whole web app a new look and three new layouts without losing behavior. **Constraints:** Tailwind utilities plus existing tokens, no new CSS files or new hand-written rules in `styles.css`; Hebrew RTL and English LTR; light and dark; 360 px and `lg:` layouts; 44 px touch targets; functions ≤ 150 lines; `main` stays usable and green after every merge.

| # | Approach | Fit | Footprint | Risk | Tests | Reversible | Cost | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | Retune tokens and existing classes, then one vertical slice per screen | 5 | 4 | 4 | 5 | 5 | 5 | **Chosen** |
| 2 | Tokens only, keep all layouts | 5 | 5 | 5 | 5 | 5 | 5 | Top 3 |
| 3 | New theme beside the old one behind a flag | 3 | 2 | 4 | 3 | 5 | 2 | Top 3 |
| 4 | One large redesign PR | 4 | 4 | 1 | 2 | 2 | 4 | Rejected |
| 5 | Long-lived redesign branch, merged at the end | 3 | 4 | 2 | 3 | 3 | 3 | Rejected |
| 6 | Adopt shadcn/ui + Radix | 2 | 1 | 2 | 3 | 2 | 2 | Rejected |
| 7 | Rebuild `apps/web` UI from scratch | 1 | 1 | 1 | 1 | 2 | 2 | Rejected |
| 8 | Separate desktop and phone component trees | 2 | 1 | 3 | 2 | 3 | 1 | Rejected |
| 9 | Generate code and tokens from the Figma files | 2 | 2 | 2 | 2 | 3 | 2 | Rejected |
| 10 | Replace component classes with inline utilities first | 4 | 1 | 3 | 4 | 4 | 4 | Rejected |

### Chosen: retune tokens, then vertical slices

Colors already flow through CSS variables, and the shared classes (`.btn`, `.card`, `.field`, `.cat-pill`) are used across the app. One ticket can therefore move every screen to the new look, and each later ticket changes one screen's layout. The stress test found two seams to fix first:

- 47 E2E lines find notes by the styling class `ul.gap-3 > li`, so any list layout change would break them.
- `--accent` is used both as a fill and as text. Azure works as a fill in dark mode but not as text or a focus ring there (2.6:1 on a dark card, 3:1 needed).

### Why not the others

- **Tokens only:** it scores highest because it does the least. It keeps the crowded list header and gives none of the approved layouts, so it misses the goal. It is still our first step (T2).
- **Theme behind a flag:** every changed screen would need two markups until the flag is removed.
- **One large PR:** too big to review, and one regression blocks everything.
- **Long-lived branch:** active work on the same files would conflict for the whole period.
- **shadcn/ui + Radix:** a new dependency that replaces a working `Sheet`, `Toast` and `Segmented`.
- **From scratch:** would throw away tested offline, sync and back-button behavior.
- **Two component trees:** every later feature would be built twice. Breakpoints already cover it.
- **Figma generation:** the kits are LTR, contain other features, and are not our design system.
- **Inline utilities first:** a wide refactor with no visible result.

### What would change the choice

- If `main` must never show a mix of old layouts and new colors, use approach 5.

## Design

### Tokens (`apps/web/src/styles.css`)

Values change in place; names stay, except one addition.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#0B66C3` | `#0B66C3` | Fills only, always with white text |
| `--accent-ink` (new) | `#0A559F` | `#82BDF7` | Text, icons, borders, focus rings |
| `--accent-soft` | `#DFEEFC` | `#133A5E` | Pressed chips, info notices |
| `--bg` / `--surface` | `#FFFFFF` | `#181818` / `#1E1E1E` | Page / raised |
| `--surface-2` | `#F5F5F5` | `#272727` | Note blocks, sidebar, neutral buttons |
| `--surface-hover` | `#E6E6E6` | `#363636` | Hover and the selected note |
| `--fg` / `--muted` | `#1C1C1C` / `#5C5C5C` | `#F2F2F2` / `#ABABAB` | Text |
| `--line` / `--line-strong` | `#E3E3E3` / `#858585` | `#303030` / `#7E7E7E` | Dividers / field edges |
| `--r-sm` `--r-md` `--r-lg` `--r-xl` | 4 / 4 / 6 / 14 px | same | Squarer corners on surfaces and fields; sheets keep a soft top. Buttons, switches and tags are pills and icon buttons are circles, as in Makarya |
| `--r-full` `--r-tag` `--r-segment` `--r-segmented` | 999 / 12 / 22 / 25 px | same | Round ends: buttons and chips / tags / a switch's segments / its frame. The last three are fixed because they can wrap |

- Measured contrast: white on azure 5.67; muted on the selected note 5.36 light and 5.26 dark; accent ink on it 5.98 and 6.08; field edges at least 3.6.
- `--marker`, `--danger`, `--ok`, `--warn` and the category palette keep their values.
- `--font-sans: system-ui, sans-serif`. The Google Fonts links in `index.html` and their two runtime caches in `vite.config.ts` are removed. Text will look slightly different on macOS, Windows and Android; that is the request.
- Elevation: cards become flat fills. Shadows stay on sheets and toasts only.

### Modules

- **`NoteLabels`** (new, `features/notes/`): interface is a note, its categories, and an optional tag limit. It hides ordering, tint, deleted styling, the `+N` count and its screen-reader text. Used by the note card and the note page, replacing two separate renderings (`NoteCardMeta`, `NoteCardDetails`).
- **`SidePanel`** (new, `ui/`): same interface as `Sheet` (`title`, `onClose`, `children`), so `FilterSheet` picks one with `useIsWide()`.
- **`recentNotes`**: split out of `continueNotes` in `recent.ts`, which then composes it. The sidebar needs recently opened notes without the due ones.
- Reused as is: `Panes`, `Sheet`, `NavBar`, `Segmented`, `Section`, `Chip`, `CategoryStrip`, `useRecentNoteIds`, `useIsWide`, `useEscape`, `composeFormProps`.

Architecture check (scoped to these files): the two `Strong` candidates are folded in as T1 (note locators) and `NoteLabels`. No other prefactor is needed.

### Layouts

| Screen | Phone (from 360 px) | Desktop (`lg:`) |
|---|---|---|
| Navigation | Tabs: notes, today, **+**, workspaces, menu | Sidebar: gray "פתק חדש", אחרונים, מרחבי עבודה, עוד |
| Notes list | Two-column cards, title, tags, tinted category footer | One column of flat blocks; the selected one is darker |
| Above the list | Title, search + filter button, one category row, list / board switch | Same, tighter |
| Open note | Heavy title, body, labels; bottom bar with updated date, snooze, edit | Title, then rows: due date, status, categories, tags, workspace |
| Filters | Bottom sheet (as today) | Panel beside the list; results update as you tap |
| New note | Text first, recorder fixed at the bottom | Text first, recorder as the footer |
| Categories | Accordion, one open | List and editor side by side |
| Settings | Bottom sheet, grouped | Wide dialog, two columns |
| Sign-in | White page, line drawing, azure button | Same, centered |

### Where the build differs from the mocks

The mocks left out controls that exist today. They stay:

- **Card actions:** status, "הושלם" and snooze stay on each card as quiet 44 px icon buttons with labels for screen readers.
- **Expand arrow:** stays on desktop cards. On the narrow two-column phone cards it is removed, because tapping the card already opens the full note.
- **Record / import / workspaces quick buttons:** stay floating above the phone tab bar, controlled by the same setting. Only "פתק חדש" moves into the bar.
- **Compact density:** stays, as one line per note with the category name. Tags don't fit on that line.
- **Today:** keeps following the density choice, so snooze is not lost there.
- **Phone tab label:** stays "מרחבי עבודה"; it already fits today.
- **Phone note bar:** the azure square is "עריכה", not "⋯", because there is no such menu in the app.
- **"המשך מאיפה שעצרת":** stays above the list on the phone. On desktop the sidebar's "אחרונים" shows recently opened notes only; due ones are under "היום" with its badge.

### Risks

- **Filter panel and open work:** the panel covers the reading pane but does not unmount it, so an unsaved edit survives opening filters. Opening a note closes the panel. The panel adds no browser-history entry, because the list beside it stays usable; Esc and × close it.
- **Mixed look during the rollout:** after T2, `main` has new colors on old layouts until the remaining tickets land. Every screen stays usable.
- **Android app:** the web part updates by itself. The splash and system-bar colors in `twa-manifest.json` need a new APK build, which is a manual step.
- **Installed icon:** phones may keep showing the old teal icon until the app is reinstalled.

## Tickets

Published as epic `epic:azure-redesign` after approval. Every ticket runs `pnpm lint && pnpm typecheck && pnpm test`, and every UI ticket also needs an `e2e` agent check at 360 px and 1280 px, light and dark, RTL and LTR.

**T1. Find notes in tests without styling classes.** Blocked by: none.
Delivers: a stable hook on the note list and shared helpers in `e2e/helpers.ts`; all `ul.gap-3` selectors replaced.
- [ ] No spec references `gap-3`; the E2E suite passes with no visual change.

**T2. New look on every screen.** Blocked by: none.
Delivers: tokens, `--accent-ink` split, system font, flat surfaces, azure app icons, browser theme colors, sign-in drawing. Files: `styles.css`, `index.html`, `vite.config.ts`, `twa-manifest.json`, `public/icon-*.png`, `SignIn.tsx`, and the files using `text-accent` / `border-accent`.
- [ ] No request goes to Google Fonts; the app opens offline with correct text.
- [ ] A Vitest test reads the tokens and asserts 4.5:1 for text pairs and 3:1 for edges and focus rings, in both themes.
- [ ] No teal or green-gray value remains in `apps/web`.

**T3. Desktop sidebar with recent notes.** Blocked by: T2.
Delivers: the Nowted sidebar; "אחרונים" from `recentNotes` (up to 5, current workspace); the continue row is phone-only. Files: `Sidebar.tsx`, `Screens.tsx`, `recent.ts`, `ContinueRow.tsx`, locales.
- [ ] Opening a note puts it first; done and snoozed notes don't appear; the section is hidden when empty.
- [ ] Today badge, workspaces, import, language, users (admin) and sign-out are all still reachable.

**T4. Phone tab bar with a center "+".** Blocked by: T2.
Delivers: "+" opens a new note; the "שאלה" tab is removed and the header button stays. Files: `TabBar.tsx`, `routes.ts`, `NotesHeader.tsx`.
- [ ] All five targets are at least 44 px at 360 px, and "+" has the accessible name "פתק חדש".
- [ ] Quick-action buttons still follow the setting and don't cover the bar or toasts.

**T5. Note cards with visible categories and tags.** Blocked by: T1, T2.
Delivers: `NoteLabels`, two columns on the phone, flat blocks on desktop, tinted footer, category name in compact rows. Files: `NoteCard*.tsx`, `NoteRow.tsx`, `NoteList.tsx`, `CategoryStrip.tsx`, new `NoteLabels.tsx`.
- [ ] Every category name shows as text on cards; a note with 5 tags shows 2 and `+3`, read aloud as "3 more tags" in the UI language.
- [ ] Category is never shown by color alone, at any width.
- [ ] Notes keep their sort order in two columns; long Hebrew and English titles don't overflow at 360 px.
- [ ] Status, done, snooze, the "changed in last sync" tint and the selected state still work.

**T6. Board in the new style.** Blocked by: T5.
Delivers: board columns use note cards, so categories show there too. Files: `BoardList.tsx` and its tests.
- [ ] Three columns at desktop width, one with the status switch on the phone; compact density still gives rows.

**T7. Note page.** Blocked by: T5.
Delivers: detail rows on desktop, the bottom bar on the phone, all tags shown. Files: `NoteView.tsx`, `NoteCardDetails.tsx`.
- [ ] Edit, snooze, checklist, files, audio, link previews, urgency and importance are all still there.
- [ ] The bar respects the phone's safe area and doesn't cover the last line.

**T8. Desktop filters beside the list.** Blocked by: T2.
Delivers: `SidePanel`; the phone keeps its bottom sheet. Files: new `ui/SidePanel.tsx`, `FilterSheet.tsx`, `NotesListPane.tsx`.
- [ ] Tapping a filter updates the visible list while the panel stays open.
- [ ] An unsaved edit in the reading pane survives opening and closing the panel.
- [ ] Focus moves in on open and back to the filter button on close; Esc closes; opening a note closes it.

**T9. New note and draft review.** Blocked by: T2.
Delivers: text first and the recorder at the bottom; the review screen shows Claude's suggestions beside the text on desktop. Files: `ComposeForm.tsx`, `VoiceRecorder.tsx`, `NoteEditor.tsx`, `EditorFooter.tsx`.
- [ ] Record, stop, discard, retry and "start recording at once" all still work, and typed text is kept.
- [ ] The recorder stays visible above the phone keyboard.

**T10. Edit one category at a time.** Blocked by: T2.
Delivers: list + editor on desktop, accordion on the phone. Files: `TaxonomyScreen.tsx`, `CategoryRow.tsx`, new `CategoryEditor.tsx`.
- [ ] Rename, color, importance, pin, delete, restore, and adding, renaming, deleting and opening a tag all still work.
- [ ] A new category opens for editing; an unfinished rename is not silently moved to another category.

**T11. Chat, settings, menu and the remaining screens.** Blocked by: T2.
Delivers: chat with the marker label on proposals, two-column settings on desktop, and the same rows and fields on menu, workspaces, users, import and the offline list.
- [ ] No setting, approve / dismiss action or menu item is lost.

**T12. Final pass.** Blocked by: T3–T11.
Delivers: the screenshot spec covers note page, board, filters, settings and sign-in; `docs/plan.md` "Web behaviour" matches the new UI.
- [ ] The full E2E suite passes; screenshots at 360 px and 1280 px, light and dark, are checked against the decisions above.
- [ ] Unused CSS rules and locale keys left by the redesign are removed.

Order: T1 and T2 can start at once. Then T3, T4, T5, T8, T9, T10 and T11 are independent of each other. T6 and T7 follow T5. T12 is last.

## Verification

1. Per ticket: related unit tests, then the `e2e` agent with that ticket's criteria.
2. `scripts/test-env.sh up`, then `pnpm lint && pnpm typecheck && pnpm test`; the pre-push hook runs the full suite.
3. By hand after T12: on a real phone, add a note with "+", record, review, filter by category and open the note. On desktop, edit a note, open filters and confirm the edit is still there.
4. Switch the device between light and dark, and the language between Hebrew and English, on every screen.

## After approval

1. Save this plan as `docs/azure-redesign-plan.md`, with its plain-language version as `docs/azure-redesign-plan.simple.md`.
2. Publish the epic and the 12 tickets, each with its section of this plan inlined.
3. Stop. The build starts when you run `/ralph-epic epic:azure-redesign`.
