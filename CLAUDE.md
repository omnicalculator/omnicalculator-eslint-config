# omnicalculator-eslint-config

The shared ESLint 10 flat config for Omni Calculator, published to npm as `omnicalculator-eslint-config`. The `omnicalculator` monorepo and the satellite projects install it as a dev dependency, so every change here ends up in every Omni repo's lint. The GitHub repo and the npm package are both **public**.

## Quick start

- Node `^26.14.0` and pnpm `^10.15.0` (`engines` in `package.json`; the workflows read Node from there). pnpm is pinned through `packageManager`. There's no `.nvmrc`
- Install: `pnpm install`
- Lint: `pnpm lint` (`eslint '**/*.{js,cjs}'`, using this repo's own config through `eslint.config.cjs`). It's the only code check in CI (`.github/workflows/lint.yml`)
- There's no build, no typecheck and no test suite. The published files are the source
- Releasing: merge a PR that has a version label → CI bumps `version` and tags `main` → a person creates a GitHub release for that tag → CI publishes to npm (see **Versioning and releases**)

## Tech stack

- ESLint 10 flat config, written in CommonJS (`.cjs`). `eslint` is a peer dependency (`^10.0.0`)
- Legacy eslintrc-style presets load through `FlatCompat` + `fixupConfigRules` (`configs/baseConfigs.cjs`): `eslint:recommended`, `react/recommended`, `@typescript-eslint/recommended`, `prettier/recommended`, `import/typescript`, `testing-library/react`. `FlatCompat` needs `@eslint/eslintrc` 3.3.7 or later: older versions reject the `name` key in `@eslint/js` 10's recommended config
- Plugins registered in `configs/mainConfig/plugins.cjs`. Plugins that call context methods ESLint 10 removed (`context.getSourceCode()` and friends) are wrapped with `fixupPluginRules`, e.g. `typescript-sort-keys` (last released for ESLint 8). Main versions: typescript-eslint 8, react 7, react-hooks 7 (only `rules-of-hooks` and `exhaustive-deps`, no preset), unicorn 55, import 2, testing-library 7, eslint-plugin-prettier 5.2.3 (exact pin), eslint-config-prettier 10
- `eslint-plugin-react` gets a hard-coded `settings.react.version: '18.2.0'` in `mainConfig.cjs`
- One in-house plugin, `omnicalculator`, with one fixable rule: `nullish-utils` (`plugins/eslint-plugin-omnicalculator/`)

## Architecture (where to put what)

```
index.cjs                 package entry (`main`): module.exports = createConfig()
createConfig.cjs          assembles the flat config array. Order matters: a later object overrides an earlier one for the same rule
eslint.config.cjs         this repo's own lint config (same createConfig()); consumers don't use it
configs/baseConfigs.cjs   the legacy presets, through FlatCompat
configs/mainConfig/       the object that applies to every file: plugins, languageOptions, rules.
                          A rule whose options run past one line gets its own <name>Rule.cjs here
configs/*Config*.cjs      per-file-type overrides: .js, .cjs, .ts, .tsx, .d.ts, tests, e2e-cypress, *.worker.ts
consts/common.cjs         OFF / WARN / ERROR
consts/pathPatterns.cjs   global ignores (ESLINT_IGNORED_PATHS) and TEST_FILES_PATTERNS
plugins/eslint-plugin-omnicalculator/   in-house rules, registered as `omnicalculator`
.github/workflows/        lint on PR, version-label check, version bump on merge, publish on release
```

High blast radius: everything ships to every consumer, but these most of all:

- `configs/mainConfig/*`: applies to every file in every consumer
- `consts/pathPatterns.cjs`: decides which files every override and the global ignores match
- `configs/mainConfig/plugins.cjs` and `configs/baseConfigs.cjs`: a missing or broken plugin makes ESLint fail to start in every consumer

## Workflow rules

- `pnpm lint` must pass before commit. Do NOT bypass hooks with `--no-verify`
- Never change `version` in `package.json`, create version tags, or create GitHub releases. CI bumps the version from the PR label, and a person publishes by creating a release. `pnpm version`, `gh release create` and `pnpm publish` are denied in `.claude/settings.json`
- Every PR needs exactly one version label: `major`, `minor` or `patch` (see **Versioning and releases**)
- Anything a published file `require`s must be in `dependencies` or `peerDependencies`. Consumers don't get this repo's `devDependencies`, and with pnpm they can't reach undeclared transitive packages reliably
- Never read or write `.env*` or `*.env` files
- Never read or write the output of scripts that connect to any `.env*` or `*.env` files
- Never commit the lockfile unless an actual dependency changed in this branch

## Code style

- CommonJS only: `.cjs` files with `require` / `module.exports`. Consumers `require()` this package from their own `eslint.config.cjs`
- Severities come from `consts/common.cjs` (`OFF`, `WARN`, `ERROR`), not `0`/`1`/`2` or strings
- In-house rules: type them with JSDoc (`/** @type {import('eslint').Rule.RuleModule} */`), report with `meta.messages` + `messageId`, declare options in `meta.schema`, set `meta.fixable` when you provide a fixer, and use `context.sourceCode`
- Prettier runs through ESLint (`plugin:prettier/recommended`) with `.prettierrc` (single quotes, `trailingComma: es5`, `arrowParens: avoid`). Formatting problems show up in `pnpm lint` as `prettier/prettier` errors
- `pnpm lint` has no `--max-warnings=0`, so warnings don't fail CI. Fix them anyway; don't disable a rule to get rid of one

## Repository etiquette

- Branch names: `<jira-key>-short-desc`. Both `dev-51-node-update` and `THC-563-update-pnpm` styles are in use. `/jira`, `/code-review`, `/pr-prep` and `/pr-to-test` read the key back out of the branch name
- PR titles: `Short imperative summary [JIRA-KEY]`, e.g. `Update required node & pnpm [DEV-51]`. PRs are squash-merged, so the title becomes the commit on `main`
- Commit messages: imperative mood ("Add X", "Fix Y"); include the JIRA key
- Always create NEW commits — do not `--amend` once a branch is pushed/shared
- Confirm before any `git push --force` or `git reset --hard`; both are denied by default

## Versioning and releases

- `check-label.yml` adds `minor` when a PR opens without a version label, and its `Check PR Labels` job fails unless the PR has exactly one of `major`, `minor`, `patch`. On merge, `bump-version.yml` runs `pnpm version <label>` and pushes the version commit and tag to `main`. Publishing is manual: someone creates a GitHub release for that tag, and `publish.yml` lints and runs `pnpm publish`
- Team practice for the label so far:
  - `major`: consumers have to act. Examples: the Prettier upgrade (3.0.0), merging the web-v2 config in, a raised peer range, a removed or renamed file
  - `minor`: a new rule or tightened options (`nullish-utils`, `no-restricted-properties`, `default-case`)
  - `patch`: tooling or CI only, with no change to lint results
- The `omnicalculator` monorepo pins an exact version. Satellite projects use caret ranges (`^3.0.1`, a few still `^2.4.0`), so a `minor` or `patch` release reaches them on their next update. Whatever the label, say in the PR body when code that passed before will now fail

## Verifying changes

There are no automated tests. `pnpm lint` only proves that the config loads and runs on this repo's own `.cjs` files.

- **Resolved config for a path:** `pnpm exec eslint --print-config src/Foo.tsx` (any path under the repo; the file doesn't have to exist). Do this for every override you change. Try a matching path and a path that shouldn't match
- **Lint a snippet without creating a file:** `printf '%s\n' 'if (a == null) {}' | pnpm exec eslint --stdin --stdin-filename src/a.ts`. Add `--fix-dry-run --format json` and read `.[0].output` to see what a fixer produces
- **Try it in a consumer before releasing:** in the consumer repo, `pnpm add -D github:omnicalculator/omnicalculator-eslint-config#<branch>`, run its lint, then revert its `package.json` and lockfile
- If a check fails intermittently, **investigate the cause**. Don't re-run it until it passes

## Gotchas

- **File paths are public API.** README's "Entry points" documents two: the package root and `configs/mainConfig/noRestrictedImportsRule.cjs`. The monorepo requires the second one and reads `[1].paths`. Every other file is documented as internal, but with no `exports` field nothing stops a consumer from requiring it. Renaming or moving a file under `configs/`, `consts/` or `plugins/` is still a `major` change
- **`pnpm lint` only exercises `.js`/`.cjs` files.** The TS, TSX, `.d.ts`, test, e2e and worker overrides never run in CI. A misspelled rule or an unregistered plugin in one of those objects passes CI here and breaks lint in every consumer. Check them with `--print-config` on a path they match
- **The default label is `minor`.** A PR that opens without a version label gets `minor` automatically. Change it when `major` or `patch` fits better. If a PR is merged without exactly one version label anyway (an admin can bypass the check), Bump Version fails and the version isn't bumped
- **Bump Version pushes without `--force`.** It checks out the current tip of `main` (`ref: main`), and runs one at a time (`concurrency: bump-version`). If `main` moved during the run, the push is rejected and the job fails; re-run it. GitHub keeps only one waiting run per group, so a third merge in quick succession cancels the waiting one, which then needs a manual re-run. Merge one PR at a time anyway, and pull `main` after a merge: it gains a version commit
- **Bump Version's push token** is the `ACCOUNT_WITH_FORCE_PUSH_PERMISSION_TOKEN` secret: a GitHub fine-grained token (Contents: Read and write on this repo only). It belongs to an account that is allowed to push to `main` past the PR requirement, in both the "require lint" ruleset and the classic branch protection. If the checkout step fails with `could not read Username for 'https://github.com'`, the token has expired or been revoked
- **The Node version lives in `engines`.** The workflows read it with `node-version-file: package.json`. README's Development section repeats Node and pnpm by hand, so change it together with `engines`. pnpm only warns when Node doesn't match `engines`
- **`.prettierrc` sets `parser: babel-ts` for every file.** Don't run Prettier on Markdown, JSON or YAML here: it would parse them as TypeScript
- **There's no `files` field.** The package is every tracked file except what `.npmignore` excludes, and `.npmignore` replaces `.gitignore` for packing. It excludes `.claude/`, `CLAUDE.md` and `CLAUDE.local.md`, so Claude doesn't load this repo's instructions when it reads the package in a consumer's `node_modules`. Check the contents with `npm pack --dry-run` after adding, moving or removing files
- **`TEST_FILES_PATTERNS` matches every `*.js` and `*.jsx` file**, not only tests, so `generalTestFilesConfig` applies to all of them. `jsFilesConfig` also parses `**/*.js` as ES5 scripts
- **`nullish-utils`** defaults its import path to the monorepo's `@omnicalculator/shared/src/utils`. Other consumers set `utilsImportPath`. Its autofix only runs in files that use ES modules and already have at least one `import`. Otherwise it reports the problem without a fix

## Review routing

| Changed path | Reviewer |
| --- | --- |
| `configs/**`, `consts/**`, `plugins/**`, `createConfig.cjs`, `index.cjs`, dependency changes in `package.json` | `eslint-config-reviewer` |
| Dependency or script changes in `package.json`, `pnpm-lock.yaml`, `.github/workflows/**`, `.npmignore` or anything else that changes what gets published, `plugins/**` (in-house rule code runs on every consumer's machine) | `security-reviewer` |

`eslint.config.cjs`, `.prettierrc`, README, `.claude/` and `CLAUDE.md` have no specialist. `/code-review` reviews them itself against this file.

## When asked to do non-trivial work

1. Read the relevant directory's `CLAUDE.md` if one exists
2. Search for existing patterns before introducing new abstractions: look at how a similar rule or override is already set up
3. Use plan mode (`Esc` then plan) when the change reorders `createConfig.cjs`, touches `consts/pathPatterns.cjs`, upgrades a plugin's major version, or moves files
4. For broad codebase exploration that would read many files, delegate to a subagent ("use a subagent to find …") so the main context stays clean
5. You can use a web search for complex tasks, and research up-to-date docs/resources before answering. Check a plugin's docs for the installed major version before changing its rules
6. Suggest changes in Claude-related files if you see outdated data or if the current state of the repository changes dependencies or general rules/structure

## Available skills

Type `/` in Claude Code to discover:

- `/jira [KEY]`: pull ticket context before implementing (defaults to the key in the branch name)
- `/code-review`: reviews the current branch's diff. Pulls the JIRA ticket from the branch name, routes the diff to the specialist reviewers that own the changed paths (see **Review routing**), adversarially verifies every finding, and says which version label the change needs. Read-only
- `/pr-prep`: pre-PR gauntlet: JIRA key check, `pnpm lint`, the overrides CI doesn't exercise, package contents, version label, PR title/body draft
- `/pr-to-test`: hand a ticket to QA: checks the PR against the AC, moves the ticket to Testing, and fills in the automation-posted handover comment. **Writes to JIRA** and confirms before it does. `--dry-run` to preview

## Personal overrides & extension

- `CLAUDE.local.md` (gitignored) — your personal notes for this checkout
- `.claude/settings.local.json` (gitignored) — per-developer permission overrides
- Per-directory conventions live in `<dir>/CLAUDE.md`
- Reusable workflows live in `.claude/skills/<name>/SKILL.md`
- Specialized reviewers live in `.claude/agents/<name>.md`
- **`.claude/README.md` explains the permission model** — which commands are auto-approved, why reviews are read-only, and which paths are write-denied. Read it before adding a permission rule
