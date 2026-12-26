import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const error = (status, message) => ({ status, body: { error: message } });
const TODO_NOT_FOUND = error(404, 'Todo not found');
const SUBTASK_NOT_FOUND = error(404, 'Subtask not found');
const OPEN_SUBTASKS = error(409, 'Complete all subtasks first');
const ALREADY_DONE = error(409, 'Todo is already done');
const BAD_BODY = error(400, 'Invalid request body');
const nextSecond = () => new Promise((done) => setTimeout(done, 1100));

async function ok(app, method, path, body, status = 200) {
  const response = await app.request(method, path, body);
  assert.equal(response.status, status, `${method} ${path} ${JSON.stringify(response.body)}`);
  return response.body;
}

const addTodo = (app, title = 'Demo') => ok(app, 'POST', '/todos', { title }, 201);
const addSubtask = (app, todoId, title) => ok(app, 'POST', `/todos/${todoId}/subtasks`, { title }, 201);
const read = (app, todoId) => ok(app, 'GET', `/todos/${todoId}`);

test('AC1: subtasks are added, changed and deleted as described', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  await addSubtask(app, todo.id, '  Slides ');
  const added = await ok(app, 'POST', `/todos/${todo.id}/subtasks`, { title: 'Demo', done: true, id: '77' }, 201);
  assert.deepEqual(added.subtasks, [
    { id: '1', title: 'Slides', done: false },
    { id: '2', title: 'Demo', done: false },
  ]);
  assert.deepEqual({ ...added, subtasks: [], updatedAt: todo.updatedAt }, todo, 'the whole todo is returned');

  const url = `/todos/${todo.id}/subtasks/1`;
  assert.deepEqual((await ok(app, 'PATCH', url, { done: true })).subtasks[0], { id: '1', title: 'Slides', done: true });
  assert.deepEqual((await ok(app, 'PATCH', url, { title: 'Deck' })).subtasks[0], { id: '1', title: 'Deck', done: true });
  const both = await ok(app, 'PATCH', url, { title: 'Slides', done: false });
  assert.deepEqual(both.subtasks, added.subtasks, 'order is kept');
  assert.deepEqual(await read(app, todo.id), both);
  assert.deepEqual((await ok(app, 'GET', '/todos')).data, [both]);

  assert.deepEqual(await app.request('DELETE', url), { status: 204, body: undefined });
  assert.deepEqual((await read(app, todo.id)).subtasks, [added.subtasks[1]]);
  const next = await addSubtask(app, todo.id, 'New');
  assert.equal(next.subtasks.at(-1).id, '3', 'ids are not reused');
});

test('AC1: every subtask change updates the todo updatedAt and nothing else', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  let last = todo;
  for (const step of [
    () => addSubtask(app, todo.id, 'a'),
    () => ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true }),
    async () => {
      await ok(app, 'DELETE', `/todos/${todo.id}/subtasks/1`, undefined, 204);
      return read(app, todo.id);
    },
  ]) {
    await nextSecond();
    const current = await step();
    assert.ok(current.updatedAt > last.updatedAt, `${current.updatedAt} after ${last.updatedAt}`);
    assert.deepEqual({ ...current, subtasks: [], updatedAt: todo.updatedAt }, todo);
    last = current;
  }
});

test('AC1: deleting a todo also deletes its subtasks from storage, and only its own', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'todo-api-cascade-'));
  const file = join(folder, 'todos.db');
  const child = spawn(process.execPath, [resolve(import.meta.dirname, '../src/server.js')], {
    env: { ...process.env, PORT: '0', DB_PATH: file },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    child.kill();
    await once(child, 'exit');
    rmSync(folder, { recursive: true, force: true });
  });
  const [line] = await once(child.stdout, 'data');
  const url = `http://127.0.0.1:${String(line).match(/port (\d+)/)[1]}/todos`;
  const send = (method, path, body) => fetch(url + path, { method, body: body && JSON.stringify(body) });
  for (const title of ['a', 'b']) await send('POST', '', { title });
  await send('POST', '/1/subtasks', { title: 'goes' });
  await send('POST', '/2/subtasks', { title: 'stays' });
  assert.equal((await send('DELETE', '/1')).status, 204);
  const database = new DatabaseSync(file);
  const rows = database.prepare('SELECT title FROM subtasks').all();
  database.close();
  assert.deepEqual(rows.map((row) => row.title), ['stays']);
});

