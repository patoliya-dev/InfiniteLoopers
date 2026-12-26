import { ApiError } from './http.js';

export function categoryName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) throw new ApiError(400, 'Category name is required');
  return name;
}

const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];
const MAX_TITLE_LENGTH = 100;

export function title(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ApiError(400, 'Title is required');
  // Spread counts Unicode characters, not UTF-16 units.
  if ([...text].length > MAX_TITLE_LENGTH) throw new ApiError(400, 'Title must be 100 characters or less');
  return text;
}

function description(value) {
  if (value !== null && typeof value !== 'string') throw new ApiError(400, 'Invalid request body');
  return value;
}

function oneOf(allowed, label, value) {
  if (!allowed.includes(value)) throw new ApiError(400, `Invalid ${label}. Allowed values: ${allowed.join(', ')}`);
  return value;
}

function dueDate(value) {
  if (value === null) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    // A day that does not exist, such as 30 February, comes back as another date.
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) return value;
  }
  throw new ApiError(400, 'Invalid due date. Use YYYY-MM-DD');
}

function categoryId(value, categoryExists) {
  if (value === null) return null;
  const id = typeof value === 'string' ? parseId(value) : undefined;
  if (id === undefined || !categoryExists(id)) throw new ApiError(400, 'Category does not exist');
  return id;
}

// Returns only the known fields that were sent. The order here decides which error is reported first.
export function todoFields(body, categoryExists) {
  const rules = {
    title,
    description,
    status: (value) => oneOf(STATUSES, 'status', value),
    priority: (value) => oneOf(PRIORITIES, 'priority', value),
    dueDate,
    categoryId: (value) => categoryId(value, categoryExists),
  };
  const fields = {};
  for (const [name, rule] of Object.entries(rules)) {
    if (body[name] !== undefined) fields[name] = rule(body[name]);
  }
  return fields;
}

function done(value) {
  if (typeof value !== 'boolean') throw new ApiError(400, 'Invalid request body');
  return value;
}

export function subtaskFields(body) {
  const fields = {};
  if (body.title !== undefined) fields.title = title(body.title);
  if (body.done !== undefined) fields.done = done(body.done);
  return fields;
}

// Returns undefined for a badly formed id, which then matches nothing.
export function parseId(text) {
  return /^[1-9]\d*$/.test(text) ? Number(text) : undefined;
}
