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