test('AC4: a todo cannot be DONE while any subtask is not done', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  await addSubtask(app, todo.id, 'a');
  await addSubtask(app, todo.id, 'b');
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true });
  const before = await read(app, todo.id);
  await nextSecond();
  const response = await app.request('PATCH', `/todos/${todo.id}`, { status: 'DONE', title: 'Changed' });
  assert.deepEqual(response, OPEN_SUBTASKS);
  assert.deepEqual(await read(app, todo.id), before, 'nothing changes, not even updatedAt');
  await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'IN_PROGRESS' });
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/2`, { done: true });
  assert.equal((await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' })).status, 'DONE');
});

test('AC4: deleting the last open subtask, or having none, allows DONE', async (t) => {
  const app = await startApp(t);
  const empty = await addTodo(app);
  await ok(app, 'PATCH', `/todos/${empty.id}`, { status: 'DONE' });
  const todo = await addTodo(app);
  await addSubtask(app, todo.id, 'open');
  // Another todo's open subtask does not count.
  const other = await addTodo(app);
  await addSubtask(app, other.id, 'open');
  await ok(app, 'DELETE', `/todos/${todo.id}/subtasks/1`, undefined, 204);
  await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' });
});

test('AC4: a DONE todo gets no new or reopened subtask until it leaves DONE', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  await addSubtask(app, todo.id, 'a');
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true });
  const done = await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' });
  await nextSecond();
  assert.deepEqual(await app.request('POST', `/todos/${todo.id}/subtasks`, { title: 'b' }), ALREADY_DONE);
  for (const body of [{ done: false }, { done: false, title: 'z' }]) {
    assert.deepEqual(await app.request('PATCH', `/todos/${todo.id}/subtasks/1`, body), ALREADY_DONE);
  }
  assert.deepEqual(await read(app, todo.id), done);
  // Allowed on a DONE todo.
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true, title: 'renamed' });
  await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' });
  for (const status of ['IN_PROGRESS', 'TODO']) {
    await ok(app, 'PATCH', `/todos/${todo.id}`, { status });
    await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: false });
    await addSubtask(app, todo.id, 'b');
    for (const { id } of (await read(app, todo.id)).subtasks) {
      await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/${id}`, { done: true });
    }
    await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' });
  }
  await ok(app, 'DELETE', `/todos/${todo.id}/subtasks/1`, undefined, 204);
});

test('AC5: bad subtask fields give their exact message and change nothing', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  const before = await addSubtask(app, todo.id, 'a');
  const required = error(400, 'Title is required');
  const tooLong = error(400, 'Title must be 100 characters or less');
  const add = (body) => app.request('POST', `/todos/${todo.id}/subtasks`, body);
  const patch = (body) => app.request('PATCH', `/todos/${todo.id}/subtasks/1`, body);

  assert.deepEqual(await add({}), required);
  for (const title of [null, '', '  ', 5, true, [], {}]) {
    assert.deepEqual(await add({ title }), required, `add ${JSON.stringify(title)}`);
    assert.deepEqual(await patch({ title, done: true }), required, `patch ${JSON.stringify(title)}`);
  }
  assert.deepEqual(await add({ title: 'a'.repeat(101) }), tooLong);
  assert.deepEqual(await patch({ title: 'a'.repeat(101) }), tooLong);
  for (const done of ['yes', 'true', 0, 1, null, [], {}]) {
    assert.deepEqual(await patch({ done, title: 'z' }), BAD_BODY, `done ${JSON.stringify(done)}`);
  }
  for (const body of ['{', '[]', 'null', '']) {
    assert.deepEqual(await add(body), BAD_BODY, `add ${body}`);
    assert.deepEqual(await patch(body), BAD_BODY, `patch ${body}`);
  }
  assert.deepEqual(await read(app, todo.id), before);
  await addSubtask(app, todo.id, '🚀'.repeat(100));
});

