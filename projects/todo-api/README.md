# Todo API

A JSON REST API for todos with categories and subtasks. Categories are available now.

## Run
Needs Node.js 22.20+.

```bash
./start.sh   # installs and starts on port 8080
./test.sh    # installs and runs all tests
```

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

Errors: 404 `Category not found`.
