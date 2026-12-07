---
name: code-review
description: Multi-perspective review of the current branch's diff, with JIRA ticket context pulled automatically from the branch name. Use when the user asks to "review my changes", before opening a PR, or to catch issues prior to commit. Routes the diff to the specialist reviewers that own the changed paths, adversarially verifies every finding to strip false positives, then reports what survived with severity and a concrete fix.
when_to_use: review my changes, review this branch, self-review, check my diff before a PR, is this ready to merge
argument-hint: '[JIRA-KEY] [--no-jira]'
allowed-tools: Bash(git diff:*) Bash(git log:*) Bash(git status:*) Bash(git show:*) Bash(git branch:*) Bash(git merge-base:*) Bash(git ls-files:*) Bash(gh pr view:*) Read Grep Glob Agent mcp__atlassian__getJiraIssue
effort: high
---

# Code review

A senior-level review of what's changed on this branch. Two things make this useful rather than noisy: the reviewers are **specialists routed by what actually changed**, and every finding is **challenged before you see it**. A review that cries wolf three times gets ignored on the fourth, so dropping weak findings matters more than catching every last one.

## Scope

- Branch: !`git branch --show-current`
- Merge base with `main`: !`git merge-base main HEAD 2>/dev/null || echo "unknown — is main fetched?"`
- Files changed vs `main`: !`git diff main...HEAD --stat`
- Commits on this branch: !`git log main..HEAD --oneline`
- Uncommitted changes: !`git status --short`

**Determine the review scope from the above before doing anything else.** If the diff vs `main` is empty, review the uncommitted changes instead (`git diff` and `git diff --cached`) and say that's what you're doing. If both are empty, reply `No changes to review.` and stop — do not go looking for something to review.

Review only what's in the diff. Pre-existing problems in untouched code are out of scope; a review that grows to 40 comments on a 5-file change is a failed review.

## Step 1 — load the ticket

Skip this step entirely if the arguments contain `--no-jira`.

The ticket key is whichever of these comes first: an explicit key in `$ARGUMENTS`, then the key read out of the branch name above (e.g. `dev-508-handle-ai-prompt-errors` → `DEV-508`; uppercase it). If neither has one, note "no ticket found in branch name" in the final report and continue — a missing ticket is not a reason to skip the review.

With a key, call `mcp__atlassian__getJiraIssue`:

- `cloudId`: `860200a1-cafe-42f3-bb94-55738316c154` (the `omnic.atlassian.net` site — no need to look it up)
- `issueIdOrKey`: the key
- `responseContentFormat`: `markdown`
- `fields`: `["summary", "description", "status", "issuetype", "priority", "labels", "assignee", "comment", "issuelinks", "parent"]`

If the call fails or returns nothing — bad key, no access, MCP not connected — say so in one line and review without ticket context. Do not stall waiting for authorization.

### Build the ticket brief

Distil the ticket into the block below. Every reviewer gets this **verbatim** in Step 3, and Step 5 checks the diff against it, so write it once and reuse it — don't re-summarize per reviewer.

This team writes descriptions with `# What` / `# Why` / `# AC` headings (sometimes `### WHAT` / `### WHY` / `### AC`, or `# HOW`) — match either casing.

```
TICKET: <KEY> — "<summary>"  [<issuetype>, priority <priority>, status <status>]
GOAL (What): <1–2 sentences: the change the ticket asks for>
RATIONALE (Why): <why it matters — verbatim intent, not your paraphrase of the diff>
INTENDED APPROACH (How): <only if the ticket prescribes one; omit if it doesn't>
ACCEPTANCE CRITERIA:
  1. <criterion, copied faithfully>
  2. …
OPEN QUESTIONS IN THE TICKET: <any "???" or undecided alternative — or "none">
OUT OF SCOPE / DEFERRED: <what the ticket explicitly excludes — or "not stated">
DECISIONS IN COMMENTS: <any decision, constraint, or scope change agreed in the comments that contradicts or narrows the description — or "none">
RELATED: <linked/blocking tickets with status, parent epic — or "none">
```

Two rules while distilling:

- **Copy the AC faithfully**, including a criterion you don't understand or think is a bad idea. Tidying it away hides exactly what Step 5 needs to check.
- **Read the comments.** On this team the real decision is often in a comment rather than the description — a narrowed scope, a rejected approach, a "let's do the second option". A reviewer working from a stale description will flag deliberate choices as mistakes.

## Step 2 — route to the specialists

Map the changed paths to reviewers using the **`## Review routing`** table in the project's root `CLAUDE.md`. This project has two specialists:

| Changed files | Reviewer |
| --- | --- |
| `configs/**`, `consts/**`, `plugins/**`, `createConfig.cjs`, `index.cjs`, dependency changes in `package.json` | `eslint-config-reviewer` |
| Dependency or script changes in `package.json`, `pnpm-lock.yaml`, `.github/workflows/**`, `.npmignore` or anything else that changes what gets published, `plugins/**` | `security-reviewer` |

Spawn only the reviewers whose paths appear in the diff — an idle reviewer with nothing in its lane produces filler. Always run `security-reviewer` when the diff touches `package.json` dependencies or scripts, a workflow, or `plugins/`, whatever else changed. For paths no specialist owns (`eslint.config.cjs`, `.prettierrc`, README, `.claude/`, `CLAUDE.md`), review them yourself against the root `CLAUDE.md` rather than inventing a lane.

## Step 3 — run the reviewers in parallel

Send **all** reviewer `Agent` calls in a single message so they run concurrently. Each brief must contain:

