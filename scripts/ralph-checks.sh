#!/bin/bash
# Local checks for a ralph build: lint, typecheck, the web bundle budget, and only the tests related
# to files this branch changed since it left origin/main (per package). CI runs the full suite before
# the merge, so it is not repeated here.
#
#   scripts/ralph-checks.sh   (from the repo root / worktree)

set -uo pipefail

root=$(git rev-parse --show-toplevel) || exit 1
cd "$root" || exit 1

echo "== lint =="
pnpm lint 2>&1 | tail -30
[ "${PIPESTATUS[0]}" -eq 0 ] || { echo "lint FAILED"; exit 1; }

echo "== typecheck =="
pnpm typecheck 2>&1 | tail -30
[ "${PIPESTATUS[0]}" -eq 0 ] || { echo "typecheck FAILED"; exit 1; }

# Committed, staged, unstaged and untracked changes since the branch left origin/main. Comparing with
# origin/main itself would also list what other tickets merged in the meantime.
base=$(git merge-base origin/main HEAD) || { echo "no merge base with origin/main"; exit 1; }
changed=$( { git diff --name-only --diff-filter=d "$base"; git ls-files --others --exclude-standard; } | sort -u)

# The same check CI runs: without it an over-budget chunk is found only after a push and a CI run.
if grep -qE '^(apps/web|packages/shared)/' <<<"$changed"; then
  echo "== web bundle budget =="
  scripts/web-bundle-report.sh --check 2>&1 | grep -E '^(FAIL|WARN|web-bundle-report:)|error'
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "bundle budget FAILED"; exit 1; }
fi

echo "== tests related to changed files (CI runs the full suite before merge) =="
status=0
for pkg in apps/web apps/api packages/shared; do
  files=()
  while IFS= read -r f; do
    case "$f" in
      "$pkg"/*.ts | "$pkg"/*.tsx) files+=("$root/$f") ;;
      # web and api import @notes/shared, so its changes also select their dependent tests.
      packages/shared/*.ts | packages/shared/*.tsx) [ "$pkg" != packages/shared ] && files+=("$root/$f") ;;
    esac
  done <<<"$changed"
  if [ "${#files[@]}" -eq 0 ]; then
    echo "-- $pkg: no changed ts/tsx files, skipped"
    continue
  fi
  echo "-- $pkg: ${#files[@]} changed file(s)"
  (cd "$pkg" && pnpm exec vp test related --run --passWithNoTests --reporter=dot "${files[@]}" 2>&1 | tail -40)
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "$pkg tests FAILED"; status=1; }
done
exit $status
