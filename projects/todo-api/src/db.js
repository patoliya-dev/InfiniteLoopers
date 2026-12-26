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
`;

export function openDatabase(file) {
  mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec(SCHEMA);

  const findByKey = database.prepare('SELECT id, name FROM categories WHERE name_key = ?');
  const insert = database.prepare('INSERT INTO categories (name, name_key) VALUES (?, ?) RETURNING id, name');
  const list = database.prepare('SELECT id, name FROM categories ORDER BY id');
  const remove = database.prepare('DELETE FROM categories WHERE id = ?');

  return {
    categories: {
      findByKey: (key) => findByKey.get(key),
      insert: (name, key) => insert.get(name, key),
      list: () => list.all(),
      remove: (id) => remove.run(id).changes > 0,
    },
  };
}
