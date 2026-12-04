#!/usr/bin/env bash
# Build apps/web and print the size of every shipped JS and CSS file (raw and gzip bytes),
# largest gzip first, with a total row. Hashes are stripped from names so runs compare.
# Portable: bash 3.2 + BSD/GNU tools. Usage: scripts/web-bundle-report.sh [--no-build]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ "${1:-}" != "--no-build" ]; then
  if command -v pnpm >/dev/null 2>&1; then PNPM=pnpm; else PNPM="npx pnpm"; fi
  $PNPM --filter @notes/web build >&2 || { echo "web-bundle-report: build failed" >&2; exit 1; }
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
