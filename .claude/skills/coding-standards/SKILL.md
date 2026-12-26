---
name: coding-standards
description: Coding and testing rules for every app under projects/, in any stack. Use when writing, testing or reviewing app code.
---

# Coding standards

First read `projects/<app>/CLAUDE.md`. Its conventions win over the general rules here.

## New app
Create these with the first ticket, before any feature code:
- `start.sh` and `test.sh`: executable, `set -euo pipefail`, `cd` to their own folder, install dependencies, then run. They must work on a fresh clone. `start.sh` loads `.env` if it exists and uses the port the ticket gives.
- `CLAUDE.md`, under 40 lines: stack and versions, a code map (one line per feature: its files), conventions, how tests start the app.
- `.gitignore` for dependencies, build output, local data and `.env`. `.env.example` if there are settings: a comment above each one says what it is and where to get it, and starts with `Optional` if the app runs without it. Give a default wherever one is safe. `npm run setup` reads this file to ask the engineer.
- `README.md`: start and test commands, settings, and for an API every endpoint with its inputs, responses and errors.
- A row in the Apps table of the root `README.md`.

Use the stack's standard layout, official tools and a lock file. Add a dependency only when it saves real work.

## Code
- Keep transport, business rules and storage in separate layers.
- Validate all input at the edge: types, lengths, allowed values.
- Never build a query or command from raw input. Use parameters, escape search text, whitelist sort and filter fields.
- Handle errors in one place. Use the ticket's exact status codes and messages. Never return stack traces or internal fields.
- Changes that must happen together are atomic.
- Settings come from the environment, with a working default. No secrets in code or logs. If a required one is missing, stop at startup and name it.
- Small functions, clear names, no unused code.

## When the ticket is silent
Do what the existing app already does. Otherwise:
- Ignore unknown fields and query parameters. Never store them.
- Check in this order: body can be read, the item exists, fields are valid, business rules.
- A badly formed ID gives the same "not found" response as an unknown one.
- A wrong type gives that field's own validation error, never a 500.
- A rejected request changes nothing.
- A partial update leaves unsent fields alone. `null` clears only optional fields.

## UI (only if the ticket asks for one)
- Every list has loading, empty and error states.
- Label every control, keep it keyboard usable and readable on a phone.

## Tests
- Test through the public interface, such as HTTP for an API, against the really running app.
- Use temporary storage and a free port. Never touch the developer's data. Tests never need real keys: use fakes for outside services.
- Tests do not depend on each other or on their order.
