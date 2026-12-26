# InfiniteLoopers

An AI workspace that turns any Jira ticket into tested, committed code and a Jira comment.
Entry point: `/build-ticket <TICKET-ID>`.

## Layout
- `projects/<app>/`: one folder per app. Created by the ticket that first needs it.
- `projects/<app>/CLAUDE.md`: that app's stack, structure and conventions. Read it before touching the app.
- `openspec/specs/`: how the apps behave today.
- `openspec/changes/`: one change per Jira ticket.
- `.claude/agents/`: analyst, developer, tester, reviewer, reporter.

## The ticket decides
- What to build, where, with which stack, storage and tools. Nothing about an app is assumed here.
- Order of authority: the ticket, then the existing app's `CLAUDE.md`, then the simplest choice that fits, shown to the engineer for approval.
- Build only what the ticket asks for. No UI, login or deployment unless it says so.
- An existing app is extended in its own stack. Never start a second app for the same product.

## Every app has
- `start.sh`: installs what is needed and starts the app, from a fresh clone.
- `test.sh`: installs what is needed and runs all tests. Exits non-zero on failure.
- `README.md`: how to run it, its settings and its API or features, kept up to date by every ticket.
- `CLAUDE.md`, `.gitignore`, and `.env.example` if it has settings.

Both scripts work from any directory. Agents use them instead of stack-specific commands.

## Jira status
| When | Move the ticket to |
|---|---|
| Work starts | In progress |
| Every stage is committed, all tests and reviews pass, the branch is pushed and the summary comment is added | Done, sub-tasks first |

- Boards use different names. List the ticket's available transitions and match the status each one leads to, using its category and name. Never assume a name or ID.
- If the ticket is unclear, a stage fails or the push fails, it stays in progress. Never move a ticket backwards or change the workflow itself.
- If a move fails, say so and carry on. It never blocks the work.

## OpenSpec
The CLI is installed in this repo, not globally. Wherever a skill says `openspec ...`, run `npx --no-install openspec ...` from the repo root.

## Handoffs between agents
Every agent starts its reply with this block, then only what its own file asks for:
```
status: PASS | FAIL | QUESTIONS | BLOCKED
findings:
- F1 | owner: developer | type: security | AC3 | path/file:line | what is wrong | what to do
```
- `owner` is who must act: analyst, developer, tester or engineer. `type` is spec, bug, security, quality, test or docs.
- No findings: write `findings: none`. Use `-` for a part that does not apply.
- The owner answers each finding by its number: `F1 fixed`, or `F1 disputed` with a reason.

## Rules
- No code before an engineer approves the spec. Hooks (`scripts/guard.mjs`) block app code without that approval, and commits whose tests fail. If one blocks you, fix the reason. Never work around it.
- The ticket's contract is exact: paths, fields, status codes, messages, ports.
- If a requirement is unclear, comment on the ticket and ask. Do not guess.
- Never hard-code a Jira site, project key, login or GitHub repo. Look them up.
- No secrets or real client data in code, specs or prompts. Keys live only in `.env` files. Never read, print or ask for them in chat: `npm run setup -- <folder> --check` lists what is missing, and the engineer runs `npm run setup -- <folder>` in a terminal to add them.
- Branch: the ticket ID, from `main`. PR into `main`, if GitHub is available. Agents never merge it. Commit message: `<TICKET-ID>: <summary>`.

## Token use
- Jira is read once per ticket, into `ticket.md` in the change folder. Everyone else reads that file.
- Ask Jira only for the fields needed.
- Hand agents file paths, not file contents. Agents reply in under 15 lines.
- Find code in this order, and stop as soon as you have it:
  1. The code map in `projects/<app>/CLAUDE.md`.
  2. File names only: `git grep --untracked -l "<exact name>" -- projects/<app>`. It skips ignored files such as dependencies.
  3. Matching lines in those files: `git grep --untracked -n "<exact name>" -- <file> | head -30`.
  4. Read only the lines around the match. Read a whole file only if it is short or you will change most of it.
- Do not read a file again unless it changed. Never read dependencies, build output or lock files.
- Send long command output through `tail -40`, keeping the command's exit code (`set -o pipefail`).
