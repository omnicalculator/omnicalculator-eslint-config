---
name: pr-to-test
description: Hand a finished ticket over to QA. Checks the PR against the JIRA acceptance criteria, flags anything missed or worth discussing, moves the ticket to Testing, and fills in the automation-posted handover comment with real context. Use once code review is done and the fixes are in.
disable-model-invocation: true
argument-hint: '[JIRA-KEY] [--dry-run]'
allowed-tools: Bash(git diff:*) Bash(git log:*) Bash(git branch:*) Bash(git status:*) Bash(git merge-base:*) Bash(gh pr view:*) Bash(gh pr diff:*) Bash(gh pr list:*) Bash(gh pr checks:*) Read Grep Glob mcp__atlassian__getJiraIssue mcp__atlassian__getTransitionsForJiraIssue
effort: high
---

# PR → Testing

The handover step: confirm the change actually satisfies the ticket, then give QA something they can test from without reading the diff.

This skill **writes to JIRA** — it transitions the ticket and overwrites a comment. Both are visible to the whole team, so Step 5 stops for your confirmation first. With `--dry-run`, everything up to Step 4 runs and nothing is written.

## Context

- Branch: !`git branch --show-current`
- PR for this branch: !`gh pr view --json number,title,url,state,isDraft,mergeable,additions,deletions,changedFiles 2>/dev/null || echo "no PR found for this branch"`
- Commits vs main: !`git log main..HEAD --oneline`
- Diffstat vs main: !`git diff main...HEAD --stat`

## Step 1 — resolve the ticket and the PR

Ticket key: an explicit key in `$ARGUMENTS` first, otherwise read it out of the branch name above (e.g. `dev-508-handle-ai-prompt-errors` → `DEV-508`; uppercase it). If there's no key at all, stop and ask — this skill can't guess which ticket to move.

Fetch the ticket with `mcp__atlassian__getJiraIssue`:

- `cloudId`: `860200a1-cafe-42f3-bb94-55738316c154`
- `issueIdOrKey`: the key
- `responseContentFormat`: `markdown`
- `fields`: `["summary", "description", "status", "issuetype", "priority", "assignee", "comment", "issuelinks", "parent", "labels"]`

Keep the ticket's `# What` / `# Why` / `# AC` sections (this team also writes them as `### WHAT` / `### AC` — match either) and the current `status`.

