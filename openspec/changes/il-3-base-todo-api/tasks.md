# Tasks

## 1. Stage 1: setup and categories (sub-task: new) - AC1, AC5, AC6, AC7, AC8

- [x] 1.1 Create `projects/todo-api/` setup files per the coding-standards skill (`start.sh`, `test.sh`, `package.json` and lock file, `CLAUDE.md`, `.gitignore`, `.env.example`, `README.md`) and the root README Apps row; verify both scripts run from another directory
- [x] 1.2 Add the server, routing, body parsing, error handling and SQLite storage; verify tests for unknown route and invalid JSON pass
- [x] 1.3 Add create, list and delete categories; verify tests for success, blank name, duplicate name, unknown id and persistence after restart pass
- [x] 1.4 Document the category endpoints and errors in the app README; verify against the running app

## 2. Stage 2: todos (sub-task: new) - AC1, AC2, AC3, AC5, AC6, AC8

- [x] 2.1 Add create, list and read todos with defaults and field validation; verify tests for the ticket example, order, total and each error pass
- [x] 2.2 Add patch and delete todos; verify tests for partial update, clearing with null, `updatedAt` and 404 pass
- [x] 2.3 Block deleting a category in use; verify the 409 test and a todo restart-persistence test pass
- [x] 2.4 Document the todo endpoints and update the code map; verify against the running app

## 3. Stage 3: subtasks and rules (sub-task: new) - AC1, AC4, AC5, AC6, AC8

- [x] 3.1 Add, patch and delete subtasks, deleted with their todo; verify endpoint, validation, 404 and persistence tests pass
- [x] 3.2 Enforce the two subtask status rules; verify tests for both 409 messages and success after leaving DONE pass
- [x] 3.3 Document the subtask endpoints and rules; verify `./test.sh` and `./start.sh` on port 8080 from a fresh clone
