import { resolve } from 'node:path';
import { categoryRoutes } from './categories.js';
import { openDatabase } from './db.js';
import { createApiServer } from './http.js';
import { subtaskRoutes } from './subtasks.js';
import { todoRoutes } from './todos.js';

const appFolder = resolve(import.meta.dirname, '..');
const db = openDatabase(resolve(appFolder, process.env.DB_PATH || 'data/todos.db'));
const server = createApiServer([...categoryRoutes(db), ...todoRoutes(db), ...subtaskRoutes(db)]);

server.listen(Number(process.env.PORT || 8080), () => {
  console.log(`Listening on port ${server.address().port}`);
});
