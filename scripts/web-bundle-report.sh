#!/usr/bin/env bash
# Build apps/web and print the size of every shipped JS and CSS file (raw and gzip bytes),
# largest gzip first, with a total row. Hashes are stripped from names so runs compare.
# --check also compares gzip bytes with apps/web/bundle-budget.txt and exits 1 when a chunk or the
# total is more than 10% over budget; a chunk missing from the budget only warns.
# Portable: bash 3.2 + BSD/GNU tools.
# Usage: scripts/web-bundle-report.sh [--no-build] [--check]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BUILD=1; CHECK=0
for a in "$@"; do
  case "$a" in
    --no-build) BUILD=0 ;;
    --check) CHECK=1 ;;
    *) echo "web-bundle-report: unknown option $a" >&2; exit 2 ;;
  esac
done

if [ "$BUILD" = 1 ]; then
  if command -v pnpm >/dev/null 2>&1; then PNPM=pnpm; else PNPM="npx pnpm"; fi
  $PNPM --filter "@notes/web" build >&2 || { echo "web-bundle-report: build failed" >&2; exit 1; }
fi

DIR="apps/web/dist/assets"
[ -d "$DIR" ] || { echo "web-bundle-report: $DIR not found" >&2; exit 1; }

rows="$(
  for f in "$DIR"/*.js "$DIR"/*.css; do
    [ -f "$f" ] || continue
    raw=$(wc -c <"$f" | tr -d ' ')
    gz=$(gzip -c "$f" | wc -c | tr -d ' ')
    name=$(basename "$f" | sed -E 's/-[A-Za-z0-9_-]{8}\.(js|css)$/.\1/')
    printf '%s\t%s\t%s\n' "$gz" "$raw" "$name"
  done | sort -t "$(printf '\t')" -k1,1nr -k3,3
)"

[ -n "$rows" ] || { echo "web-bundle-report: no JS/CSS files in $DIR" >&2; exit 1; }

printf '%-40s %12s %12s\n' "file" "raw (B)" "gzip (B)"
printf '%s\n' "$rows" | awk -F '\t' '{ printf "%-40s %12d %12d\n", $3, $2, $1; r += $2; g += $1 }
  END { printf "%-40s %12d %12d\n", "TOTAL", r, g }'

[ "$CHECK" = 1 ] || exit 0

BUDGET="${BUNDLE_BUDGET_FILE:-apps/web/bundle-budget.txt}"
[ -f "$BUDGET" ] || { echo "web-bundle-report: $BUDGET not found" >&2; exit 1; }
TOL=10 # percent over budget that fails

echo
printf '%s\n' "$rows" | awk -F '\t' -v tol="$TOL" -v budget="$BUDGET" '
  BEGIN {
    while ((getline line < budget) > 0) {
      if (line ~ /^[[:space:]]*(#|$)/) continue
      split(line, f, /[[:space:]]+/)
      limit[f[1]] = f[2]
    }
  }
  { g += $1; size[$3] += $1 }
  END {
    size["TOTAL"] = g
    bad = 0
    for (n in size) {
      if (!(n in limit)) { printf "WARN  %s (%d B gzip) has no budget; add it to %s\n", n, size[n], budget; continue }
      if (size[n] * 100 > limit[n] * (100 + tol)) {
        printf "FAIL  %-30s %9d B gzip > budget %d B +%d%% (%+.1f%%)\n", n, size[n], limit[n], tol, (size[n] - limit[n]) * 100 / limit[n]
        bad = 1
      }
    }
    if (bad) { print "web-bundle-report: over budget; see docs/performance.md to raise it on purpose"; exit 1 }
    print "web-bundle-report: within budget"
  }'
