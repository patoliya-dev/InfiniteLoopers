# IL-3: Create the base Todo API with categories and subtasks

- URL: https://pkhushwala.atlassian.net/browse/IL-3
- Project folder: `projects/todo-api/` (new)
- Sub-tasks: none
- Comments: none

## Description (verbatim; "5 / 10" and "6 / 10" are page numbers left over from the source)

```
USER STORY
As a user, I want to manage todos with categories, priorities, due
dates and subtasks so that I can organise my work.
CONTEXT
The repo has no application code yet. Set up the app from scratch in
projects/<app-name>/ using the tech stack chosen by the team.
TODO FIELDS

* id: unique, set by the app
* title: required, 1 to 100 characters
* description: optional text
* status: TODO, IN_PROGRESS or DONE. Default is TODO
* priority: LOW, MEDIUM or HIGH. Default is MEDIUM
* dueDate: optional, format YYYY-MM-DD
* categoryId: optional, must be an existing category
* subtasks: list of { id, title, done }, empty by default
* createdAt, updatedAt: UTC date and time, set by the app
  CATEGORY FIELDS
* id: unique, set by the app
* name: required, unique, not case-sensitive
  API ENDPOINTS
  Categories
* POST /categories 201 and the category
  5 / 10
* GET /categories 200 and {"data": [...]}
* DELETE /categories/{id} 204
  Todos
* POST /todos 201 and the todo
* GET /todos 200 and {"data": [...], "total": n},
  in the order they were created
* GET /todos/{id} 200 and the todo
* PATCH /todos/{id} 200 and the todo. Changes only the
  fields sent
* DELETE /todos/{id} 204, also deletes its subtasks
  Subtasks
* POST /todos/{id}/subtasks 201 and the todo
* PATCH /todos/{id}/subtasks/{subtaskId} 200 and the todo.
  Changes title or done
* DELETE /todos/{id}/subtasks/{subtaskId} 204
  BUSINESS RULES
* A todo cannot be set to DONE while any subtask is not done.
* A DONE todo cannot get a new subtask or have a subtask reopened.
  It must be moved out of DONE first.
* A category used by any todo cannot be deleted.
  ERROR MESSAGES
  Every error uses the format {"error": "<message>"}.
  400 Title is required
  400 Title must be 100 characters or less
  400 Invalid status. Allowed values: TODO, IN_PROGRESS, DONE
  400 Invalid priority. Allowed values: LOW, MEDIUM, HIGH
  400 Invalid due date. Use YYYY-MM-DD
  400 Category does not exist (unknown categoryId on a todo)
  400 Category name is required
  400 Invalid request body (body is not valid JSON)
  404 Todo not found
  404 Subtask not found
  404 Category not found
  409 Category already exists
  409 Category is in use
  409 Complete all subtasks first
  409 Todo is already done
  EXAMPLE
  POST /todos
  {"title": "Prepare demo", "priority": "HIGH", "dueDate": "2026-12-31"}
  6 / 10
  Response: 201
  {
  "id": "1",
  "title": "Prepare demo",
  "description": null,
  "status": "TODO",
  "priority": "HIGH",
  "dueDate": "2026-12-31",
  "categoryId": null,
  "subtasks": [],
  "createdAt": "2026-12-26T05:00:00Z",
  "updatedAt": "2026-12-26T05:00:00Z"
  }
  ACCEPTANCE CRITERIA
  AC1. All category, todo and subtask endpoints work as described.
  AC2. Default values are set when fields are not sent.
  AC3. PATCH changes only the fields sent and updates updatedAt.
  AC4. All three business rules are enforced.
  AC5. Every error returns the listed status code and exact message.
  AC6. Data is still there after the app restarts.
  AC7. From a fresh clone, one command installs and starts the app on
  port 8080 and one command runs the tests. Both are in the README.
  AC8. Automated tests cover AC1 to AC5 and all pass.
  NOTES
* Ids can be numbers or text.
* Use storage that needs no separate server, such as SQLite or a file.
* Titles and names made only of spaces count as empty.
* In PATCH, null clears description, dueDate or categoryId.
  OUT OF SCOPE
  UI, login, search, filters, pagination and deployment.
```
