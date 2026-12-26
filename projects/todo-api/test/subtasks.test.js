import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const error = (status, message) => ({ status, body: { error: message } });

async function appWithTodo(t) {
  const app = await startApp(t);
  await app.request('POST', '/todos', { title: 'Demo' });
  return app;
}

const read = async (app) => (await app.request('GET', '/todos/1')).body;

test('subtasks are added, changed and deleted', async (t) => {
  const app = await appWithTodo(t);
  const added = await app.request('POST', '/todos/1/subtasks', { title: ' Slides ', done: true, id: '9' });
  assert.equal(added.status, 201);
  assert.deepEqual(added.body.subtasks, [{ id: '1', title: 'Slides', done: false }]);
  await app.request('POST', '/todos/1/subtasks', { title: 'Script' });

  const done = await app.request('PATCH', '/todos/1/subtasks/1', { done: true });
  assert.equal(done.status, 200);
  assert.deepEqual(done.body.subtasks[0], { id: '1', title: 'Slides', done: true });
  const renamed = await app.request('PATCH', '/todos/1/subtasks/1', { title: 'Deck' });
  assert.deepEqual(renamed.body.subtasks[0], { id: '1', title: 'Deck', done: true });
  assert.deepEqual(await read(app), renamed.body);
  assert.deepEqual((await app.request('GET', '/todos')).body.data, [renamed.body]);

  assert.deepEqual(await app.request('DELETE', '/todos/1/subtasks/2'), { status: 204, body: undefined });
  assert.deepEqual((await read(app)).subtasks, [{ id: '1', title: 'Deck', done: true }]);
  const next = await app.request('POST', '/todos/1/subtasks', { title: 'Script' });
  assert.equal(next.body.subtasks[1].id, '3', 'ids are never reused');
});

test('each subtask change updates the todo updatedAt', async (t) => {
  const app = await appWithTodo(t);
  let last = (await read(app)).updatedAt;
  for (const [method, path, body] of [
    ['POST', '/todos/1/subtasks', { title: 'a' }],
    ['PATCH', '/todos/1/subtasks/1', { done: true }],
    ['DELETE', '/todos/1/subtasks/1'],
  ]) {
    await new Promise((done) => setTimeout(done, 1100));
    await app.request(method, path, body);
    const { updatedAt } = await read(app);
    assert.ok(updatedAt > last, method);
    last = updatedAt;
  }
});

test('invalid subtask fields give their error and change nothing', async (t) => {
  const app = await appWithTodo(t);
  await app.request('POST', '/todos/1/subtasks', { title: 'Keep' });
  const before = await read(app);
  const long = 'a'.repeat(101);

  for (const [body, message] of [
    [{}, 'Title is required'],
    [{ title: '  ' }, 'Title is required'],
    [{ title: long }, 'Title must be 100 characters or less'],
  ]) {
    assert.deepEqual(await app.request('POST', '/todos/1/subtasks', body), error(400, message));
  }
  for (const [body, message] of [
    [{ title: null }, 'Title is required'],
    [{ title: long }, 'Title must be 100 characters or less'],
    [{ done: 'yes' }, 'Invalid request body'],
    [{ done: null }, 'Invalid request body'],
    [{ title: 'New', done: 1 }, 'Invalid request body'],
  ]) {
    assert.deepEqual(await app.request('PATCH', '/todos/1/subtasks/1', body), error(400, message));
  }
  assert.deepEqual(await read(app), before);
});

test('unknown todos and subtasks give 404, after the body is checked', async (t) => {
  const app = await appWithTodo(t);
  await app.request('POST', '/todos', { title: 'Other' });
  await app.request('POST', '/todos/2/subtasks', { title: 'Theirs' });

  assert.deepEqual(await app.request('POST', '/todos/99/subtasks', {}), error(404, 'Todo not found'));
  for (const method of ['PATCH', 'DELETE']) {
    const body = method === 'PATCH' ? { done: 'yes' } : undefined;
    assert.deepEqual(await app.request(method, '/todos/99/subtasks/1', body), error(404, 'Todo not found'));
    for (const id of ['1', '99', 'abc']) {
      const response = await app.request(method, `/todos/1/subtasks/${id}`, body);
      assert.deepEqual(response, error(404, 'Subtask not found'), `${method} ${id}`);
    }
  }
  assert.deepEqual(await app.request('POST', '/todos/99/subtasks', '{'), error(400, 'Invalid request body'));
});

test('a todo with an open subtask cannot be set to DONE', async (t) => {
  const app = await appWithTodo(t);
  await app.request('POST', '/todos/1/subtasks', { title: 'a' });
  const before = await read(app);
  const response = await app.request('PATCH', '/todos/1', { status: 'DONE', title: 'Changed' });
  assert.deepEqual(response, error(409, 'Complete all subtasks first'));
  assert.deepEqual(await read(app), before);

  await app.request('PATCH', '/todos/1/subtasks/1', { done: true });
  assert.equal((await app.request('PATCH', '/todos/1', { status: 'DONE' })).body.status, 'DONE');
});

test('a DONE todo takes no new or reopened subtask until it leaves DONE', async (t) => {
  const app = await appWithTodo(t);
  await app.request('POST', '/todos/1/subtasks', { title: 'a' });
  await app.request('PATCH', '/todos/1/subtasks/1', { done: true });
  await app.request('PATCH', '/todos/1', { status: 'DONE' });
  const before = await read(app);

  const add = () => app.request('POST', '/todos/1/subtasks', { title: 'b' });
  const reopen = () => app.request('PATCH', '/todos/1/subtasks/1', { done: false });
  assert.deepEqual(await add(), error(409, 'Todo is already done'));
  assert.deepEqual(await reopen(), error(409, 'Todo is already done'));
  assert.deepEqual(await read(app), before);
  assert.equal((await app.request('PATCH', '/todos/1/subtasks/1', { title: 'c', done: true })).status, 200);

  await app.request('PATCH', '/todos/1', { status: 'IN_PROGRESS' });
  assert.equal((await reopen()).status, 200);
  assert.equal((await add()).status, 201);
});

test('subtasks survive a restart and are deleted with their todo', async (t) => {
  const app = await appWithTodo(t);
  await app.request('POST', '/todos/1/subtasks', { title: 'a' });
  await app.request('PATCH', '/todos/1/subtasks/1', { done: true });
  await app.request('POST', '/todos/1/subtasks', { title: 'b' });
  const before = await read(app);
  await app.restart();
  assert.deepEqual(await read(app), before);

  assert.equal((await app.request('DELETE', '/todos/1')).status, 204);
  assert.deepEqual(await app.request('DELETE', '/todos/1/subtasks/1'), error(404, 'Todo not found'));
});
