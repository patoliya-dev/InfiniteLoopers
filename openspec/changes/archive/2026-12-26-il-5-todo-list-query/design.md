## Context

Existing `projects/todo-api/`. `GET /todos` reads all rows; `src/http.js` currently discards the query string.

## Goals / Non-Goals

**Goals:** IL-5 on `GET /todos` only.

**Non-Goals:** see the ticket's OUT OF SCOPE.

## Decisions

- **Stack:** unchanged (the app's own): JavaScript on Node >=22.20, `node:http`, `node:sqlite`, `node:test`, no dependencies.
- `src/http.js` passes the query to route handlers as `URLSearchParams`; `src/validate.js` validates it.
- Filtering, sorting and paging run in SQL in `src/db.js`: values as parameters, `ORDER BY` picked from a fixed list.
- Search uses a registered SQLite function that lower-cases in JavaScript (SQLite's own folds only ASCII) with `instr`, so `%` and `_` are plain characters.
- Creation order is id order, because `createdAt` has only whole seconds.

## Settings

None new. `PORT` and `DB_PATH` stay optional. No keys or secrets.

## Assumptions (please check at approval)

- Existing tests that expect only `{data, total}`, or that query parameters are ignored (`?status=DONE&limit=1` in `test/acceptance-stage2.test.js`), are updated to the ticket's behaviour; AC8 "all existing tests pass" means after that update.
- Priority ties stay in creation order in both orders, like due date ties.
- `sort=createdAt&order=desc` is newest first.
- `overdue`, `sort`, `order` and parameter names are case-sensitive.
- An empty `status`, `priority`, `overdue`, `sort`, `order`, `page` or `limit` is invalid (400).
- An empty `search` filters nothing; spaces in it are not trimmed.
- An empty or badly formed `categoryId` counts as unknown: 200 and an empty list.
- `page` and `limit` take plain digits without a leading zero; a `page` above 9007199254740991 is invalid.
- A repeated parameter uses its first value; unknown parameters are ignored.
- With several invalid values, the first in the order of AC6's messages is reported.

## Risks / Trade-offs

- Clients that relied on getting every todo now get 20 per page (required by the ticket).
