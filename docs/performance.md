# Performance

## Bundle size

Measures every shipped JS and CSS file in `apps/web/dist/assets` after a production build:
raw bytes and gzip bytes (`gzip -c`), largest gzip first. Content hashes are stripped from names
(`NavBar-DjRJuEZB.js` → `NavBar.js`) so runs line up. Files outside `assets/` (service worker,
workbox runtime) are not counted.

Re-run (builds first; exits non-zero if the build fails):

```sh
scripts/web-bundle-report.sh             # build + report
scripts/web-bundle-report.sh --no-build  # report the existing dist only
```

### Baseline

- Date: 2026-12-04
- Commit: `c5440ac` (`main`)
- Machine: macOS (Darwin 25.6.0, arm64)

```text
file                                          raw (B)     gzip (B)
index.js                                       369611       114151
Icon.js                                        305028        84295
index.css                                       57903        11980
NoteEditor.js                                   18668         5865
en.js                                           12483         4502
Sheet.js                                         7795         3078
ChatPanel.js                                     7426         2945
ImportDialog.js                                  8114         2791
NoteFormSettings.js                              7435         2283
workbox-window.prod.es5.js                       5653         2250
TaxonomyScreen.js                                7129         2059
WorkspacesDialog.js                              4665         1606
UsersScreen.js                                   3530         1400
OutboxDialog.js                                  2274         1140
rolldown-runtime.js                               726          460
useExit.js                                        725          431
Segmented.js                                      423          324
Loading.js                                        280          252
TOTAL                                          819868       241812
```

Observation: the large `Icon.js` chunk (305 KB raw) is shared vendor code that landed in a
small-looking chunk name, and `index.js` is 370 KB raw. These are the first candidates for
the refactor epic.

## Vendor chunk fix (#358)

Cause: there is no `NavBar` chunk any more; on the baseline the misnamed chunk was `Icon.js`
(305 KB raw). Searching its content found React, Zod, i18next, TanStack Query and
`@supabase/*` code: vendor modules shared by the entry and lazy chunks, which Rolldown names
after one of the modules (here `Icon`). Fix: `build.rolldownOptions.output.advancedChunks` in
`apps/web/vite.config.ts` puts them in one chunk named `vendor`. The editor, chat, import,
outbox, taxonomy and users chunks are still separate lazy chunks.

| file | before raw (B) | before gzip (B) | after raw (B) | after gzip (B) |
| ---- | -------------: | --------------: | ------------: | -------------: |
| index.js | 369611 | 114151 | 114494 | 34881 |
| Icon.js | 305028 | 84295 | 31052 | 10842 |
| vendor.js | – | – | 532952 | 153623 |
| TOTAL | 819868 | 241812 | 820209 | 241589 |

Total gzip is 223 B smaller. The first screen still loads `vendor` + `index` (the same code as
before, now under honest names). `Icon.js` (31 KB) is what remains: the icon component and
the modules only it shares.

Evidence, re-runnable on the baseline build: `grep -c 'ZodError' apps/web/dist/assets/Icon-*.js`
(also `i18next`, `QueryClient`, `Symbol.for(\`react`, `supabase`) matched the old `Icon` chunk and
not `index`; after the fix the same greps match only `vendor-*.js`. The entry (`index`) imports
`vendor`, `Icon`, `Sheet`, `Loading`, `useExit` and the runtime; the editor, chat, import,
taxonomy, users, workspaces and outbox chunks are still separate files in the table above
(NoteEditor, ChatPanel, ImportDialog, TaxonomyScreen, UsersScreen, WorkspacesDialog,
OutboxDialog), loaded on demand. The `vendor` group lists node_modules packages that the entry
already needs (React, router, Query, i18next, Zod, Supabase), so the first-screen payload is the
same code as before.

Known leftover: `Icon.js` (31 KB raw) is app code shared by several screens (many exports, `Icon`
is one of them), so it is still named after one module. It is small and not vendor code; renaming
it needs a per-module chunk rule and is left for the refactor epic.

## Bundle budget (#359)

`apps/web/bundle-budget.txt` holds one line per hash-stripped chunk (`name gzip-bytes`) plus
`TOTAL`, set from the sizes after #358 (the table above). CI runs
`scripts/web-bundle-report.sh --check` on every PR, after typecheck. It builds, then:

- exits 1 and prints a `FAIL` row for every chunk, or the total, more than 10% over its budget;
- prints a `WARN` row, without failing, for a chunk that has no budget line (a new chunk).

```sh
scripts/web-bundle-report.sh --check             # build + check
scripts/web-bundle-report.sh --no-build --check  # check the existing dist
```

### Raising a budget on purpose

1. Run `scripts/web-bundle-report.sh` and take the new gzip bytes of the chunk and `TOTAL`.
2. Edit `apps/web/bundle-budget.txt` (add a line for a new chunk, change the number for a grown one).
3. In the same PR, say why the growth is worth it. Reviewers see the budget diff.

Lowering a budget after a size win works the same way.

## Interaction timings

`apps/web/e2e/perf.e2e.ts` times what a user feels, on about 300 notes. It tops the dev user's
notes up to 300 through the API (re-runnable, creates only what is missing), then measures in the
page with `performance.now()`, event timestamps and a `PerformanceObserver`. Every number is
printed (`perf <name>: N ms`) and added to the test annotations, so CI logs show it. The spec
asserts only ceilings of about 3× the baseline, so slow runners do not flake.

Re-run:

```sh
pnpm --filter @notes/web e2e perf.e2e.ts --project perf --no-deps
```

### Baseline

- Date: 2026-12-04, commit `de20568` plus this spec
- Machine: Apple M4 Pro, macOS (Darwin 25.6.0); Desktop Chrome via Playwright, dev server
- Viewport: 1280×800; CPU throttling: none; network: local API
- 3 consecutive runs, median shown

| interaction                                           | baseline | ceiling |
| ----------------------------------------------------- | -------- | ------- |
| notes list: navigation → first note card              | ~345 ms  | 1100 ms |
| notes list: LCP                                       | ~330 ms  | 1000 ms |
| search: first of 10 keystrokes → 1 matching card      | ~260 ms  | 800 ms  |
| open a note → detail pane shows its text              | ~35 ms   | 120 ms  |
| open add-note → text field focusable                  | ~35 ms   | 120 ms  |

Run 1 / 2 / 3, first card: 356 / 329 / 347 ms; LCP: 348 / 300 / 328 ms; search: 255 / 261 / 261 ms;
open: 35 / 35 / 34 ms; add: 36 / 34 / 34 ms. The search time includes typing at 20 ms per key
(about 200 ms), so the settle time after the last key is the remainder.

### Profiler recipe: `NotesScreen` renders while typing in search

1. `pnpm dev`, sign in with the dev button, and make sure the list has ~300 notes (run the spec once).
2. Open React DevTools → Profiler → settings → tick "Record why each component rendered".
3. Press record, type 10 characters in the list search, stop.
4. In the flamegraph, select `NotesScreen` and read "Rendered N times" for the commit list;
   the ranked view shows what each commit cost. Note N and the longest commit in the PR.
