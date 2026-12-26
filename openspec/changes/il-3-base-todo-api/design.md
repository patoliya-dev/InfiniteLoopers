# Design

## Context

Empty `projects/`. The workspace requires Node >=22.20; Node 24 and npm are installed. pip, Java, Go and Docker are not.

## Goals / Non-Goals

**Goals:** the smallest app meeting IL-3, with transport, rules and storage in separate layers.

**Non-Goals:** see the ticket's OUT OF SCOPE.

## Decisions

- **Stack: JavaScript on Node >=22.20 with `node:http`, `node:sqlite` and `node:test`, no dependencies.** The ticket leaves the stack to the team and names none. Already installed, and SQLite needs no server. Alternatives: Express plus `better-sqlite3` (native build, no real saving); Python (no pip here).
- **App folder `projects/todo-api/`.** `src/server.js` (start), `src/http.js` (routing, body, errors), `src/validate.js`, `src/categories.js`, `src/todos.js`, `src/subtasks.js` (rules), `src/db.js` (schema, queries).
- **Ids:** SQLite AUTOINCREMENT integers, sent as strings as in the example; never reused.
- **Integrity:** parameterised queries, foreign keys on (subtasks cascade), a unique key on the lower-cased category name, transactions for multi-step writes.
- **Tests:** start the real server on a free port with a temporary `DB_PATH` and call it over HTTP.

## Settings

| Name | Purpose | Where to get it | Required |
|---|---|---|---|
| `PORT` | Port to listen on, default 8080 | Choose any free port | Optional |
| `DB_PATH` | SQLite file, default `data/todos.db` in the app folder | Choose any writable path | Optional |

No keys or secrets.

## Assumptions (please check at approval)

- Leading and trailing spaces are trimmed from titles and names before length, uniqueness and storage.
- Length is counted in Unicode characters. Category names and descriptions have no ticket limit; request bodies are capped at 1 MB (over it: `Invalid request body`).
- Name comparison ignores case, including non-English letters.
- Subtask titles follow the todo title rules.
- A wrong type with no listed message (`description`, `done`), or a body that is not a JSON object, gives 400 `Invalid request body`.
- `status`, `priority` or `title` sent as null is invalid; on create, null for `description`, `dueDate`, `categoryId` means unset.
- With several bad fields, the first of title, description, status, priority, dueDate, categoryId is reported.
- Unknown fields are ignored, including `id`, timestamps and `subtasks` on POST/PATCH /todos (subtasks are added only through their endpoints).
- Past due dates are allowed.
- Timestamps have whole seconds as in the example, so two changes within one second show the same `updatedAt`.
- Any accepted PATCH, even `{}`, and any subtask add, change or delete updates the todo's `updatedAt`.
- On a DONE todo, renaming or deleting a subtask, or sending `done: true`, is allowed.
- Unknown routes give 404 `Not found`; unexpected failures give 500 `Internal server error` (neither is in the ticket).

## Risks / Trade-offs

- [`node:sqlite` prints an experimental warning on Node 22] → harmless; no action.
- [`updatedAt` has second precision] → the AC3 test waits over one second before patching.
