import { ApiError } from './http.js';

export function categoryName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) throw new ApiError(400, 'Category name is required');
  return name;
}

// Returns undefined for a badly formed id, which then matches nothing.
export function parseId(text) {
  return /^[1-9]\d*$/.test(text) ? Number(text) : undefined;
}
