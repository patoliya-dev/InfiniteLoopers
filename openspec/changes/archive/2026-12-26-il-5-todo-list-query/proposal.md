## Why

`GET /todos` returns every todo in creation order, so users cannot find what needs attention (IL-5).

## What Changes

- `GET /todos` takes `status`, `priority`, `categoryId`, `search`, `overdue`, `sort`, `order`, `page` and `limit`.
- The response gains `page` and `limit`; `total` counts all matches.
- **BREAKING**: without parameters `GET /todos` now returns the first 20 todos, not all of them.
- Invalid values get 400 with the ticket's messages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `todos`: the list gains filters, search, sorting and pagination.

## Impact

`projects/todo-api/`: `src/http.js`, `src/validate.js`, `src/todos.js`, `src/db.js`, tests, README, CLAUDE.md. No new dependencies, settings or schema change.
