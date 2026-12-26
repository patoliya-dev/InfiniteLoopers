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
`;

const TODO_COLUMNS = `id, title, description, status, priority, due_date AS dueDate,
  category_id AS categoryId, created_at AS createdAt, updated_at AS updatedAt`;

export function openDatabase(file) {
  mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec(SCHEMA);

  const findByKey = database.prepare('SELECT id, name FROM categories WHERE name_key = ?');
  const insert = database.prepare('INSERT INTO categories (name, name_key) VALUES (?, ?) RETURNING id, name');
  const list = database.prepare('SELECT id, name FROM categories ORDER BY id');
  const remove = database.prepare('DELETE FROM categories WHERE id = ?');
  const exists = database.prepare('SELECT 1 FROM categories WHERE id = ?');

  const insertTodo = database.prepare(`
    INSERT INTO todos (title, description, status, priority, due_date, category_id, created_at, updated_at)
    VALUES (:title, :description, :status, :priority, :dueDate, :categoryId, :createdAt, :updatedAt)
    RETURNING ${TODO_COLUMNS}`);
  const listTodos = database.prepare(`SELECT ${TODO_COLUMNS} FROM todos ORDER BY id`);
  const findTodo = database.prepare(`SELECT ${TODO_COLUMNS} FROM todos WHERE id = ?`);
  const updateTodo = database.prepare(`
    UPDATE todos SET title = :title, description = :description, status = :status, priority = :priority,
      due_date = :dueDate, category_id = :categoryId, updated_at = :updatedAt
    WHERE id = :id
    RETURNING ${TODO_COLUMNS}`);
  const removeTodo = database.prepare('DELETE FROM todos WHERE id = ?');
  const todoInCategory = database.prepare('SELECT 1 FROM todos WHERE category_id = ? LIMIT 1');

  return {
    categories: {
      findByKey: (key) => findByKey.get(key),
      insert: (name, key) => insert.get(name, key),
      list: () => list.all(),
      remove: (id) => remove.run(id).changes > 0,
      exists: (id) => exists.get(id) !== undefined,
    },
    todos: {
      insert: (todo) => insertTodo.get(todo),
      list: () => listTodos.all(),
      find: (id) => findTodo.get(id),
      // createdAt never changes, so it is not a parameter of the update.
      update: ({ createdAt, ...todo }) => updateTodo.get(todo),
      remove: (id) => removeTodo.run(id).changes > 0,
      usesCategory: (id) => todoInCategory.get(id) !== undefined,
    },
  };
}
