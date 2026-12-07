---
name: jira
description: Pull JIRA ticket context (goal, acceptance criteria, linked docs, blockers) for a ticket key, or for the key in the current branch name. Use before starting work on a ticket so the implementation matches the spec.
disable-model-invocation: true
argument-hint: '[JIRA-KEY]'
allowed-tools: Bash(git branch:*) Bash(git log:*) Read Grep Glob mcp__atlassian__getJiraIssue mcp__atlassian__searchJiraIssuesUsingJql
---

# JIRA context fetch

Load a ticket's context before implementing. This skill reads and summarizes — it does not start the work.

- Requested key: `$ARGUMENTS`
- Current branch: !`git branch --show-current`

## Step 1 — fetch the ticket

Use `$ARGUMENTS` if a key was given, otherwise read the key out of the branch name above (e.g. `dev-508-handle-ai-prompt-errors` → `DEV-508`; uppercase it). If the branch name has no key either, ask which ticket — don't guess.

Call `mcp__atlassian__getJiraIssue` with:

- `cloudId`: `860200a1-cafe-42f3-bb94-55738316c154` (the `omnic.atlassian.net` site — already resolved, don't call `getAccessibleAtlassianResources` first)
- `issueIdOrKey`: the key
- `responseContentFormat`: `markdown`
- `fields`: `["summary", "description", "status", "issuetype", "priority", "labels", "assignee", "reporter", "created", "updated", "resolution", "project", "comment", "issuelinks", "parent"]`

Most engineering tickets are in the `DEV` project (`OmniCalculator Development`); `ENG`, `WWW`, `SEO`, `I18N`, `THC`, and `AB` also show up in branch names.

If the call fails, report the actual reason and stop rather than working from assumptions:

- **Not connected / auth error** — the Atlassian MCP server needs authorizing in an interactive session (`/mcp`). Say so and offer to continue from a pasted ticket body.
- **404 / no permission** — the key may be wrong or the project private. Confirm the key.

## Step 2 — summarize

Under 250 words. This team writes descriptions with `# What`, `# Why`, and `# AC` headings, so pull from those directly when present:

- **Goal** — one sentence describing what success looks like.
- **Acceptance criteria** — the `# AC` bullets, as testable conditions. Copy them faithfully; do not tidy away a criterion you don't understand.
- **Open AC questions** — this team frequently leaves `???` or an undecided option inside the AC list. Call these out explicitly: they are decisions to settle *before* coding, not details to infer.
- **Constraints / out of scope** — anything the ticket defers or excludes.
- **Dependencies** — linked tickets that block this one, with their status.
- **Design references** — Figma, Confluence, Google Docs, and Slack links from the description. Note that Slack and Figma links can't be fetched unless those connectors are authorized.
- **Status and assignee** — flag it if the ticket is already `Done` or assigned to someone else.

## Step 3 — locate the work in the codebase

Name the directories or packages the change most likely touches, and cite one or two real files you've confirmed exist (`Grep`/`Glob` for them — don't guess paths). Note which of them have a `CLAUDE.md` to read first.

Flag it if the work spans more than two packages/modules or touches core logic — root `CLAUDE.md` asks for plan mode in those cases.

## Step 4 — first step and branch

End with:

- `First implementation step: <one specific action>` — e.g. *"Read `src/services/Calculator.ts` to find the existing type, then plan the field addition before editing."*
- A branch name if the current branch has no key: `<JIRA-KEY>-short-desc` per root `CLAUDE.md` (`/code-review`, `/pr-prep` and `/pr-to-test` all read the key back out of the branch name).

Do not begin implementing. Loading context is the whole job here.
