# api-conventions Specification

## Purpose

Defines the behavior shared by every endpoint of the Todo API, and how the app is run and tested.

## Requirements

### Requirement: Error format
Every error response SHALL be JSON of the form `{"error": "<message>"}` with the listed status code and exact message, and SHALL NOT expose internal details (AC5). A rejected request SHALL change nothing.

#### Scenario: Unknown route
- **WHEN** a client calls a path or method the API does not have
- **THEN** the response is 404 `{"error": "Not found"}`

### Requirement: Request body handling
A request that takes a body SHALL get 400 `Invalid request body` when the body is not valid JSON. This check comes before checking that the item exists, then field validation, then business rules.

#### Scenario: Malformed JSON
- **WHEN** a client sends `{"title":` to POST /todos
- **THEN** the response is 400 `{"error": "Invalid request body"}`

#### Scenario: JSON that is not an object
- **WHEN** a client sends `[]` or an empty body to POST /todos
- **THEN** the response is 400 `{"error": "Invalid request body"}`

### Requirement: Data persists
All categories, todos and subtasks SHALL survive an app restart (AC6).

#### Scenario: Restart
- **WHEN** data is created and the app is restarted
- **THEN** the same data, with the same ids and timestamps, is returned

### Requirement: One-command run and test
From a fresh clone, `./start.sh` SHALL install and start the app on port 8080, and `./test.sh` SHALL install and run all tests, exiting non-zero on failure. Both SHALL be in the README (AC7, AC8).

#### Scenario: Fresh clone
- **WHEN** an engineer runs `./start.sh` in a fresh clone
- **THEN** the API answers on port 8080