Then get the PR: use the context above, or `gh pr list --head <branch>` if that came back empty. Read the real change with `gh pr diff` (or `git diff main...HEAD` when there's no PR yet). Note the PR state — say so if it's a draft, unmergeable, or has failing checks, since none of those are ready for QA.

Stop and say so if the ticket is already in `Testing` or `Done`, or if it's assigned to someone else — then ask whether to continue.

## Step 2 — check the change against the acceptance criteria

Go through the AC **one at a time**. For each, state the verdict and the evidence:

- **Covered** — cite the `file:line` that implements it. A claim without a citation isn't evidence.
- **Partially covered** — what's there, and what's missing.
- **Not covered** — nothing in the diff addresses it.
- **Undecidable from the diff** — needs infrastructure, a config change, a third-party dashboard, or a manual step to confirm. Say which.

Two things this team's tickets do often, both worth calling out explicitly:

- **An AC with an open question in it** (`???`, or two alternatives with no decision). If it was never resolved, it can't be tested — flag it rather than picking an interpretation.
- **An AC that depends on an external system** (an email provider, an auth provider, Slack, an ad provider, an app store). Code alone can't prove those; they need manual verification, and QA has to know that.

Also check the reverse direction: changes in the diff with no basis in the ticket. One line each.

## Step 3 — corner cases worth discussing

Not a code review — `/code-review` already did that. This is about what QA should probe and what the ticket didn't think through. Draw on the actual change, and prefer specifics over categories:

- State the change doesn't handle: empty, absent, duplicate, concurrent, already-deleted, partially-migrated.
- Failure and partial-failure paths — especially anything that writes to more than one system (DB + external API), where one half can succeed. Say what a user is left with.
- Idempotency and retries: what happens if the action runs twice.
- Data that already exists in production and predates this change.
- Permissions and multi-user cases: another user's data, a logged-out user, an admin.
- Anything irreversible (deletions, migrations) — call out that it needs verifying on a copy first.
- Locale and i18n if user-facing text or routes changed and the product is multi-language.

## Step 4 — draft the handover, then show it

Locate the automation comment in the ticket's comments: authored by **`Automation for Jira`**, body starting with `Testing should be performed here:`. Remember its `id`.

Draft the replacement body. **Two rules, and the first one is absolute:**

> **Reproduce everything from the start of the existing body up to (but not including) the line `What was implemented/changed:` exactly as it is — byte for byte.** That segment holds `Testing should be performed here:` and whatever environment URL, namespace, or note the automation or a teammate put under it. Do not fill it in, reword it, re-space it, or drop it, even when it looks empty. It is not yours to write.

Then fill in the five remaining sections, keeping each heading on its own line exactly as spelled:

- **`What was implemented/changed:`** — what a *tester* now sees differently, in plain language. Not a file list; the diffstat is already on the PR. Mention the PR link and, if the change is behind a feature flag or config toggle, name it and say what state it needs to be in.
- **`What should be tested:`** — the AC as testable statements, plus the corner cases from Step 3 that are worth a QA pass. Ordered by risk, highest first.
- **`Simple use case/how to test:`** — a numbered walkthrough someone unfamiliar with the code can follow: preconditions and test-account needs, the steps, and the expected result at each. Include how to verify anything not visible in the UI (which table to check, which log line, which external dashboard). If a case can only be checked with a specific data shape, say how to create it.
- **`Places that could be affected by changes:`** — the real blast radius, derived rather than guessed: `Grep` for consumers of the functions, components, and API fields the diff touched, and name the modules and user-facing surfaces that pull them in. Flag it prominently if the diff touches a shared or core module consumed everywhere (root `CLAUDE.md` names them). Mention every consuming frontend when a shared component changed.
- **`Other suggestions/notes/proposals:`** — unresolved AC questions, anything deferred, follow-up tickets worth filing, monitoring worth watching after release, and any risk QA should know about. Say so plainly if there's nothing.

Adding a section beyond these is fine when it genuinely helps (a rollback note, a data-migration caveat) — append it at the end rather than reshuffling the template.

**This repo is a library with no environment.** Testing it means linting a consumer with the change. Fill the sections accordingly:

- `What was implemented/changed:` say which rules or file types behave differently in consumers' lint, the version label, and whether the change is released yet. A merged PR only bumps `version`; npm gets it once someone creates the GitHub release (root `CLAUDE.md` → Versioning and releases).
- `Simple use case/how to test:` before the release, install the branch in a consumer: `pnpm add -D github:omnicalculator/omnicalculator-eslint-config#<branch>`. After the release, install the new version. Then run the consumer's lint and list the snippets that should now pass or fail, with the expected message. Finish by reverting the consumer's `package.json` and lockfile if it was only a test.
- `Places that could be affected by changes:` name consumers and file types, not this repo's files. The `omnicalculator` monorepo pins an exact version and deep-imports `configs/mainConfig/noRestrictedImportsRule.cjs`. Satellite projects use caret ranges (`^3.0.1`, a few still `^2.4.0`) and pick up `minor`/`patch` releases within their major on their next update. Name the file types the changed config objects match (`.tsx`, tests, `e2e-cypress/`, workers, `.d.ts`).

Then **show the user**: the AC verdict table, the drafted comment in full, the transition about to be applied, and the comment id about to be overwritten. Ask for confirmation. Stop here if `--dry-run` was passed.

## Step 5 — transition, then write the comment

Only after the user confirms.

1. **Transition.** Call `mcp__atlassian__getTransitionsForJiraIssue` for the ticket and find the transition whose `to.name` is `Testing` — in the `DEV` workflow this is id `31`, and it's global, so it's reachable from any status. Look it up rather than assuming; the workflow can change. Apply it with `mcp__atlassian__transitionJiraIssue`.

2. **Re-fetch the comments.** The automation posts its template *in response* to the transition, so the comment may not have existed in Step 4, or a fresh one may now be there. Re-read `comment` from the ticket and pick the newest `Automation for Jira` comment matching the template. Re-apply the verbatim-preservation rule to whatever body you now have — do not reuse a copy from before the transition.

3. **Update it in place.** `mcp__atlassian__addCommentToJiraIssue` with `commentId` set to that comment's id, `contentFormat: "markdown"`, and the body from Step 4. Passing `commentId` updates the existing comment; omitting it would post a duplicate, which is the thing to avoid.

If the automation comment still isn't there on the second read, don't invent one: report that the automation didn't fire, and offer to post the handover as a new comment instead.

## Step 6 — report

```
DEV-123 "<summary>"  ·  Accepted → Testing ✅
PR #3801 (mergeable, checks green)

## AC coverage
✅ <criterion> — src/services/Foo.ts:42
⚠️  <criterion> — partially: <what's missing>
❌ <criterion> — not addressed in this diff
❓ <criterion> — needs manual verification (external system)

## Flagged for discussion
- <corner case or unresolved AC question>

## JIRA
Comment 41812 updated (handover sections filled; "Testing should be performed here:" left untouched)
<ticket URL>
```

If any AC is ❌ or an open question is unresolved, say plainly that the ticket may not be ready for QA and let the user decide — don't withhold the transition you were asked to make, but don't paper over the gap either.
