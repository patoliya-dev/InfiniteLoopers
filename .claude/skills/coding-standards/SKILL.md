---
name: coding-standards
description: Coding and testing rules for projects/todo-app. Use when writing, testing or reviewing its code.
---

# Coding standards

## Structure
- `src/routes/`: HTTP only.
- `src/services/`: business rules.
- `src/repositories/`: SQL only.
- `test/`: tests.

## Code
- Validate every input before it reaches a service.
- Use parameterised SQL. Never build SQL from input strings. Whitelist sort and filter fields.
- Handle errors in one place. Never return stack traces.
- Use the status codes and error shape from the spec.
- Small functions, clear names, no unused code or dependencies.
- Database path comes from an environment variable. Keep the database and `node_modules/` in `.gitignore`.

## Tests
- Call the API over HTTP.
- Each test run uses its own temporary database.
