import { ApiError } from './http.js';
import { listQuery, parseId, todoFields } from './validate.js';

const DEFAULTS = { description: null, status: 'TODO', priority: 'MEDIUM', dueDate: null, categoryId: null };
const COLLECTION = /^\/todos$/;
const ITEM = /^\/todos\/([^/]+)$/;

// UTC with whole seconds, such as 2026-12-26T05:00:00Z.
export const now = () => `${new Date().toISOString().slice(0, 19)}Z`;

const toSubtask = ({ id, title, done }) => ({ id: String(id), title, done: Boolean(done) });

export function toTodo(db, { id, title, description, status, priority, dueDate, categoryId, createdAt, updatedAt }) {
  return {
    id: String(id),
    title,
    description,
    status,
    priority,
    dueDate,
    categoryId: categoryId === null ? null : String(categoryId),
    subtasks: db.subtasks.list(id).map(toSubtask),
    createdAt,
    updatedAt,
  };
}

export function findTodo(db, text) {
  const id = parseId(text);
  const todo = id === undefined ? undefined : db.todos.find(id);
  if (!todo) throw new ApiError(404, 'Todo not found');
  return todo;
}

export function todoRoutes(db) {
  const validate = (body) => todoFields(body, db.categories.exists);

  return [
    {
      method: 'POST',
      path: COLLECTION,
      takesBody: true,
      handle({ body }) {
        // A missing title is checked as null, so it is still reported before the other fields.
        const fields = validate({ ...body, title: body.title ?? null });
        const createdAt = now();
        const todo = db.todos.insert({ ...DEFAULTS, ...fields, createdAt, updatedAt: createdAt });
        return { status: 201, payload: toTodo(db, todo) };
      },
    },
    {
      method: 'GET',
      path: COLLECTION,
      handle({ query }) {
        const { overdue, sort, order, page, limit, ...filters } = listQuery(query);
        // Overdue means due before today in UTC.
        filters.dueBefore = overdue ? now().slice(0, 10) : null;
        const todos = db.todos.list(filters, { sort, order, limit, offset: (page - 1) * limit });
        const data = todos.map((todo) => toTodo(db, todo));
        return { status: 200, payload: { data, total: db.todos.count(filters), page, limit } };
      },
    },
    {
      method: 'GET',
      path: ITEM,
      handle: ({ params }) => ({ status: 200, payload: toTodo(db, findTodo(db, params[0])) }),
    },
    {
      method: 'PATCH',
      path: ITEM,
      takesBody: true,
      handle({ params, body }) {
        const todo = findTodo(db, params[0]);
        const fields = validate(body);
        if (fields.status === 'DONE' && db.subtasks.hasOpen(todo.id)) {
          throw new ApiError(409, 'Complete all subtasks first');
        }
        const updated = db.todos.update({ ...todo, ...fields, updatedAt: now() });
        return { status: 200, payload: toTodo(db, updated) };
      },
    },
    {
      method: 'DELETE',
      path: ITEM,
      handle({ params }) {
        db.todos.remove(findTodo(db, params[0]).id);
        return { status: 204 };
      },
    },
  ];
}
