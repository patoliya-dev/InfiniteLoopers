import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const error = (status, message) => ({ status, body: { error: message } });
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const FIELDS = [
  'id', 'title', 'description', 'status', 'priority', 'dueDate', 'categoryId', 'subtasks', 'createdAt', 'updatedAt',
];
const BAD_STATUS = 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE';
const BAD_PRIORITY = 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH';
const BAD_DATE = 'Invalid due date. Use YYYY-MM-DD';
const BAD_BODY = 'Invalid request body';
const BAD_CATEGORY = 'Category does not exist';
const nextSecond = () => new Promise((done) => setTimeout(done, 1100));

async function create(app, body) {
  const response = await app.request('POST', '/todos', body);
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body;
}

// A todo with every optional field set.
async function createFull(app) {
  const category = (await app.request('POST', '/categories', { name: 'Work' })).body;
  return create(app, {
    title: 'Full',
    description: 'All fields',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    dueDate: '2026-12-31',
    categoryId: category.id,
  });
}

test('AC1: todos are created, listed, read, patched and deleted as described', async (t) => {
  const app = await startApp(t);
  assert.deepEqual(await app.request('GET', '/todos'), { status: 200, body: { data: [], total: 0, page: 1, limit: 20 } });
  const todos = [];
  for (const title of ['one', 'two', 'three']) todos.push(await create(app, { title }));
  // Changing a todo must not move it in the list.
  const patched = await app.request('PATCH', `/todos/${todos[0].id}`, { title: 'one again' });
  assert.equal(patched.status, 200);
  assert.deepEqual(await app.request('GET', '/todos'), {
    status: 200,
    body: { data: [patched.body, todos[1], todos[2]], total: 3, page: 1, limit: 20 },
  });
  assert.deepEqual(await app.request('GET', `/todos/${todos[1].id}`), { status: 200, body: todos[1] });
  assert.deepEqual(await app.request('DELETE', `/todos/${todos[1].id}`), { status: 204, body: undefined });
  assert.deepEqual((await app.request('GET', '/todos')).body, { data: [patched.body, todos[2]], total: 2, page: 1, limit: 20 });
  assert.equal((await create(app, { title: 'four' })).id, '4', 'ids are never reused');
});

test('AC2: unsent fields get their defaults and app-owned fields cannot be set', async (t) => {
  const app = await startApp(t);
  const todo = await create(app, {
    title: 'Demo',
    id: '50',
    subtasks: [{ title: 'x', done: false }],
    createdAt: '2000-01-01T00:00:00Z',
    updatedAt: '2000-01-01T00:00:00Z',
  });
  assert.deepEqual(Object.keys(todo), FIELDS);
  const { createdAt, updatedAt, ...rest } = todo;
  assert.deepEqual(rest, {
    id: '1',
    title: 'Demo',
    description: null,
    status: 'TODO',
    priority: 'MEDIUM',
    dueDate: null,
    categoryId: null,
    subtasks: [],
  });
  assert.match(createdAt, TIMESTAMP);
  assert.equal(updatedAt, createdAt);
  assert.ok(Math.abs(Date.now() - Date.parse(createdAt)) < 10_000, `${createdAt} is the current UTC time`);
  const nulls = await create(app, { title: 'Nulls', description: null, dueDate: null, categoryId: null });
  assert.deepEqual([nulls.description, nulls.dueDate, nulls.categoryId], [null, null, null]);
});

test('AC1: every field is stored and returned at its limits', async (t) => {
  const app = await startApp(t);
  for (const title of ['a', 'a'.repeat(100), '🚀'.repeat(100), "'); DROP TABLE todos;--"]) {
    assert.equal((await create(app, { title })).title, title);
  }
  assert.equal((await create(app, { title: `  ${'a'.repeat(100)}  ` })).title, 'a'.repeat(100));
  assert.equal((await create(app, { title: 't', description: '' })).description, '');
  const long = ' line\n'.repeat(20_000);
  assert.equal((await create(app, { title: 't', description: long })).description, long);
  for (const dueDate of ['2028-02-29', '1999-01-01', '9999-12-31']) {
    assert.equal((await create(app, { title: 't', dueDate })).dueDate, dueDate);
  }
});

