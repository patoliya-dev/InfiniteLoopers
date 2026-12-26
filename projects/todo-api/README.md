# Todo API

A JSON REST API for todos with categories and subtasks.

## Run
Needs Node.js 22.20+.

```bash
./start.sh   # installs and starts on port 8080
./test.sh    # installs and runs all tests
```

To run one test file, from this folder:

```bash
node --test test/todos-list.test.js
```

To build or extend this app from a ticket, see [the repo README](../../README.md#todo-app-run-test-and-build-a-ticket).

## Settings
Optional. Set them in the environment or in `.env` (see `.env.example`).

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | Port to listen on |
| `DB_PATH` | `data/todos.db` | SQLite file; a relative path starts at the app folder |

Data is kept in this file across restarts.

## API
Every error is `{"error": "<message>"}`. A body must be a JSON object of at most 1 MB. Unknown fields are ignored.

| Status | Message | When |
|---|---|---|
| 400 | `Invalid request body` | The body is not a JSON object, or is over 1 MB |
| 404 | `Not found` | Unknown path or method |
| 500 | `Internal server error` | Unexpected failure |

### POST /categories
`name` is required. Spaces around it are trimmed, and it must be unique, not case-sensitive.

```bash
curl -i -X POST http://localhost:8080/categories -d '{"name": "Work"}'
# 201 {"id":"1","name":"Work"}
```

Errors: 400 `Category name is required`, 409 `Category already exists`.

### GET /categories
All categories in the order they were created.

```bash
curl -i http://localhost:8080/categories
# 200 {"data":[{"id":"1","name":"Work"}]}
```

### DELETE /categories/{id}

```bash
curl -i -X DELETE http://localhost:8080/categories/1
# 204
```

Errors: 404 `Category not found`, 409 `Category is in use` (a todo has this `categoryId`).

### Todo fields

| Field | Rules | If not sent on create |
|---|---|---|
| `title` | Required, 1 to 100 characters after trimming spaces | Error |
| `description` | Text or `null` | `null` |
| `status` | `TODO`, `IN_PROGRESS` or `DONE` | `TODO` |
| `priority` | `LOW`, `MEDIUM` or `HIGH` | `MEDIUM` |
| `dueDate` | A real date as `YYYY-MM-DD`, or `null`; past dates are allowed | `null` |
| `categoryId` | The id of an existing category, as text, or `null` | `null` |

The app sets `id`, `createdAt`, `updatedAt` (UTC, whole seconds) and `subtasks`, a list of `{"id", "title", "done"}` changed only through the subtask endpoints.

Field errors (400), reporting the first bad field in the order above:

| Message | When |
|---|---|
| `Title is required` | `title` is missing on create, `null`, not text or blank |
| `Title must be 100 characters or less` | `title` is too long |
| `Invalid request body` | `description` is not text or `null` |
| `Invalid status. Allowed values: TODO, IN_PROGRESS, DONE` | Any other `status`, including `null` |
| `Invalid priority. Allowed values: LOW, MEDIUM, HIGH` | Any other `priority`, including `null` |
| `Invalid due date. Use YYYY-MM-DD` | Wrong format or a day that does not exist |
| `Category does not exist` | No category has this `categoryId` |

### POST /todos

```bash
curl -i -X POST http://localhost:8080/todos -d '{"title": "Prepare demo", "priority": "HIGH", "dueDate": "2026-12-31"}'
# 201 {"id":"1","title":"Prepare demo","description":null,"status":"TODO","priority":"HIGH","dueDate":"2026-12-31","categoryId":null,"subtasks":[],"createdAt":"2026-12-26T05:00:00Z","updatedAt":"2026-12-26T05:00:00Z"}
```

Errors: 400 field errors.

### GET /todos
One page of the todos that match every filter sent, with `total` counting all matches. All parameters are optional.

| Parameter | Values | Default |
|---|---|---|
| `status` | `TODO`, `IN_PROGRESS` or `DONE`, any case | All |
| `priority` | `LOW`, `MEDIUM` or `HIGH`, any case | All |
| `categoryId` | A category id; an unknown one matches nothing | All |
| `search` | Text found in the title or description, any case; `%` and `_` are plain characters | All |
| `overdue` | `true`: due before today (UTC) and not `DONE`; `false`: no effect | `false` |
| `sort` | `createdAt`, `dueDate` or `priority` (`LOW`, `MEDIUM`, `HIGH` in `asc` order) | `createdAt` |
| `order` | `asc` or `desc` | `asc` |
| `page` | A whole number from 1; past the last page `data` is empty | `1` |
| `limit` | A whole number from 1 to 100 | `20` |

Todos without a due date come last when sorting by `dueDate`, in both orders. Todos with the same due date or priority stay in the order they were created. A repeated parameter uses its first value, and unknown ones are ignored.

```bash
curl -i 'http://localhost:8080/todos?status=TODO&priority=HIGH&sort=dueDate&page=1&limit=10'
# 200 {"data":[{"id":"1","title":"Prepare demo",...}],"total":1,"page":1,"limit":10}
```

Errors (400), reporting the first bad parameter in this order:

| Message | When |
|---|---|
| `Invalid status. Allowed values: TODO, IN_PROGRESS, DONE` | Any other `status` |
| `Invalid priority. Allowed values: LOW, MEDIUM, HIGH` | Any other `priority` |
| `Invalid overdue. Allowed values: true, false` | Any other `overdue` |
| `Invalid sort. Allowed values: createdAt, dueDate, priority` | Any other `sort` |
| `Invalid order. Allowed values: asc, desc` | Any other `order` |
| `Invalid page. Use a number from 1` | `page` is not a whole number from 1 to 9007199254740991 |
| `Invalid limit. Use a number from 1 to 100` | `limit` is not a whole number from 1 to 100 |

### GET /todos/{id}

```bash
curl -i http://localhost:8080/todos/1
# 200 {"id":"1","title":"Prepare demo",...}
```

Errors: 404 `Todo not found`.

### PATCH /todos/{id}
Changes only the fields sent and sets `updatedAt`, even for `{}`. `null` clears `description`, `dueDate` or `categoryId`.

```bash
curl -i -X PATCH http://localhost:8080/todos/1 -d '{"status": "IN_PROGRESS", "dueDate": null}'
# 200 {"id":"1","title":"Prepare demo",...,"status":"IN_PROGRESS",...,"dueDate":null,...}
```

Errors: 404 `Todo not found`, 400 field errors, 409 `Complete all subtasks first` (`status` set to `DONE` while a subtask is not done).

### DELETE /todos/{id}
Also deletes the todo's subtasks.

```bash
curl -i -X DELETE http://localhost:8080/todos/1
# 204
```

Errors: 404 `Todo not found`.

### Subtasks
`title` follows the todo title rules. `done` is `true` or `false`, and starts as `false`. Every subtask change sets the todo's `updatedAt`.

A `DONE` todo cannot get a new subtask or have a subtask set to `done: false`; move it out of `DONE` first. Renaming or deleting its subtasks is allowed.

### POST /todos/{id}/subtasks

```bash
curl -i -X POST http://localhost:8080/todos/1/subtasks -d '{"title": "Slides"}'
# 201 {"id":"1","title":"Prepare demo",...,"subtasks":[{"id":"1","title":"Slides","done":false}],...}
```

Errors: 404 `Todo not found`, 400 `Title is required` or `Title must be 100 characters or less`, 409 `Todo is already done`.

### PATCH /todos/{id}/subtasks/{subtaskId}
Changes `title` and/or `done`, only as sent.

```bash
curl -i -X PATCH http://localhost:8080/todos/1/subtasks/1 -d '{"done": true}'
# 200 {"id":"1","title":"Prepare demo",...,"subtasks":[{"id":"1","title":"Slides","done":true}],...}
```

Errors: 404 `Todo not found` or `Subtask not found`, 400 title errors or `Invalid request body` (`done` is not `true` or `false`), 409 `Todo is already done`.

### DELETE /todos/{id}/subtasks/{subtaskId}

```bash
curl -i -X DELETE http://localhost:8080/todos/1/subtasks/1
# 204
```

Errors: 404 `Todo not found` or `Subtask not found`.
