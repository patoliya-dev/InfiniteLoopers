# InfiniteLoopers (AIthon 2026)

An AI development workspace that turns a Jira ticket into tested, committed code with Claude Code and OpenSpec.

## The ticket decides
No app, stack, database, Jira site or repo is built into the agents. The ticket sets them. What it leaves open, the analyst proposes and an engineer approves before any code is written.

## Workflow
Jira ticket → analysis → specification → **human approval** → development → testing → review → commit → pull request → Jira comment

Run it in Claude Code with `/build-ticket <TICKET-ID>`.

| Part | Job | Model |
|---|---|---|
| `build-ticket` skill | Runs the steps in order | session model |
| `analyst` | Reads Jira, writes the OpenSpec change | Sonnet |
| `developer` | Implements one stage | Sonnet |
| `tester` | Writes tests for each acceptance criterion | Sonnet |
| `reviewer` | Checks spec match, security, quality | Sonnet |
| `reporter` | Pushes, opens the PR, comments on Jira | Haiku |

### Before, during and after a ticket
| When | What happens | Who |
|---|---|---|
| Once per laptop | `npm install`, `npm run setup`, `npm run doctor`, sign in with `/mcp` | Engineer |
| Before the spec | Checks the workspace, creates the ticket branch and moves the ticket to In Progress | `/build-ticket` |
| Before any code | The spec lists the stack, tools, settings and keys. An engineer approves it | Analyst, engineer |
| Before changing an existing app | Runs its current tests, to know it works | `/build-ticket` |
| During the build | A new app gets its setup files first, then features, tests and review | Agents |
| After the build | Starts the app to prove it runs, pushes, comments on Jira, moves the ticket to Done and shows the run command | `/build-ticket` |

### How the agents work together
Each agent is started by `/build-ticket` with its own context and replies in one fixed format: a status and numbered findings, each with an owner. For example, when the reviewer finds a security problem, that finding goes to the developer, who fixes it. The tests run again and the reviewer checks the fix. After three failed rounds, the command stops and asks an engineer.

Every handoff is recorded in `handoffs.md` next to the ticket's spec. The developer updates the app's README in the same change, and the reviewer checks it against the code.

### Safety hooks
Instructions can be missed, so `scripts/guard.mjs` enforces the main rules on every agent, without using model tokens:
- **No code before approval.** Only an engineer's own reply with the ticket ID, `approve PROJ-123`, unlocks app code. A plain "yes" does not. App files changed by a hidden route are reported right after the command. If the spec changes later, it needs approval again.
- **No failing commits.** Claude's commits run the changed app's tests first and are blocked if they fail.
- **No dangerous commands:** admin rights, force pushes, pushes to `main`, deleting files outside the repo, discarding uncommitted work and reading `.env` files are blocked.
- **No commits on `main`**, and agents cannot merge pull requests. On a ticket branch the message must start with the ticket ID.

### Permissions
`.claude/settings.json` lets agents edit files here, run commands and use the four MCP servers without asking each time, so a ticket runs from start to finish. It takes effect once you trust the folder in Claude Code. This means commands run on your computer unattended: the hooks block the known dangerous ones, not every possible one.

It still stops for an unclear ticket, spec approval, a missing tool or key, or repeated failures.

## Setup
Needs Node.js 22.20+, Git and Claude Code. Google Chrome is only needed for tickets with a UI. Anything else an app needs is listed in its spec before it is built.

```bash
npm install
npm run setup    # asks for missing keys and saves them in .env (ignored by Git)
npm run doctor   # checks the setup
```

In Claude Code, run `/mcp`, approve the servers in `.mcp.json` and sign in to `atlassian` with your own account. The Jira site is found from the ticket ID, so nothing is hard-coded.

If an app needs its own settings, `/build-ticket` names them and you add them with `npm run setup -- projects/<app>`. Keys are never typed into the chat.

Without a GitHub token everything still runs, except that no pull request is opened.

| MCP server | Used by | For |
|---|---|---|
| `atlassian` | analyst, reporter | Read tickets, comment, update status, sub-tasks |
| `github` | reporter | Pull requests |
| `context7` | developer | Current library docs |
| `playwright` | tester | Checking the UI in a browser |

## Todo app: run, test and build a ticket
For judges and their agents. Run every command from the repo root. The app needs Node.js 22.20+ and no keys.

### Start the app
```bash
projects/todo-api/start.sh               # installs and serves http://localhost:8080
PORT=9000 projects/todo-api/start.sh     # if port 8080 is taken
```

The server stays in the foreground; stop it with Ctrl+C. From a second terminal:

```bash
curl -i -X POST http://localhost:8080/todos -d '{"title": "Prepare demo", "priority": "HIGH"}'
curl -i 'http://localhost:8080/todos?priority=high&sort=dueDate&limit=10'
```

### Run the test cases
The tests start their own servers on free ports with temporary databases, so the app does not need to be running.

```bash
# All tests (installs first, exits non-zero on failure)
projects/todo-api/test.sh

# Only IL-5: search, filters, sorting and pagination
(cd projects/todo-api && node --test test/todos-list.test.js test/acceptance-il5.test.js)

# Only IL-3: categories, todos and subtasks
(cd projects/todo-api && node --test test/categories.test.js test/todos.test.js test/subtasks.test.js test/acceptance-stage*.test.js)
```

### Build a ticket
Do the [Setup](#setup) steps once, then in Claude Code run:

```
/build-ticket IL-5
```

When it shows the spec, reply `approve IL-5`. Nothing is coded before that. This needs access to the Jira site that holds the ticket. A ticket that is already built is not built again.

The full API is in [the app's README](projects/todo-api/README.md).

## Apps
Each app is created by a ticket, in the stack that ticket calls for. Every app has the same two commands.

| App | Stack | Install and start | Test |
|---|---|---|---|
| [`todo-api`](projects/todo-api/README.md) | Node.js, SQLite | `projects/todo-api/start.sh` | `projects/todo-api/test.sh` |

## How token use stays low
- Jira is read once per ticket and saved next to the spec.
- Agents get file paths, not contents, and reply briefly.
- Jira and PR chores run on a smaller model.
- Setup checks and test runs are plain scripts.

## Skills used
| Skill | Source |
|---|---|
| `build-ticket`, `coding-standards` | Written for this repo |
| `openspec`, `openspec-*` | Installed by OpenSpec into `.agents/skills/`, linked from `.claude/skills/` |

## Key prompts
The prompts that drive the workflow are `CLAUDE.md`, `.claude/agents/*.md` and `.claude/skills/build-ticket/SKILL.md`.

## Practice tickets
| Ticket | Spec, commits and test results |
|---|---|
| IL-3: base todo API | [Spec](openspec/changes/archive/2026-12-26-il-3-base-todo-api/); commits `bfa8e29`, `ed0fd12`, `1bfc774`, `553a0c2` |
| IL-5: search, filters, sorting, pages | [Spec](openspec/changes/archive/2026-12-26-il-5-todo-list-query/); commits `1af6bb9`, `2537211`; 71 of 71 tests passed |

## Manual edits
To be confirmed by the team before submission.

## Layout
```
.claude/             agents and skills
openspec/            specs and one change per ticket
projects/<app>/      one folder per app, created by a ticket
scripts/             setup check, key setup, MCP sign-in headers
```