const INVALID = [
  ['title', [null, '', '   ', '\t\n', 5, true, [], ['a'], {}], 'Title is required'],
  ['title', ['a'.repeat(101), '🚀'.repeat(101)], 'Title must be 100 characters or less'],
  ['description', [5, true, [], {}], BAD_BODY],
  ['status', [null, '', 'OPEN', 'todo', ' DONE', 1, ['DONE'], {}], BAD_STATUS],
  ['priority', [null, '', 'URGENT', 'high', 2, ['LOW']], BAD_PRIORITY],
  [
    'dueDate',
    [
      '', '31-12-2026', '2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10', '2026-12-00', '2026-1-1',
      '2026-12-31T00:00:00Z', '2026-12-31\n', ' 2026-12-31', 20261231, ['2026-12-31'], {},
    ],
    BAD_DATE,
  ],
  ['categoryId', ['999', '', 'abc', '01', '1.0', '-1', '9'.repeat(400), 1, true, ['1'], {}], BAD_CATEGORY],
];

test('AC5: POST and PATCH reject each bad field with its exact message and change nothing', async (t) => {
  const app = await startApp(t);
  const todo = await createFull(app);
  for (const [field, values, message] of INVALID) {
    for (const value of values) {
      const label = `${field}=${JSON.stringify(value).slice(0, 40)}`;
      const posted = await app.request('POST', '/todos', { title: 'ok', [field]: value });
      assert.deepEqual(posted, error(400, message), `POST ${label}`);
      // A valid field beside the bad one must not be applied either.
      const other = field === 'priority' ? { status: 'DONE' } : { priority: 'LOW' };
      const patched = await app.request('PATCH', `/todos/${todo.id}`, { ...other, [field]: value });
      assert.deepEqual(patched, error(400, message), `PATCH ${label}`);
    }
  }
  assert.deepEqual((await app.request('GET', '/todos')).body, { data: [todo], total: 1, page: 1, limit: 20 });
});

test('AC5: the first bad field is reported, and a missing title comes first', async (t) => {
  const app = await startApp(t);
  const bad = { description: 1, status: 'x', priority: 'x', dueDate: 'x', categoryId: 'x' };
  assert.deepEqual(await app.request('POST', '/todos', bad), error(400, 'Title is required'));
  const messages = [BAD_BODY, BAD_STATUS, BAD_PRIORITY, BAD_DATE, BAD_CATEGORY];
  const names = Object.keys(bad);
  for (let i = 0; i < names.length; i += 1) {
    const body = { title: 'ok', ...Object.fromEntries(names.slice(i).map((name) => [name, bad[name]])) };
    assert.deepEqual(await app.request('POST', '/todos', body), error(400, messages[i]), names[i]);
  }
});

test('AC5: a bad body is checked before the todo, and the todo before its fields', async (t) => {
  const app = await startApp(t);
  const todo = await create(app, { title: 'Demo' });
  for (const body of ['{"title":', '[]', 'null', '"a"', '']) {
    assert.deepEqual(await app.request('POST', '/todos', body), error(400, BAD_BODY), `POST ${body}`);
    for (const id of [todo.id, '999']) {
      assert.deepEqual(await app.request('PATCH', `/todos/${id}`, body), error(400, BAD_BODY), `${id} ${body}`);
    }
  }
  assert.deepEqual(await app.request('PATCH', '/todos/999', { title: '' }), error(404, 'Todo not found'));
  assert.deepEqual((await app.request('GET', '/todos')).body, { data: [todo], total: 1, page: 1, limit: 20 });
});

