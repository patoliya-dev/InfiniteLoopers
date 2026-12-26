import { ApiError } from './http.js';
import { parseId, todoFields } from './validate.js';

const DEFAULTS = { description: null, status: 'TODO', priority: 'MEDIUM', dueDate: null, categoryId: null };
const COLLECTION = /^\/todos$/;
const ITEM = /^\/todos\/([^/]+)$/;

// UTC with whole seconds, such as 2026-12-26T05:00:00Z.
const now = () => `${new Date().toISOString().slice(0, 19)}Z`;

const toTodo = ({ id, title, description, status, priority, dueDate, categoryId, createdAt, updatedAt }) => ({
  id: String(id),
  title,
  description,
  status,
  priority,
  dueDate,
  categoryId: categoryId === null ? null : String(categoryId),
  subtasks: [],
  createdAt,
  updatedAt,
});

export function todoRoutes(db) {
  const validate = (body) => todoFields(body, db.categories.exists);

  function findTodo(text) {
    const id = parseId(text);
    const todo = id === undefined ? undefined : db.todos.find(id);
    if (!todo) throw new ApiError(404, 'Todo not found');
    return todo;
  }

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
        return { status: 201, payload: toTodo(todo) };
      },
    },
    {
      method: 'GET',
      path: COLLECTION,
      handle() {
        const data = db.todos.list().map(toTodo);
        return { status: 200, payload: { data, total: data.length } };
      },
    },
    {
      method: 'GET',
      path: ITEM,
      handle: ({ params }) => ({ status: 200, payload: toTodo(findTodo(params[0])) }),
    },
    {
      method: 'PATCH',
      path: ITEM,
      takesBody: true,
      handle({ params, body }) {
        const todo = findTodo(params[0]);
        const updated = db.todos.update({ ...todo, ...validate(body), updatedAt: now() });
        return { status: 200, payload: toTodo(updated) };
      },
    },
    {
      method: 'DELETE',
      path: ITEM,
      handle({ params }) {
        db.todos.remove(findTodo(params[0]).id);
        return { status: 204 };
      },
    },
  ];
}
