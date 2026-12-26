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
- `CLAUDE.md`, `.gitignore`, and `.env.example` if it has settings.

Both scripts work from any directory. Agents use them instead of stack-specific commands.

## OpenSpec
The CLI is installed in this repo, not globally. Wherever a skill says `openspec ...`, run `npx --no-install openspec ...` from the repo root.

## Rules
- No code before an engineer approves the spec.
- The ticket's contract is exact: paths, fields, status codes, messages, ports.
- If a requirement is unclear, comment on the ticket and ask. Do not guess.
- Never hard-code a Jira site, project key, login or GitHub repo. Look them up.
- No secrets or real client data in code, specs or prompts. Keys live only in `.env` files. Never read, print or ask for them in chat: `npm run setup -- <folder> --check` lists what is missing, and the engineer runs `npm run setup -- <folder>` in a terminal to add them.
- Branch: the ticket ID, from `main`. PR into `main`, if GitHub is available. Agents never merge it. Commit message: `<TICKET-ID>: <summary>`.

## Token use
- Jira is read once per ticket, into `ticket.md` in the change folder. Everyone else reads that file.
- Ask Jira only for the fields needed.
- Hand agents file paths, not file contents. Agents reply in under 15 lines.
- Search before reading. Read only the files the task touches. Never read dependencies, build output or lock files.