test('AC5: unknown and badly formed todo ids give 404 Todo not found', async (t) => {
  const app = await startApp(t);
  await create(app, { title: 'Demo' });
  for (const id of ['2', '0', '-1', '01', '1.0', '1e0', 'abc', '1%20', '9'.repeat(400)]) {
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      const response = await app.request(method, `/todos/${id}`, method === 'PATCH' ? {} : undefined);
      assert.deepEqual(response, error(404, 'Todo not found'), `${method} ${id.slice(0, 20)}`);
    }
  }
  assert.equal((await app.request('GET', '/todos')).body.total, 1);
  assert.equal((await app.request('DELETE', '/todos/1')).status, 204);
  assert.deepEqual(await app.request('DELETE', '/todos/1'), error(404, 'Todo not found'));
  assert.deepEqual(await app.request('GET', '/todos/1'), error(404, 'Todo not found'));
});

test('AC5: a category in use gives 409 until no todo uses it', async (t) => {
  const app = await startApp(t);
  for (const name of ['Work', 'Home']) await app.request('POST', '/categories', { name });
  const first = await create(app, { title: 'a', categoryId: '1' });
  const second = await create(app, { title: 'b', categoryId: '1', status: 'DONE' });
  const inUse = error(409, 'Category is in use');
  assert.deepEqual(await app.request('DELETE', '/categories/1'), inUse);
  assert.equal((await app.request('GET', '/categories')).body.data.length, 2);
  assert.equal((await app.request('DELETE', '/categories/2')).status, 204, 'the unused one');
  await app.request('DELETE', `/todos/${first.id}`);
  assert.deepEqual(await app.request('DELETE', '/categories/1'), inUse);
  await app.request('PATCH', `/todos/${second.id}`, { categoryId: null });
  assert.equal((await app.request('DELETE', '/categories/1')).status, 204);
  assert.deepEqual(await app.request('POST', '/todos', { title: 'c', categoryId: '1' }), error(400, BAD_CATEGORY));
});

test('AC3: PATCH changes only the fields sent, keeps createdAt and updates updatedAt', async (t) => {
  const app = await startApp(t);
  let current = await createFull(app);
  const changes = [
    { priority: 'LOW' },
    { title: '  Renamed ' },
    { description: 'New text' },
    { status: 'DONE' },
    { dueDate: '2027-01-01' },
    {},
    { id: '9', createdAt: 'x', updatedAt: 'x', subtasks: [1], nope: true },
    { description: null },
    { dueDate: null },
    { categoryId: null },
    { categoryId: '1' },
  ];
  await nextSecond();
  for (const change of changes) {
    const response = await app.request('PATCH', `/todos/${current.id}`, change);
    assert.equal(response.status, 200, JSON.stringify(change));
    const expected = { ...current, updatedAt: response.body.updatedAt };
    for (const name of ['title', 'description', 'status', 'priority', 'dueDate', 'categoryId']) {
      if (change[name] !== undefined) expected[name] = name === 'title' ? change[name].trim() : change[name];
    }
    assert.deepEqual(response.body, expected, JSON.stringify(change));
    assert.match(response.body.updatedAt, TIMESTAMP);
    assert.ok(response.body.updatedAt > response.body.createdAt, JSON.stringify(change));
    assert.deepEqual((await app.request('GET', `/todos/${current.id}`)).body, response.body);
    current = response.body;
  }
  await nextSecond();
  const later = await app.request('PATCH', `/todos/${current.id}`, {});
  assert.ok(later.body.updatedAt > current.updatedAt, 'each PATCH moves updatedAt');
});

test('AC6: todos, their changes, deletions, category links and unused ids survive a restart', async (t) => {
  const app = await startApp(t);
  const full = await createFull(app);
  const plain = await create(app, { title: 'Études 🚀' });
  const gone = await create(app, { title: 'Gone' });
  await nextSecond();
  await app.request('PATCH', `/todos/${plain.id}`, { status: 'DONE', description: 'kept' });
  await app.request('DELETE', `/todos/${gone.id}`);
  const before = await app.request('GET', '/todos');
  assert.equal(before.body.total, 2);
  await app.restart();
  assert.deepEqual(await app.request('GET', '/todos'), before);
  assert.deepEqual(await app.request('GET', `/todos/${full.id}`), { status: 200, body: full });
  assert.deepEqual(await app.request('DELETE', `/categories/${full.categoryId}`), error(409, 'Category is in use'));
  assert.equal((await create(app, { title: 'New' })).id, '4');
});
