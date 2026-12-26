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

const OVERDUE = ['true', 'false'];
const SORTS = ['createdAt', 'dueDate', 'priority'];
const ORDERS = ['asc', 'desc'];

// A whole number from 1 to max, written as plain digits.
function wholeNumber(value, max, message) {
  const number = /^[1-9]\d*$/.test(value) ? Number(value) : undefined;
  if (number === undefined || number > max) throw new ApiError(400, message);
  return number;
}

// Returns every list parameter, with null for a filter that was not sent. The first value of a repeated
// parameter is used. The order here decides which error is reported first.
export function listQuery(query) {
  const optional = (name, rule) => (query.has(name) ? rule(query.get(name)) : null);
  return {
    status: optional('status', (value) => oneOf(STATUSES, 'status', value.toUpperCase())),
    priority: optional('priority', (value) => oneOf(PRIORITIES, 'priority', value.toUpperCase())),
    overdue: optional('overdue', (value) => oneOf(OVERDUE, 'overdue', value)) === 'true',
    sort: optional('sort', (value) => oneOf(SORTS, 'sort', value)) ?? 'createdAt',
    order: optional('order', (value) => oneOf(ORDERS, 'order', value)) ?? 'asc',
    page: optional('page', (value) => wholeNumber(value, Number.MAX_SAFE_INTEGER, 'Invalid page. Use a number from 1')) ?? 1,
    limit: optional('limit', (value) => wholeNumber(value, 100, 'Invalid limit. Use a number from 1 to 100')) ?? 20,
    // A badly formed id becomes 0, which no category has.
    categoryId: optional('categoryId', (value) => parseId(value) ?? 0),
    search: query.get('search') || null,
  };
}

// Returns undefined for a badly formed id, which then matches nothing.
export function parseId(text) {
  return /^[1-9]\d*$/.test(text) ? Number(text) : undefined;
}
