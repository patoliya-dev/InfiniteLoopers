# categories Specification

## Purpose

Lets users group todos under uniquely named categories.

## Requirements

### Requirement: Create category
`POST /categories` SHALL create a category `{id, name}` and return 201 with it. `name` is required and unique, not case-sensitive.

#### Scenario: Created
- **WHEN** a client sends `{"name": "Work"}`
- **THEN** the response is 201 with `id` and `"name": "Work"`

#### Scenario: Missing or blank name
- **WHEN** `name` is absent, not a string, empty or only spaces
- **THEN** the response is 400 `Category name is required`

#### Scenario: Duplicate name
- **WHEN** "Work" exists and a client creates "work"
- **THEN** the response is 409 `Category already exists`

### Requirement: List categories
`GET /categories` SHALL return 200 `{"data": [...]}` with all categories in creation order.

#### Scenario: No categories
- **WHEN** none exist
- **THEN** the response is 200 `{"data": []}`

### Requirement: Delete category
`DELETE /categories/{id}` SHALL delete the category and return 204. A category used by any todo cannot be deleted.

#### Scenario: Unused category
- **WHEN** a category no todo uses is deleted
- **THEN** the response is 204 and it is no longer listed

#### Scenario: Unknown category
- **WHEN** the id does not exist
- **THEN** the response is 404 `Category not found`

#### Scenario: Category in use
- **WHEN** any todo has that `categoryId`
- **THEN** the response is 409 `Category is in use` and the category remains
