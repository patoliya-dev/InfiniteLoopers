// SQLite schema and queries.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL,
    priority TEXT NOT NULL,
    due_date TEXT,
    category_id INTEGER REFERENCES categories (id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS subtasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    todo_id INTEGER NOT NULL REFERENCES todos (id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    done INTEGER NOT NULL
  );
`;

const TODO_COLUMNS = `id, title, description, status, priority, due_date AS dueDate,
  category_id AS categoryId, created_at AS createdAt, updated_at AS updatedAt`;

// A null parameter leaves its filter out.
const TODO_FILTERS = `
  (:status IS NULL OR status = :status)
  AND (:priority IS NULL OR priority = :priority)
  AND (:categoryId IS NULL OR category_id = :categoryId)
  AND (:search IS NULL
    OR instr(lower_text(title), lower_text(:search)) > 0
    OR instr(lower_text(description), lower_text(:search)) > 0)
  AND (:dueBefore IS NULL OR (due_date < :dueBefore AND status <> 'DONE'))`;

const PRIORITY_RANK = `CASE priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END`;

// Ids follow creation order, so they also keep ties in that order.
const TODO_ORDERS = {
  createdAt: { asc: 'id ASC', desc: 'id DESC' },
  dueDate: { asc: 'due_date ASC NULLS LAST, id', desc: 'due_date DESC NULLS LAST, id' },
  priority: { asc: `${PRIORITY_RANK} ASC, id`, desc: `${PRIORITY_RANK} DESC, id` },
};

export function openDatabase(file) {
  mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec(SCHEMA);
  // SQLite's own lower() changes only ASCII letters.
  database.function('lower_text', { deterministic: true }, (text) => text?.toLowerCase() ?? null);

  const findByKey = database.prepare('SELECT id, name FROM categories WHERE name_key = ?');
  const insert = database.prepare('INSERT INTO categories (name, name_key) VALUES (?, ?) RETURNING id, name');
  const list = database.prepare('SELECT id, name FROM categories ORDER BY id');
  const remove = database.prepare('DELETE FROM categories WHERE id = ?');
  const exists = database.prepare('SELECT 1 FROM categories WHERE id = ?');

  const insertTodo = database.prepare(`
    INSERT INTO todos (title, description, status, priority, due_date, category_id, created_at, updated_at)
    VALUES (:title, :description, :status, :priority, :dueDate, :categoryId, :createdAt, :updatedAt)
    RETURNING ${TODO_COLUMNS}`);
  const countTodos = database.prepare(`SELECT COUNT(*) AS total FROM todos WHERE ${TODO_FILTERS}`);
  const findTodo = database.prepare(`SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?`);
  const updateTodo = database.prepare(`
    UPDATE todos SET title = :title, description = :description, status = :status, priority = :priority,
      due_date = :dueDate, category_id = :categoryId, updated_at = :updatedAt
    WHERE id = :id
    RETURNING ${TODO_COLUMNS}`);
  const removeTodo = database.prepare('DELETE FROM todos WHERE id = ?');
  const todoInCategory = database.prepare('SELECT 1 FROM todos WHERE category_id = ? LIMIT 1');

  const insertSubtask = database.prepare('INSERT INTO subtasks (todo_id, title, done) VALUES (?, ?, 0)');
  const listSubtasks = database.prepare('SELECT id, title, done FROM subtasks WHERE todo_id = ? ORDER BY id');
  const findSubtask = database.prepare('SELECT id, title, done FROM subtasks WHERE id = ? AND todo_id = ?');
  const updateSubtask = database.prepare('UPDATE subtasks SET title = ?, done = ? WHERE id = ?');
  const removeSubtask = database.prepare('DELETE FROM subtasks WHERE id = ?');
  const openSubtask = database.prepare('SELECT 1 FROM subtasks WHERE todo_id = ? AND done = 0 LIMIT 1');

  // All the writes made by work are kept, or none of them.
  function transaction(work) {
    database.exec('BEGIN');
    try {
      const result = work();
      database.exec('COMMIT');
      return result;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  return {
    transaction,
    subtasks: {
      insert: (todoId, title) => insertSubtask.run(todoId, title),
      list: (todoId) => listSubtasks.all(todoId),
      find: (todoId, id) => findSubtask.get(id, todoId),
      update: ({ id, title, done }) => updateSubtask.run(title, Number(done), id),
      remove: (id) => removeSubtask.run(id),
      hasOpen: (todoId) => openSubtask.get(todoId) !== undefined,
    },
    categories: {
      findByKey: (key) => findByKey.get(key),
      insert: (name, key) => insert.get(name, key),
      list: () => list.all(),
      remove: (id) => remove.run(id).changes > 0,
      exists: (id) => exists.get(id) !== undefined,
    },
    todos: {
      insert: (todo) => insertTodo.get(todo),
      // sort and order only pick one of the fixed ORDER BY clauses.
      list: (filters, { sort, order, limit, offset }) =>
        database
          .prepare(`SELECT ${TODO_COLUMNS} FROM todos WHERE ${TODO_FILTERS}
            ORDER BY ${TODO_ORDERS[sort][order]} LIMIT :limit OFFSET :offset`)
          .all({ ...filters, limit, offset }),
      count: (filters) => countTodos.get(filters).total,
      find: (id) => findTodo.get(id),
      // createdAt never changes, so it is not a parameter of the update.
      update: ({ createdAt, ...todo }) => updateTodo.get(todo),
      remove: (id) => removeTodo.run(id).changes > 0,
      usesCategory: (id) => todoInCategory.get(id) !== undefined,
    },
  };
}