- The changed files **in that reviewer's lane only** — not the whole stat output.
- The merge base, so they diff against the right commit.
- **The full ticket brief from Step 1, pasted verbatim.** Include every line, not just the AC. A reviewer that knows the change is a GDPR-driven deletion weighs completeness differently than one that thinks it's a refactor, and the `Why` is what tells it which failures actually matter here.
- The relevant `CLAUDE.md` paths: root plus any in the directories the reviewer's files live in.
- The instruction block below, verbatim.

If Step 1 produced no ticket, say so explicitly in the brief — `TICKET: none found; judge the diff on its own merits` — rather than omitting the section. A reviewer that doesn't know whether context is missing or merely absent tends to invent intent.

### The instruction block to include in every reviewer brief

> Read the actual diff with `git diff <merge-base>...HEAD -- <file>` and read the surrounding code before judging. This repo has no test suite, and CI's `pnpm lint` only exercises `.js`/`.cjs` files. So also say how the change can be verified: for a config change, the file path for `pnpm exec eslint --print-config` or the `--stdin` snippet that shows it working; for an in-house rule, the `RuleTester` cases you'd add. Do not report anything you cannot cite as `file:line`.
>
> **Use the ticket brief as intent, not as proof of correctness:**
>
> - Behaviour the ticket explicitly asks for is **not a bug**. Don't flag a deliberate deletion, removal, or behaviour change as an oversight when the AC requires it. This is the single largest source of false positives in ticket-blind review.
> - Something the ticket puts **out of scope or defers is not your finding**. Note it in one line at most.
> - Let the `Why` set your priorities. A legal/GDPR ticket makes *incomplete* data handling the top risk; a performance ticket makes an unmeasured claim the top risk; a bug fix makes "does this actually fix the reported case, including the path that caused it" the top risk.
> - Code in your lane with **no basis in the ticket** deserves *more* scrutiny, not less — unexplained scope is where unreviewed risk hides. Flag it as `S2 consider` unless it's independently broken.
> - Where the ticket has an **open question**, don't resolve it silently. If the diff picks one interpretation, say which, and that it was never agreed.
> - **The ticket never licenses a defect.** A specified approach can still be insecure, wrong, or unperformant. If the AC and correctness disagree, report the problem and say the ticket asks for it — that's a decision for a human, not a reason to stay quiet.

The reviewers are read-only by construction: they hold no editing tools and run under `permissionMode: dontAsk`, so anything outside the read-only allowlist in `.claude/settings.json` is denied instead of prompting you mid-review.

## Step 4 — challenge every finding

Do not report a reviewer's findings directly. For each finding returned, spawn one `review-challenger` — all of them in a single message, in parallel — passing the finding verbatim, the merge base, and **the same ticket brief**. The brief gives the challenger a disqualifier the reviewers can miss: *the ticket asked for this*. A finding that objects to behaviour the AC explicitly requires is refuted on those grounds, and the challenger should say which criterion licensed it.

Then apply the verdicts:

- `refuted` → **drop it.** Do not mention the substance anywhere in the report.
- `confirmed` → keep as-is.
- `needs-modification` → keep the challenger's corrected version, not the original.
- `unproven` → keep, marked `unverified`, and include what evidence would settle it.

Skip this step only when there are no findings at all.

## Step 5 — check the change against the ticket

With ticket context loaded, answer two questions the reviewers can't:

1. **Unmet AC** — which acceptance criteria the diff doesn't appear to satisfy. Cite the AC and say what's missing. This is usually the most valuable output of the whole review.
2. **Scope drift** — changes with no basis in the ticket. Worth one line each, not a lecture; refactoring alongside a fix is normal.

Treat a clearly unmet AC as a blocker.

Then settle the **version label** (`major` / `minor` / `patch`, root `CLAUDE.md` → Versioning and releases). Start from `eslint-config-reviewer`'s `Version label:` line if it ran; otherwise judge it yourself from the diff. If the PR already has a label (`gh pr view --json labels`), compare. A `minor` or `patch` label on a breaking change (a moved or removed file, a raised peer range, a dependency major that changes rules or formatting) is a blocker, because caret-range consumers pick it up on their next update.

## Step 6 — report

Severity is what the reviewers assigned (S0–S3), after the challenger's corrections. Blocking policy:

- **S0 / S1** → blocks the PR.
- **S2** → non-blocking comment.
- **S3** → include only if there are no S0 or S1 findings.
- An unmet AC → blocks.

Group by file, most severe first. Every blocking item needs a `path:line`, one sentence on what's wrong, and the shape of the fix — never just "fix it".

```
## Review summary
<2–4 sentences: what this change does, and the verdict>
<ticket line: DEV-123 "<summary>" — or "no ticket found in branch name">

## 🔴 Blocking (N)
### <path>:<line> — <title>  [S0 | S1]
<what's wrong, one sentence>
**Fix:** <the concrete change>

## 🟡 Non-blocking (N)
<same shape, S2>

## Ticket alignment
- Unmet AC: <criterion → what's missing>   (or "all AC appear satisfied")
- Scope drift: <one line each>              (or "none")

## Version label
<major | minor | patch> — <reason, and what consumers will see> (PR currently: <label | none | no PR yet>)

## Verification
<N findings proposed, M dropped as false positives, K unverified>

## Ready to ship?
<yes / not yet — the specific next action>
```

Keep the report under 600 words; long reports get skimmed and the blockers get missed. Always print the `Verification` line even when nothing was dropped — silently discarding findings makes the review impossible to calibrate over time.

If nothing survived verification, say so directly: `No issues found in this diff.` A clean review reported honestly is worth more than a manufactured nit.
