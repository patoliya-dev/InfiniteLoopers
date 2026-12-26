# todos Specification

## Purpose

Lets users create and track todos with status, priority, due date and category.

## Requirements

### Requirement: Create todo
`POST /todos` SHALL create a todo and return 201 with `id`, `title`, `description`, `status`, `priority`, `dueDate`, `categoryId`, `subtasks`, `createdAt`, `updatedAt`. Unsent fields default to `status` TODO, `priority` MEDIUM, `subtasks` [] and `null` for the other optional fields (AC2).

#### Scenario: Ticket example
- **WHEN** a client sends `{"title": "Prepare demo", "priority": "HIGH", "dueDate": "2026-12-31"}`
- **THEN** the response is 201, `status` is `TODO`, `description` and `categoryId` are null, `subtasks` is [], and timestamps are UTC like `2026-12-26T05:00:00Z`

### Requirement: Todo field validation
Create and update SHALL validate fields: `title` 1 to 100 characters; `status` TODO, IN_PROGRESS or DONE; `priority` LOW, MEDIUM or HIGH; `dueDate` a real date as YYYY-MM-DD; `categoryId` an existing category; `description` a string.

#### Scenario: Title missing or blank
- **WHEN** `title` is absent on create, or null, not a string, empty or only spaces
- **THEN** the response is 400 `Title is required`

#### Scenario: Title too long
- **WHEN** `title` has 101 characters
- **THEN** the response is 400 `Title must be 100 characters or less`

#### Scenario: Bad status
- **WHEN** `status` is `OPEN`
- **THEN** the response is 400 `Invalid status. Allowed values: TODO, IN_PROGRESS, DONE`

#### Scenario: Bad priority
- **WHEN** `priority` is `URGENT`
- **THEN** the response is 400 `Invalid priority. Allowed values: LOW, MEDIUM, HIGH`

#### Scenario: Bad due date
- **WHEN** `dueDate` is `31-12-2026` or `2026-02-30`
- **THEN** the response is 400 `Invalid due date. Use YYYY-MM-DD`

#### Scenario: Unknown category
- **WHEN** `categoryId` matches no category
- **THEN** the response is 400 `Category does not exist`

#### Scenario: Description of the wrong type
- **WHEN** `description` is a number
- **THEN** the response is 400 `Invalid request body`

### Requirement: Read todos
`GET /todos` SHALL return 200 `{"data": [...], "total": n}` in creation order. `GET /todos/{id}` SHALL return 200 with the todo. Each todo includes its subtasks.

#### Scenario: List order
- **WHEN** three todos are created and listed
- **THEN** they appear in creation order and `total` is 3

#### Scenario: Unknown todo
- **WHEN** the id does not exist or is badly formed
- **THEN** the response is 404 `Todo not found`

### Requirement: Update todo
`PATCH /todos/{id}` SHALL change only the fields sent, update `updatedAt`, keep `createdAt`, and return 200 with the todo (AC3). `null` clears `description`, `dueDate` or `categoryId`.

#### Scenario: Partial update
- **WHEN** only `{"priority": "LOW"}` is sent
- **THEN** only `priority` and `updatedAt` change

#### Scenario: Clearing a field
- **WHEN** `{"dueDate": null}` is sent
- **THEN** `dueDate` is null

#### Scenario: Unknown todo
- **WHEN** the id does not exist
- **THEN** the response is 404 `Todo not found`

### Requirement: Delete todo
`DELETE /todos/{id}` SHALL return 204 and delete the todo and its subtasks.

#### Scenario: Deleted
- **WHEN** a todo is deleted and then read
- **THEN** the read returns 404 `Todo not found`

#### Scenario: Unknown todo
- **WHEN** the id does not exist
- **THEN** the response is 404 `Todo not found`
