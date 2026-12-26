# Tasks

## 1. Stage 1: list query on GET /todos (sub-task: none) - AC1 to AC8

- [x] 1.1 Pass the query to handlers and validate the list parameters; verify tests for each 400 message, the edge values and the report order pass
- [x] 1.2 Add the status, priority, categoryId, search and overdue filters; verify tests for each alone, combined, any case, literal `%` and unknown category pass
- [x] 1.3 Add sort and order; verify tests for priority order, undated todos last and ties in both orders pass
- [x] 1.4 Add page and limit and return `{data, total, page, limit}`, updating the existing tests that expect the old behaviour; verify page, past-the-end and default tests and `./test.sh` pass
- [x] 1.5 Update the README `GET /todos` section and the app code map; verify the ticket's example against the running app
