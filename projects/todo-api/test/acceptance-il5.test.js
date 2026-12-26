// IL-5: search, filters, sorting and pagination on GET /todos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function create(app, todo) {
  const { status, body } = await app.request('POST', '/todos', todo);
  assert.equal(status, 201, JSON.stringify(body));
  return body;
}

async function list(app, query = '') {
  const { status, body } = await app.request('GET', `/todos?${query}`);
  assert.equal(status, 200, `${query} ${JSON.stringify(body)}`);
  return body;
}

const titles = async (app, query) => (await list(app, query)).data.map((todo) => todo.title);

test('AC1: each filter alone and several together, following later changes', async (t) => {
  const app = await startApp(t);
  const work = (await app.request('POST', '/categories', { name: 'Work' })).body.id;
  const home = (await app.request('POST', '/categories', { name: 'Home' })).body.id;
  const base = { priority: 'HIGH', categoryId: work, dueDate: day(-1), description: 'needle' };
  // Each of the others misses exactly one of the combined filters.
  const all = await create(app, { ...base, title: 'all' });
  await create(app, { ...base, title: 'wrong status', status: 'IN_PROGRESS' });
  await create(app, { ...base, title: 'wrong priority', priority: 'LOW' });
  await create(app, { ...base, title: 'wrong category', categoryId: home });
  await create(app, { ...base, title: 'wrong text', description: null });
  await create(app, { ...base, title: 'due today', dueDate: day(0) });

  assert.deepEqual(await titles(app, 'status=IN_PROGRESS'), ['wrong status']);
  assert.deepEqual(await titles(app, 'priority=LOW'), ['wrong priority']);
  assert.deepEqual(await titles(app, `categoryId=${home}`), ['wrong category']);
  assert.deepEqual(await titles(app, 'search=wrong+t'), ['wrong text']);
  assert.equal((await list(app, 'overdue=true')).total, 5);
  const combined = `status=TODO&priority=HIGH&categoryId=${work}&search=needle&overdue=true`;
  assert.deepEqual(await titles(app, combined), ['all']);

  assert.equal((await app.request('PATCH', `/todos/${all.id}`, { status: 'DONE' })).status, 200);
  assert.deepEqual(await titles(app, combined), []);
  // A filtered item has the same shape as the single read.
  const [found] = (await list(app, 'status=DONE')).data;
  assert.deepEqual(found, (await app.request('GET', `/todos/${all.id}`)).body);
});

test('AC2: status, priority and search ignore case', async (t) => {
  const app = await startApp(t);
  await create(app, { title: 'Über REPORT', status: 'IN_PROGRESS', priority: 'MEDIUM' });
  await create(app, { title: 'other', description: 'Quarterly Figures' });
  for (const query of ['status=iN_pRoGrEsS', 'priority=Medium&status=in_progress', 'search=%C3%BCber+report']) {
    assert.deepEqual(await titles(app, query), ['Über REPORT'], query);
  }
  assert.deepEqual(await titles(app, 'search=qUARTERLY+fIGURES'), ['other']);
});

test('AC3: priority sorts LOW, MEDIUM, HIGH, and the reverse in desc', async (t) => {
  const app = await startApp(t);
  for (const priority of ['HIGH', 'LOW', 'MEDIUM']) await create(app, { title: priority, priority });
  assert.deepEqual(await titles(app, 'sort=priority'), ['LOW', 'MEDIUM', 'HIGH']);
  assert.deepEqual(await titles(app, 'sort=priority&order=asc'), ['LOW', 'MEDIUM', 'HIGH']);
  assert.deepEqual(await titles(app, 'sort=priority&order=desc'), ['HIGH', 'MEDIUM', 'LOW']);
});

test('AC4: undated todos come last in both orders and ties keep creation order', async (t) => {
  const app = await startApp(t);
  const first = await create(app, { title: '1' });
  await create(app, { title: '2', dueDate: '2027-05-01' });
  await create(app, { title: '3' });
  await create(app, { title: '4', dueDate: '2026-01-01' });
  await create(app, { title: '5', dueDate: '2027-05-01' });
  // An update must not move a todo among its ties.
  assert.equal((await app.request('PATCH', `/todos/${first.id}`, { description: 'changed' })).status, 200);
  assert.deepEqual(await titles(app, 'sort=dueDate'), ['4', '2', '5', '1', '3']);
  assert.deepEqual(await titles(app, 'sort=dueDate&order=desc'), ['2', '5', '4', '1', '3']);
});

