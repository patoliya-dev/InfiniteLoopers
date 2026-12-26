# todo-api

JSON REST API for todos with categories and subtasks. Port 8080.

## Stack
JavaScript (ES modules) on Node >=22.20: `node:http`, `node:sqlite`, `node:test`. No dependencies.

## Code map
- Start and settings: `src/server.js`
- Routing, body parsing, error responses: `src/http.js`
- Input validation: `src/validate.js`
- Schema and queries: `src/db.js`
- Categories: `src/categories.js`, `test/categories.test.js`
- Todos, including the rule for moving to DONE: `src/todos.js`, `test/todos.test.js`
- Todo list filters, search, sorting and paging: `listQuery` in `src/validate.js`, the queries in `src/db.js`, `test/todos-list.test.js`
- Subtasks and the DONE todo rules: `src/subtasks.js`, `test/subtasks.test.js`
- Stage 1 acceptance (categories, run and test scripts): `test/acceptance-stage1.test.js`
- Stage 2 acceptance (todos): `test/acceptance-stage2.test.js`
- Stage 3 acceptance (subtasks and rules): `test/acceptance-stage3.test.js`
- Shared API behaviour: `test/api.test.js`
- Test server helper: `test/helpers.js`

## Conventions
- A feature exports routes `{ method, path, takesBody, handle }`; `handle` returns `{ status, payload }`.
- Fail with `throw new ApiError(status, message)`. Only `src/http.js` writes responses.
- SQL only in `src/db.js`, always with parameters.
- Ids are integers in the database and strings in JSON.

## Tests
`./test.sh`. Each test starts `src/server.js` with `PORT=0` and a temporary `DB_PATH`, then calls it over HTTP.
