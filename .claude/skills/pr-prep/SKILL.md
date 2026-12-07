---
description: Pre-PR checklist for the current branch. Runs `pnpm lint` (the only code check in CI), checks the TS/TSX/test overrides CI never exercises, checks package contents and that `version` wasn't touched, verifies a JIRA key is present in the branch name, picks the version label, and suggests a PR title and body. Does NOT push, label or open the PR — that stays manual. Invoke before running `gh pr create`.
disable-model-invocation: true
allowed-tools: Bash(git diff:*) Bash(git log:*) Bash(git status:*) Bash(git branch:*) Bash(gh pr view:*) Bash(gh pr list:*) Read Grep Glob mcp__atlassian__getJiraIssue
argument-hint: (no args)
---

# PR prep

Run the gauntlet before opening a PR. This repo has no pre-commit hook and no tests, and CI's `pnpm lint` only exercises `.js`/`.cjs` files. A PR can go green here and still break lint in every consumer. PRs also go wrong on a wrong version label: CI adds `minor` by default and only checks that there's exactly one. This skill closes those gaps locally before `gh pr create`.

## Step 1 — branch sanity

!`git branch --show-current`

The branch name MUST contain a JIRA key in the form `<LETTERS>-<NUMBER>` (e.g. `DEV-51`, or lowercase `dev-51-...`). `/code-review` and `/pr-to-test` read the key out of the branch name to pull ticket context.

If the branch doesn't have a JIRA key:
- Stop. Tell the user the branch needs renaming: `git branch -m <jira-key>-<short-desc>` (per root `CLAUDE.md`)
- Do not proceed to the next steps

## Step 2 — what's changed

!`git diff main...HEAD --stat`
!`git log main..HEAD --oneline`

Sort the changed files into these groups. Steps 3 and 4 depend on which ones appear:

- **Rule config:** `configs/**`, `consts/**`, `createConfig.cjs`, `index.cjs`
- **In-house rules:** `plugins/**`
- **Dependencies:** `dependencies`, `peerDependencies` or `devDependencies` in `package.json`, and `pnpm-lock.yaml`
- **Package surface:** a file added, renamed, moved or removed anywhere that ships (everything except what `.npmignore` excludes), or a change to `.npmignore` or `main`
- **CI / tooling / docs:** `.github/**`, `eslint.config.cjs`, `.prettierrc`, README, `.claude/`, `CLAUDE.md`

## Step 3 — verification gauntlet

Run in order. Stop and report on the first failure — do not chain through failures.

1. **Lint:** `pnpm lint`. That's exactly what `.github/workflows/lint.yml` runs. It has no `--max-warnings=0`, so report warnings in changed files even though they don't fail CI.
2. **Overrides CI doesn't exercise** (only if rule config changed). For every changed config object, run `pnpm exec eslint --print-config <path>` with a path it should match: `src/Foo.tsx`, `src/Foo.test.ts`, `src/types.d.ts`, `src/a.worker.ts`, `e2e-cypress/cypress/e2e/a.cy.ts`. The path doesn't need to exist. It must print a config without errors, and the changed rule must have the intended severity and options. A misspelled rule or an unregistered plugin fails here and nowhere else before release.
3. **Package contents** (only if the package surface changed): `npm pack --dry-run`. Compare the file list with `main`. Nothing from `.claude/`, no `CLAUDE*.md`, and no file that consumers deep-import (root `CLAUDE.md` → Gotchas) may have disappeared or moved.

If any step fails: report the error, point at the file, and stop. Don't try to "fix on the way" — the user decides.

Also check, without running anything:

- **Version untouched.** `git diff main...HEAD -- package.json` must not change `"version"`. CI bumps it after merge from the label.
- **Lockfile.** If `pnpm-lock.yaml` changed but no dependency in `package.json` did, flag it.
- **Runtime requires.** Every `require()` added to a shipped file must resolve to a package in `dependencies` or `peerDependencies`, or to a relative path.
- **Versions in step.** The workflows read Node from `engines` (`node-version-file: package.json`), so no workflow may hard-code `node-version`. If `engines` changed, README's Development section must change with it.

## Step 4 — version label and PR description draft

Once all checks pass, pick the **version label**, using root `CLAUDE.md` → Versioning and releases:

- `major`: consumers have to act. A renamed, moved or removed shipped file, a raised peer range, a plugin or Prettier major that changes rules or formatting, a changed default (like `nullish-utils`' import path)
- `minor`: a new rule, a rule raised to `ERROR`, or tightened options
- `patch`: no change to lint results (CI, tooling, docs)

Give the label with a one-clause reason. CI adds `minor` to a PR that opens without a version label, so remind the user to change it when `major` or `patch` is right.

Then draft a PR title and body. Pull from the commit log and the JIRA key — fetch the ticket with `mcp__atlassian__getJiraIssue` (`cloudId` `860200a1-cafe-42f3-bb94-55738316c154`) so the summary describes the intended outcome rather than paraphrasing the diff. Continue without it if the fetch fails.

- **Title format:** `Short imperative summary [JIRA-KEY]` (under 70 characters), e.g. `Update required node & pnpm [DEV-51]`. PRs are squash-merged, so this becomes the commit on `main`
- **Body sections:**
  - `## Summary`: *why* and *what* changed. Point out anything specific or non-obvious that needs extra attention
  - `## Consumer impact`: what code that passed lint before now fails (or the reverse), whether `--fix` resolves it, and what a consumer has to change. Include renamed or removed files that consumers may deep-import. Write "None: no change to lint results" when that's true
  - `## Test plan`: a markdown checklist of how a reviewer can verify. Include the `--print-config` paths or `--stdin` snippets from Step 3, and for anything risky, trying the branch in a consumer (`pnpm add -D github:omnicalculator/omnicalculator-eslint-config#<branch>`)
  - `## Comment for testing`: a markdown checklist of which consumers and file types are affected, how to check them, and what's worth double-checking after the release
  - JIRA key link if the org template includes one

Show the draft to the user. Don't run `gh pr create` or set the label — the user reviews and does both.

## Step 5 — final report

```
✅ Branch: dev-51-node-update (JIRA key found)
✅ Lint (0 errors, 0 warnings)
✅ Overrides: --print-config on src/Foo.tsx, src/Foo.test.ts
✅ Package contents (not needed — no files added, moved or removed)
✅ version unchanged, lockfile matches package.json

## Version label
minor — turns on <rule> as an error; consumers with violations will fail lint

## Suggested PR title
Turn on <rule> [DEV-123]

## Suggested PR body
[…draft…]

Ready to run: `gh pr create --title "…" --body-file … --label minor`
```

If something failed, the report stops at that line with the error and next step.