test('AC5: walking the pages returns every match once, with the right total', async (t) => {
  const app = await startApp(t);
  assert.deepEqual(await list(app), { data: [], total: 0, page: 1, limit: 20 });
  for (let index = 1; index <= 23; index += 1) {
    await create(app, { title: `${index}`, priority: index <= 21 ? 'HIGH' : 'LOW' });
  }
  const seen = [];
  for (const page of [1, 2, 3, 4, 5]) {
    const body = await list(app, `priority=HIGH&limit=5&page=${page}`);
    assert.deepEqual([body.total, body.page, body.limit], [21, page, 5]);
    seen.push(...body.data.map((todo) => todo.title));
  }
  assert.deepEqual(seen, Array.from({ length: 21 }, (_, index) => `${index + 1}`));
  assert.deepEqual(await list(app, 'priority=HIGH&limit=5&page=6'), { data: [], total: 21, page: 6, limit: 5 });
  assert.deepEqual(await titles(app, 'page=2'), ['21', '22', '23']);
});

const INVALID = [
  ['status', 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE', ['OPEN', '', '+TODO', 'TODO,DONE']],
  ['priority', 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH', ['URGENT', '', '1', 'LOW,HIGH']],
  ['overdue', 'Invalid overdue. Allowed values: true, false', ['1', '', 'False']],
  ['sort', 'Invalid sort. Allowed values: createdAt, dueDate, priority', ['id', '', 'due_date', '__proto__', 'toString']],
  ['order', 'Invalid order. Allowed values: asc, desc', ['ascending', '', 'constructor']],
  ['page', 'Invalid page. Use a number from 1', ['0', '-2', '2.0', '1e2', '0x1', '+1', '', '9'.repeat(400)]],
  ['limit', 'Invalid limit. Use a number from 1 to 100', ['0', '101', '1000', '2.0', '1e1', 'Infinity', '']],
];

test('AC6: every invalid value gives 400 with its message', async (t) => {
  const app = await startApp(t);
  await create(app, { title: 'one' });
  for (const [name, message, values] of INVALID) {
    for (const value of values) {
      const response = await app.request('GET', `/todos?${name}=${value}`);
      assert.deepEqual(response, { status: 400, body: { error: message } }, `${name}=${value}`);
    }
    // A name without "=" is an empty value.
    assert.deepEqual(await app.request('GET', `/todos?${name}`), { status: 400, body: { error: message } }, name);
  }
});

test('AC6: a badly encoded or control character search never fails', async (t) => {
  const app = await startApp(t);
  await create(app, { title: 'plain' });
  for (const query of ['search=%', 'search=%zz', 'search=%00', `search=${'a'.repeat(5000)}`, '&&&=&']) {
    assert.equal((await app.request('GET', `/todos?${query}`)).status, 200, query.slice(0, 40));
  }
});

test('AC7: an unknown categoryId gives 200 and an empty list', async (t) => {
  const app = await startApp(t);
  const gone = (await app.request('POST', '/categories', { name: 'Temp' })).body.id;
  assert.equal((await app.request('DELETE', `/categories/${gone}`)).status, 204);
  await create(app, { title: 'uncategorised' });
  for (const id of [gone, '12345', '-1', '1.5', 'null', '%27']) {
    assert.deepEqual(await list(app, `categoryId=${id}`), { data: [], total: 0, page: 1, limit: 20 }, id);
  }
});

test('AC8: filtered, sorted and paged results are the same after a restart', async (t) => {
  const app = await startApp(t);
  await create(app, { title: 'École a', priority: 'LOW', dueDate: day(-3) });
  await create(app, { title: 'École b', priority: 'HIGH', dueDate: day(-3) });
  await create(app, { title: 'École c' });
  const query = 'search=%C3%A9cole&overdue=true&sort=priority&order=desc&limit=1&page=2';
  const before = await list(app, query);
  assert.deepEqual([before.data.map((todo) => todo.title), before.total], [['École a'], 2]);
  await app.restart();
  assert.deepEqual(await list(app, query), before);
});