test('AC5: checks run body, then todo, then subtask, then fields, then rules', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  await addSubtask(app, todo.id, 'a');
  assert.deepEqual(await app.request('POST', '/todos/99/subtasks', '{'), BAD_BODY);
  assert.deepEqual(await app.request('PATCH', '/todos/99/subtasks/99', '{'), BAD_BODY);
  assert.deepEqual(await app.request('POST', '/todos/99/subtasks', { title: '' }), TODO_NOT_FOUND);
  assert.deepEqual(await app.request('PATCH', '/todos/99/subtasks/99', { done: 'x' }), TODO_NOT_FOUND);
  assert.deepEqual(await app.request('PATCH', `/todos/${todo.id}/subtasks/99`, { done: 'x' }), SUBTASK_NOT_FOUND);
  assert.deepEqual(
    await app.request('PATCH', `/todos/${todo.id}`, { status: 'DONE', priority: 'x' }),
    error(400, 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH'),
  );
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true });
  await ok(app, 'PATCH', `/todos/${todo.id}`, { status: 'DONE' });
  assert.deepEqual(
    await app.request('POST', `/todos/${todo.id}/subtasks`, { title: '' }),
    error(400, 'Title is required'),
  );
  assert.deepEqual(await app.request('PATCH', `/todos/${todo.id}/subtasks/1`, { done: false, title: 1 }),
    error(400, 'Title is required'));
});

test('AC5: unknown, foreign and badly formed ids give the right 404', async (t) => {
  const app = await startApp(t);
  const first = await addTodo(app);
  const second = await addTodo(app);
  const before = await addSubtask(app, first.id, 'a');
  for (const id of ['99', '0', '-1', '01', '1.0', 'abc', '9'.repeat(400)]) {
    for (const method of ['PATCH', 'DELETE']) {
      const body = method === 'PATCH' ? { done: true } : undefined;
      const label = `${method} ${id.slice(0, 20)}`;
      assert.deepEqual(await app.request(method, `/todos/${first.id}/subtasks/${id}`, body), SUBTASK_NOT_FOUND, label);
      assert.deepEqual(await app.request(method, `/todos/${id}/subtasks/1`, body), TODO_NOT_FOUND, label);
    }
    assert.deepEqual(await app.request('POST', `/todos/${id}/subtasks`, { title: 't' }), TODO_NOT_FOUND);
  }
  assert.deepEqual(await app.request('PATCH', `/todos/${second.id}/subtasks/1`, { done: true }), SUBTASK_NOT_FOUND);
  assert.deepEqual(await app.request('DELETE', `/todos/${second.id}/subtasks/1`), SUBTASK_NOT_FOUND);
  assert.deepEqual(await read(app, first.id), before);
  await ok(app, 'DELETE', `/todos/${first.id}/subtasks/1`, undefined, 204);
  assert.deepEqual(await app.request('DELETE', `/todos/${first.id}/subtasks/1`), SUBTASK_NOT_FOUND);
});

test('AC6: subtasks, their state, the rules and unused ids survive a restart', async (t) => {
  const app = await startApp(t);
  const todo = await addTodo(app);
  for (const title of ['Études', 'open', 'gone']) await addSubtask(app, todo.id, title);
  await ok(app, 'PATCH', `/todos/${todo.id}/subtasks/1`, { done: true });
  await ok(app, 'DELETE', `/todos/${todo.id}/subtasks/3`, undefined, 204);
  const closed = await addTodo(app);
  await ok(app, 'PATCH', `/todos/${closed.id}`, { status: 'DONE' });
  const before = await ok(app, 'GET', '/todos');
  await app.restart();
  assert.deepEqual(await ok(app, 'GET', '/todos'), before);
  assert.deepEqual(await app.request('PATCH', `/todos/${todo.id}`, { status: 'DONE' }), OPEN_SUBTASKS);
  assert.deepEqual(await app.request('POST', `/todos/${closed.id}/subtasks`, { title: 't' }), ALREADY_DONE);
  assert.equal((await addSubtask(app, todo.id, 'next')).subtasks.at(-1).id, '4');
});
