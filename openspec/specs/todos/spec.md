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
`GET /todos` SHALL return 200 `{"data": [...], "total": n, "page": n, "limit": n}`, in creation order unless sorted otherwise. `GET /todos/{id}` SHALL return 200 with the todo. Each todo includes its subtasks.

#### Scenario: List order
- **WHEN** three todos are created and listed with no parameters
- **THEN** they appear in creation order, `total` is 3, `page` is 1 and `limit` is 20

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

### Requirement: Filter todos
`GET /todos` SHALL accept `status`, `priority`, `categoryId`, `search` and `overdue`, and return only todos that match all that are sent (AC1).

#### Scenario: One filter
- **WHEN** `status`, `priority`, `categoryId`, `search` or `overdue=true` is sent alone
- **THEN** only todos matching it are returned

#### Scenario: Combined filters
- **WHEN** `status=TODO&priority=HIGH` is sent
- **THEN** only todos that are both TODO and HIGH are returned

#### Scenario: Unknown category
- **WHEN** `categoryId` matches no category
- **THEN** the response is 200 with `data` [] and `total` 0 (AC7)

### Requirement: Case is ignored
`status`, `priority` and `search` SHALL NOT be case-sensitive (AC2).

#### Scenario: Lower case
- **WHEN** `status=in_progress&priority=high` is sent
- **THEN** IN_PROGRESS todos with HIGH priority are returned

#### Scenario: Mixed-case search
- **WHEN** `search=DEMO` is sent
- **THEN** todos with `demo` anywhere in the title or description are returned

#### Scenario: Characters are literal
- **WHEN** `search=%25` (the character `%`) is sent
- **THEN** only todos containing `%` are returned

### Requirement: Overdue filter
`overdue=true` SHALL return todos with a `dueDate` before today (UTC) that are not DONE. `overdue=false` SHALL have no effect.

#### Scenario: Overdue
- **WHEN** `overdue=true` is sent
- **THEN** todos that are DONE, due today or later, or without a due date are left out

#### Scenario: False
- **WHEN** `overdue=false` is sent
- **THEN** the result is the same as without it

### Requirement: Sort todos
`GET /todos` SHALL sort by `sort` (`createdAt` by default, `dueDate` or `priority`) in `order` (`asc` by default, or `desc`). Todos equal on `dueDate` or `priority` SHALL stay in creation order in both orders (AC4).

#### Scenario: Priority
- **WHEN** `sort=priority` is sent
- **THEN** the order is LOW, MEDIUM, HIGH, and `order=desc` gives HIGH, MEDIUM, LOW (AC3)

#### Scenario: Due date
- **WHEN** `sort=dueDate` is sent with `order` `asc` or `desc`
- **THEN** dated todos are in that date order and todos without a due date come last

#### Scenario: Newest first
- **WHEN** `order=desc` is sent without `sort`
- **THEN** the newest todo comes first

### Requirement: Paginate todos
`GET /todos` SHALL return at most `limit` todos (1 to 100, default 20) of page `page` (from 1, default 1), after filtering and sorting. `total` SHALL count all matching todos (AC5).

#### Scenario: Second page
- **WHEN** 5 todos match and `page=2&limit=2` is sent
- **THEN** `data` holds the third and fourth, `total` is 5, `page` is 2 and `limit` is 2

#### Scenario: Past the end
- **WHEN** `page` is beyond the last page
- **THEN** `data` is [] and `total` is unchanged

### Requirement: Invalid list parameters
`GET /todos` SHALL answer 400 with the message for an invalid `status`, `priority`, `overdue`, `sort`, `order`, `page` or `limit` (AC6). With several invalid, the first in that order is reported.

#### Scenario: Invalid values
- **WHEN** `status=OPEN`, `priority=URGENT`, `overdue=yes`, `sort=title`, `order=up`, `page=0` or `limit=101` is sent
- **THEN** the response is 400 with, respectively, `Invalid status. Allowed values: TODO, IN_PROGRESS, DONE`, `Invalid priority. Allowed values: LOW, MEDIUM, HIGH`, `Invalid overdue. Allowed values: true, false`, `Invalid sort. Allowed values: createdAt, dueDate, priority`, `Invalid order. Allowed values: asc, desc`, `Invalid page. Use a number from 1` or `Invalid limit. Use a number from 1 to 100`

#### Scenario: Not a whole number
- **WHEN** `page` or `limit` is empty, `abc`, `1.5` or `-1`
- **THEN** the response is 400 with that parameter's message
