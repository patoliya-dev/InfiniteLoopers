// Subtask endpoints and the rules that protect a DONE todo.
import { ApiError } from './http.js';
import { findTodo, now, toTodo } from './todos.js';
import { parseId, subtaskFields, title } from './validate.js';

const COLLECTION = /^\/todos\/([^/]+)\/subtasks$/;
const ITEM = /^\/todos\/([^/]+)\/subtasks\/([^/]+)$/;

export function subtaskRoutes(db) {
  function findSubtask(todo, text) {
    const id = parseId(text);
    const subtask = id === undefined ? undefined : db.subtasks.find(todo.id, id);
    if (!subtask) throw new ApiError(404, 'Subtask not found');
    return subtask;
  }

  const alreadyDone = () => new ApiError(409, 'Todo is already done');

  // Makes the change and moves the todo's updatedAt together.
  function change(todo, write) {
    return db.transaction(() => {
      write();
      return toTodo(db, db.todos.update({ ...todo, updatedAt: now() }));
    });
  }

  return [
    {
      method: 'POST',
      path: COLLECTION,
      takesBody: true,
      handle({ params, body }) {
        const todo = findTodo(db, params[0]);
        const text = title(body.title ?? null);
        if (todo.status === 'DONE') throw alreadyDone();
        return { status: 201, payload: change(todo, () => db.subtasks.insert(todo.id, text)) };
      },
    },
    {
      method: 'PATCH',
      path: ITEM,
      takesBody: true,
      handle({ params, body }) {
        const todo = findTodo(db, params[0]);
        const subtask = findSubtask(todo, params[1]);
        const fields = subtaskFields(body);
        if (todo.status === 'DONE' && fields.done === false) throw alreadyDone();
        return { status: 200, payload: change(todo, () => db.subtasks.update({ ...subtask, ...fields })) };
      },
    },
    {
      method: 'DELETE',
      path: ITEM,
      handle({ params }) {
        const todo = findTodo(db, params[0]);
        const subtask = findSubtask(todo, params[1]);
        change(todo, () => db.subtasks.remove(subtask.id));
        return { status: 204 };
      },
    },
  ];
}
