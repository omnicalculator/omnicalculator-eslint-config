# `.claude/` — Claude Code configuration

Checked in and shared by the team. Personal overrides go in `.claude/settings.local.json` (gitignored) and `CLAUDE.local.md`. None of this ships to npm: `.npmignore` excludes `.claude/` and `CLAUDE*.md`. Otherwise Claude would load them as instructions in consumer repos when it reads the package in `node_modules`.

Adopted from `project-ai-base` (`~/Code/utils/project-ai-base/template`) on 2026-12-07. Not adopted: `backend-reviewer`, `frontend-reviewer` and `numerics-reviewer` (no server, UI or calculation code), `/test-affected` (no test suite), and `/prod-review` (nothing runs in production). Added: `eslint-config-reviewer`, since nearly every change here is a rule or config change. `security-reviewer` is rewritten for supply chain, CI and publishing.

```
.claude/
├── settings.json          permissions, startup hook, status line
├── agents/                specialist reviewers spawned by /code-review
└── skills/                /jira → /code-review → /pr-prep → /pr-to-test
```

Most skills are read-only. One is not, and it stops for confirmation before writing:

| Skill | Writes | Guard |
| --- | --- | --- |
| `/pr-to-test` | Transitions the JIRA ticket to Testing; **overwrites** the automation handover comment | Shows the draft, the transition, and the comment id first; `--dry-run` skips all writes |

## Permission model

Rules in `settings.json` are evaluated **deny → ask → allow**; the first match wins and specificity does not change that order. So a `deny` entry is unconditional — no allow rule can carve an exception out of it.

| Bucket | Contents | Why |
| --- | --- | --- |
| `allow` | Read-only inspection: read-only `git`/`gh` subcommands (including `gh release view/list`), `rg`, `jq`, `pnpm list/why/outdated`, `npm view`, read-only JIRA MCP calls | Nothing here can modify the checkout or the published package, so none of it is worth a prompt |
| `ask` | `pnpm lint`, `pnpm exec eslint`/`prettier`, `npm pack --dry-run`, installs, commits, pushes, PR writes, JIRA writes | Real side effects, or code from the working tree being executed. Cheap to confirm, expensive to get wrong |
| `deny` | The lockfile, `.env*`, `~/.npmrc`, history rewriting, **versioning and releasing** (`pnpm`/`npm version`, `publish`, `unpublish`, `deprecate`, `dist-tag add/rm`, `gh release create/edit/delete`, `gh workflow run`), arbitrary execution | Never wanted, in any session |

`pnpm lint` and `pnpm exec eslint` are `ask`, not `allow`, even though they don't write without `--fix`. They load `eslint.config.cjs` → `createConfig()`: running them executes the branch's code, and that's the code under review.

### Releases are out of reach

A release of this package lands in every Omni repo's lint. Versions are bumped by CI from the PR label, and npm publishing starts when a person creates a GitHub release. So nothing that versions, tags for release, or publishes is available to Claude at all:

| Rule | Blocks |
| --- | --- |
| `Bash(pnpm version:*)`, `Bash(npm version:*)` | Bumping `version` and creating the tag locally. `bump-version.yml` does that after merge |
| `Bash(gh release create:*)` (+ `edit`, `delete`) | Creating a release, which triggers `publish.yml` → `pnpm publish` |
| `Bash(pnpm publish:*)`, `Bash(npm publish:*)`, `npm unpublish`/`deprecate`/`dist-tag add`/`dist-tag rm` | Publishing from a laptop, or changing what consumers resolve |
| `Bash(gh workflow run:*)` | Manually dispatching a workflow that holds the `main` push token or the npm token |
| `Read(~/.npmrc)` | npm auth tokens |

### Reviews are read-only

Three independent mechanisms, no wrapper script:

1. **No editing tools.** Every agent in `agents/` declares `tools: Read, Grep, Glob, Bash`. `Edit`, `Write`, and `NotebookEdit` are absent, so a reviewer cannot modify a file even if it decides to.
2. **`permissionMode: dontAsk`.** Anything not matched by an `allow` rule is auto-**denied** rather than queued for approval. This turns the `allow` list into a hard whitelist for the duration of a review, and it means a parallel review never blocks waiting on a prompt.
3. **Working-directory confinement.** `Read`/`Grep`/`Glob` are scoped to the working directory by default, and `cd` outside it isn't on the allow list — so under `dontAsk` it's denied.

Consequence worth knowing: reviewers **cannot run ESLint**. That's deliberate: it would execute the branch's config. They verify by reading, including the installed plugins under `node_modules/`, and name the `--print-config` or `--stdin` command a human should run. `/pr-prep` runs those checks.

Two limits to be aware of:

- If the parent session is in `bypassPermissions` or `acceptEdits`, that takes precedence and the subagent's `dontAsk` is ignored. Don't run a review from a bypassed session and expect the read-only guarantee to hold.
- `Read`/`Edit` deny rules cover Claude's own file tools and the file commands Claude Code recognises in Bash (`cat`, `sed`, …). They do **not** cover a script that opens files itself. Hence the `deny` entries for `npx`, `pnpm dlx`, `sed -i`, and `tee`. For an OS-enforced boundary, enable the [Bash sandbox](https://code.claude.com/docs/en/sandboxing) in your *user* settings — most `sandbox.*` keys are deliberately ignored from project settings.

### Write-denied paths

| Path | Changes only through |
| --- | --- |
| `pnpm-lock.yaml` | A real dependency change (`pnpm add` / `remove` / `update`) |

This project has no codegen or build output. If either is added, deny its output the same way: directory- and suffix-based rules (`**/generated/**`, `*.gen.ts`), never a name substring that would also match hand-written files.

## Agents

Spawned by `/code-review`, routed by which paths the diff touches (the `## Review routing` table in root `CLAUDE.md`). Each is read-only, reports findings as `path:line` + severity (S0–S3) + confidence + failure scenario + fix, and returns a fixed "nothing found" string rather than padding with nits.

| Agent | Lane |
| --- | --- |
| `eslint-config-reviewer` | Rule and option changes, flat-config ordering and file matching, plugin registration and upgrades, in-house rules and fixers, consumer impact and the version label |
| `security-reviewer` | Supply chain: dependencies and lifecycle scripts, GitHub Actions and their secrets, what gets published, I/O or ReDoS in in-house rule code |
| `review-challenger` | Adversarial verifier — tries to **refute** each finding before you see it |

`review-challenger` is the false-positive filter, and the reason this pipeline is worth more than a single-pass review: a developer who reads three confident wrong comments stops reading the fourth. It only ever removes or corrects findings, never adds them, and ties go to `refuted`.

## Editing this config

- Agent and skill files hot-reload within a few seconds. Creating the **first** file in a new `agents/` or `skills/` directory needs a restart.
- Project-level agent/skill files only take effect after you accept the workspace trust dialog for this folder — the same grant that covers `settings.json`.
- Path rules must be written as `Edit(path)` / `Read(path)`. A `Write(path)`, `Glob(path)`, or `NotebookEdit(path)` rule is accepted but **never consulted**, and warns at startup. `Edit` already covers every file-editing tool.
- Verify a change with `jq . .claude/settings.json` and `/permissions`.
- Don't run Prettier on these files: `.prettierrc` forces the `babel-ts` parser for every file type.
- When the upstream template changes, diff it against these files rather than re-copying. The project-specific edits are in `settings.json`, both reviewer agents, `skills/pr-prep`, the routing, verification and version-label parts of `skills/code-review`, and the library note in `skills/pr-to-test`.
