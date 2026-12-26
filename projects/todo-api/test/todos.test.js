import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const error = (status, message) => ({ status, body: { error: message } });
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

test('the ticket example is created with defaults', async (t) => {
  const app = await startApp(t);
  const { status, body } = await app.request('POST', '/todos', {
    title: 'Prepare demo',
    priority: 'HIGH',
    dueDate: '2026-12-31',
  });
  assert.equal(status, 201);
  const { createdAt, updatedAt, ...rest } = body;
  assert.deepEqual(rest, {
    id: '1',
    title: 'Prepare demo',
    description: null,
    status: 'TODO',
    priority: 'HIGH',
    dueDate: '2026-12-31',
    categoryId: null,
    subtasks: [],
  });
  assert.match(createdAt, TIMESTAMP);
  assert.equal(updatedAt, createdAt);
  assert.deepEqual(await app.request('GET', '/todos/1'), { status: 200, body });
});

test('every field is stored, app-set fields are ignored and the title is trimmed', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  const sent = {
    description: ' Notes ',
    status: 'IN_PROGRESS',
    priority: 'LOW',
    dueDate: '2028-02-29',
    categoryId: '1',
  };
  const { body } = await app.request('POST', '/todos', {
    ...sent,
    title: `  ${'🚀'.repeat(100)}  `,
    id: '9',
    createdAt: 'x',
    updatedAt: 'x',
    subtasks: [{ title: 'no' }],
  });
  assert.deepEqual(body, {
    ...sent,
    id: '1',
    title: '🚀'.repeat(100),
    subtasks: [],
    createdAt: body.createdAt,
    updatedAt: body.createdAt,
  });
  assert.match(body.createdAt, TIMESTAMP);
});

test('todos are listed in creation order with their total', async (t) => {
  const app = await startApp(t);
  assert.deepEqual(await app.request('GET', '/todos'), { status: 200, body: { data: [], total: 0, page: 1, limit: 20 } });
  const created = [];
  for (const title of ['c', 'a', 'b']) created.push((await app.request('POST', '/todos', { title })).body);
  assert.deepEqual((await app.request('GET', '/todos')).body, { data: created, total: 3, page: 1, limit: 20 });
});

const INVALID = [
  [{ title: null }, 'Title is required'],
  [{ title: 5 }, 'Title is required'],
  [{ title: '   ' }, 'Title is required'],
  [{ title: 'a'.repeat(101) }, 'Title must be 100 characters or less'],
  [{ description: 5 }, 'Invalid request body'],
  [{ status: 'OPEN' }, 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE'],
  [{ status: null }, 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE'],
  [{ priority: 'URGENT' }, 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH'],
  [{ priority: null }, 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH'],
  [{ dueDate: '31-12-2026' }, 'Invalid due date. Use YYYY-MM-DD'],
  [{ dueDate: '2026-02-30' }, 'Invalid due date. Use YYYY-MM-DD'],
  [{ dueDate: '2026-13-01' }, 'Invalid due date. Use YYYY-MM-DD'],
  [{ dueDate: 20261231 }, 'Invalid due date. Use YYYY-MM-DD'],
  [{ categoryId: '99' }, 'Category does not exist'],
  [{ categoryId: 'abc' }, 'Category does not exist'],
  [{ categoryId: 1 }, 'Category does not exist'],
  [{ description: 5, status: 'OPEN' }, 'Invalid request body'],
  [{ priority: 'x', categoryId: '99' }, 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH'],
];

test('invalid fields give their error on create and update, and change nothing', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  const todo = (await app.request('POST', '/todos', { title: 'Keep' })).body;

  for (const [fields, message] of INVALID) {
    const label = JSON.stringify(fields);
    assert.deepEqual(await app.request('POST', '/todos', { title: 'New', ...fields }), error(400, message), label);
    assert.deepEqual(await app.request('PATCH', '/todos/1', fields), error(400, message), label);
  }
  for (const body of [{}, { description: 5 }]) {
    assert.deepEqual(await app.request('POST', '/todos', body), error(400, 'Title is required'));
  }
  assert.deepEqual((await app.request('GET', '/todos')).body, { data: [todo], total: 1, page: 1, limit: 20 });
});

test('patch changes only the fields sent and updates updatedAt', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  const todo = (
    await app.request('POST', '/todos', {
      title: 'Demo',
      description: 'Notes',
      dueDate: '2026-12-31',
      categoryId: '1',
    })
  ).body;
  await new Promise((done) => setTimeout(done, 1100));

  const patched = await app.request('PATCH', '/todos/1', { priority: 'LOW', id: '9', createdAt: 'x' });
  assert.equal(patched.status, 200);
  assert.ok(patched.body.updatedAt > todo.updatedAt);
  assert.deepEqual(patched.body, { ...todo, priority: 'LOW', updatedAt: patched.body.updatedAt });

  const cleared = await app.request('PATCH', '/todos/1', { description: null, dueDate: null, categoryId: null });
  assert.deepEqual(cleared.body, {
    ...patched.body,
    description: null,
    dueDate: null,
    categoryId: null,
    updatedAt: cleared.body.updatedAt,
  });
  assert.deepEqual((await app.request('GET', '/todos/1')).body, cleared.body);
});

test('a deleted todo is gone and its id is not reused', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/todos', { title: 'a' });
  assert.deepEqual(await app.request('DELETE', '/todos/1'), { status: 204, body: undefined });
  assert.deepEqual(await app.request('GET', '/todos/1'), error(404, 'Todo not found'));
  assert.equal((await app.request('POST', '/todos', { title: 'b' })).body.id, '2');
});

test('unknown and badly formed ids give 404, after the body is checked', async (t) => {
  const app = await startApp(t);
  for (const id of ['99', 'abc', '01', '99999999999999999999']) {
    for (const [method, body] of [['GET'], ['PATCH', { title: '' }], ['DELETE']]) {
      const response = await app.request(method, `/todos/${id}`, body);
      assert.deepEqual(response, error(404, 'Todo not found'), `${method} ${id}`);
    }
  }
  assert.deepEqual(await app.request('PATCH', '/todos/99', '{'), error(400, 'Invalid request body'));
});

test('a category in use cannot be deleted until no todo uses it', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  await app.request('POST', '/todos', { title: 'a', categoryId: '1' });
  assert.deepEqual(await app.request('DELETE', '/categories/1'), error(409, 'Category is in use'));
  assert.equal((await app.request('GET', '/categories')).body.data.length, 1);
  await app.request('DELETE', '/todos/1');
  assert.equal((await app.request('DELETE', '/categories/1')).status, 204);
});

test('todos survive a restart', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  await app.request('POST', '/todos', { title: 'a', description: 'd', dueDate: '2026-12-31', categoryId: '1' });
  await app.request('POST', '/todos', { title: 'b' });
  const before = await app.request('GET', '/todos');
  await app.restart();
  assert.deepEqual(await app.request('GET', '/todos'), before);
  assert.deepEqual(await app.request('DELETE', '/categories/1'), error(409, 'Category is in use'));
});
