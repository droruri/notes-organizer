**Review scope (the `review` phase, run on the cheap model).** The phase relays reviewer
findings and fixes them. Nothing else. The `build` session, when it runs steps 8-9 itself, is
not bound by this block.
   - Allowed: run the env preflight (and fix any environment failure it reports), spawn the reviewers, fix their
     findings, run step 6, push, flip the checklist, and
     spawn the `e2e` agent for browser checks (the only ad-hoc verification allowed).
   - Not allowed: running Playwright yourself or any other ad-hoc script (shell, node, python)
     written to verify behavior, edits to `ralph/*.md`, `run-ralph.sh`, `scripts/ralph-*.sh` or
     `.claude/skills/` (unless the issue itself is about the ralph loop), and work on anything the
     findings and acceptance criteria do not name.
   - Browser checks: the `build` verdict lines in the PR body stand. Spawn the `e2e` agent only for a
     criterion with no verdict there, or one your own fixes can affect, with that criterion, the
     changed files and the worktree path. Pass `model: haiku` when `build` already had it checked.
     `pass` → flip its box and note the verdict in the progress file. `fail` → record
     it as a finding and fix it, unless `main` has it too ("Defects already on `main`"). `setup-failed` → split per "Human-only work" with the failure pasted in.
   - Turn budget: **25 turns**. Spawning the reviewers, fixing and pushing fit well inside it. At
     turn 20, stop adding fixes: push what passes step 6, record the unfixed findings in the
     progress file under `review findings:` (`open: …`), set `next: step 10`, and end your turn.

8. **Code Review Phase**:
   - Size the diff: `git diff --shortstat origin/main...HEAD -- . ':!pnpm-lock.yaml'`.
   - Spawn all reviewers **in one message** (parallel). The Guardrails reviewer runs for every size:
     - **Small (under ~150 changed lines):** one `caveman:cavecrew-reviewer` Agent covering both
       Standards (`CLAUDE.md` conventions) and Spec (every acceptance criterion), plus Guardrails. In
       `build`, do this right after step 7 (see "Phases").
     - **Otherwise:** two `caveman:cavecrew-reviewer` Agents, one Standards, one Spec, plus Guardrails.
   - **Guardrails** = one `general-purpose` Agent with `model: sonnet` (it has to load a skill and
     search the repo, which `cavecrew-reviewer` can't). Add to its prompt: *"Load the `/druri-plan`
     skill and review the diff against its six rules: unneeded files or scope, reinvented helpers,
     duplicated logic, units that don't earn their place, unguarded runtime values, logic in the
     wrong file. `CLAUDE.md` and `apps/*/CLAUDE.md` win where the skill differs. A reuse or
     duplication finding must cite the existing code (`file:line`): grep for it. Report only what is
     worth changing, as `path:line: rule N: problem. Fix.` Review only, edit nothing."*
     Do not load the skill yourself. The script looks for this agent in the session log and does not
     merge without it.
   - Spawn them directly — don't load `/mattpocock-skills:code-review` into
     your context; it would ride along on every later turn.
   - Give every reviewer: the issue number, the acceptance criteria (copied, not paraphrased), the
     diff command `git diff origin/main...HEAD -- . ':!pnpm-lock.yaml'`, and these limits: *"Run the diff
     command once. Open another file only to confirm a finding you already suspect from the diff —
     no exploring. At most ~10 tool calls. One line per finding; none → `no findings`."* Guardrails gets
     ~20 tool calls, and may also grep for existing code to reuse.
   - Do **not** read the diff yourself (no `git diff` output, no diff file in `/tmp`). You only
     take in the findings, then open just the hunks you need to fix.
   - Guard against a reviewer reviewing the wrong thing: tell each reviewer to start its reply with
     `issue #<ISSUE_NUMBER>` and the file list from `git diff --stat origin/main...HEAD -- . ':!pnpm-lock.yaml'`.
     Compare that list with `git diff --name-only origin/main...HEAD -- . ':!pnpm-lock.yaml'` (names only,
     cheap). If it cites another issue or files outside the diff, discard its output and re-run it
     once; a second mismatch → "If blocked". Never record "0 findings" from a mismatched reviewer.
   - Fix any critical bugs or style issues identified during the review, re-run step 6, and push.
     A Guardrails finding: confirm it in the cited code, then fix it. Skip it when the fix would grow
     the diff beyond the issue's scope, and record it as `skipped: <reason>` in `review findings:`.

9. **Update Issue Checklist in GitHub**:
   - Fetch the current body (`gh api repos/{owner}/{repo}/issues/<ISSUE_NUMBER> --jq .body > logs/issue-<ISSUE_NUMBER>.body.md`
     — it may have changed since your prompt), flip the done items from `- [ ]` to `- [x]`, and
     save it with `gh api -X PATCH repos/{owner}/{repo}/issues/<ISSUE_NUMBER> -F body=@logs/issue-<ISSUE_NUMBER>.body.md`.
   - Leave struck lines (`- [ ] ~~…~~ → moved to #M`) as they are; never flip them to `[x]`.
