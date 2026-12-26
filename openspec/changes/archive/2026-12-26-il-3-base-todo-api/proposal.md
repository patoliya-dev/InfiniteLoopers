# Proposal

## Why

IL-3: users need to manage todos with categories, priorities, due dates and subtasks. The repo has no application code yet.

## What Changes

- New app `projects/todo-api/`: a JSON REST API on port 8080 with persistent storage.
- Category, todo and subtask endpoints, field validation, three business rules, and the ticket's exact error messages.
- Setup files, automated tests, and a row in the root README Apps table.
- Out of scope: UI, login, search, filters, pagination, deployment.

## Capabilities

### New Capabilities
- `api-conventions`: error format, request body handling, persistence, install/start/test commands.
- `categories`: create, list and delete categories.
- `todos`: create, list, read, update and delete todos.
- `subtasks`: add, change and delete subtasks, and the rules tying them to todo status.

### Modified Capabilities

None.

## Impact

New folder `projects/todo-api/` and one row in the root `README.md`. No existing code or specs change.

## Acceptance criteria

See `ticket.md`; wording is the ticket's.

- AC1. All category, todo and subtask endpoints work as described.
- AC2. Default values are set when fields are not sent.
- AC3. PATCH changes only the fields sent and updates updatedAt.
- AC4. All three business rules are enforced.
- AC5. Every error returns the listed status code and exact message.
- AC6. Data is still there after the app restarts.
- AC7. From a fresh clone, one command installs and starts the app on port 8080 and one command runs the tests. Both are in the README.
- AC8. Automated tests cover AC1 to AC5 and all pass.
