# subtasks Specification

## Purpose

Lets users break a todo into subtasks that control when it can be marked done.

## Requirements

### Requirement: Add subtask
`POST /todos/{id}/subtasks` SHALL add a subtask `{id, title, done: false}` and return 201 with the whole todo. `title` follows the todo title rules.

#### Scenario: Added
- **WHEN** a client sends `{"title": "Slides"}`
- **THEN** the response is 201 and `subtasks` contains it with `done` false

#### Scenario: Invalid title
- **WHEN** the title is blank or has 101 characters
- **THEN** the response is 400 with `Title is required` or `Title must be 100 characters or less`

#### Scenario: Unknown todo
- **WHEN** the todo does not exist
- **THEN** the response is 404 `Todo not found`

### Requirement: Change subtask
`PATCH /todos/{id}/subtasks/{subtaskId}` SHALL change only `title` and/or `done` as sent, and return 200 with the todo.

#### Scenario: Marked done
- **WHEN** `{"done": true}` is sent
- **THEN** that subtask is done and its title is unchanged

#### Scenario: Done is not a boolean
- **WHEN** `{"done": "yes"}` is sent
- **THEN** the response is 400 `Invalid request body`

#### Scenario: Unknown subtask
- **WHEN** the subtask does not exist on that todo
- **THEN** the response is 404 `Subtask not found`

### Requirement: Delete subtask
`DELETE /todos/{id}/subtasks/{subtaskId}` SHALL delete the subtask and return 204.

#### Scenario: Unknown ids
- **WHEN** the todo, or the subtask on it, does not exist
- **THEN** the response is 404 `Todo not found` or `Subtask not found`

### Requirement: No DONE with open subtasks
A todo SHALL NOT be set to DONE while any of its subtasks is not done (AC4).

#### Scenario: Open subtask
- **WHEN** `{"status": "DONE"}` is patched on a todo with an open subtask
- **THEN** the response is 409 `Complete all subtasks first` and nothing changes

### Requirement: DONE todo is protected
A DONE todo SHALL NOT get a new subtask or have a done subtask reopened until it is moved out of DONE (AC4).

#### Scenario: Add to a DONE todo
- **WHEN** a subtask is added to a DONE todo
- **THEN** the response is 409 `Todo is already done`

#### Scenario: Reopen on a DONE todo
- **WHEN** `{"done": false}` is patched on a subtask of a DONE todo
- **THEN** the response is 409 `Todo is already done`

#### Scenario: After moving out of DONE
- **WHEN** the todo is set to IN_PROGRESS and the request is repeated
- **THEN** it succeeds
