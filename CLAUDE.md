# InfiniteLoopers

An AI workspace that turns a Jira ticket into tested, committed code.
Entry point: `/build-ticket <TICKET-ID>`.

## Layout
- `projects/todo-app/`: the Todo API. All application code and tests go here.
- `openspec/specs/`: how the app behaves today.
- `openspec/changes/`: one change per Jira ticket.
- `.claude/agents/`: analyst, developer, tester, reviewer.

## Stack
Node.js 22, Express, SQLite (`node:sqlite`), `node:test`.
Run from `projects/todo-app/`: `npm start`, `npm test`.

## Rules
- No code before the developer approves the spec.
- The ticket's API contract is exact: paths, fields, status codes, error shapes.
- If a requirement is unclear, comment on the ticket and ask. Do not guess.
- Extend the existing app. Never start a second one.
- Data must survive a restart.
- No secrets or real client data in code, specs or prompts.
- Out of scope: UI, login, deployment.
- Branch: the ticket ID. Commit message: `<TICKET-ID>: <summary>`.
