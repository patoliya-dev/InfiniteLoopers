import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const BAD = {
  status: 'Invalid status. Allowed values: TODO, IN_PROGRESS, DONE',
  priority: 'Invalid priority. Allowed values: LOW, MEDIUM, HIGH',
  overdue: 'Invalid overdue. Allowed values: true, false',
  sort: 'Invalid sort. Allowed values: createdAt, dueDate, priority',
  order: 'Invalid order. Allowed values: asc, desc',
  page: 'Invalid page. Use a number from 1',
  limit: 'Invalid limit. Use a number from 1 to 100',
};

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function seed(t, todos) {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  for (const todo of todos) assert.equal((await app.request('POST', '/todos', todo)).status, 201);
  return app;
}

async function titles(app, query) {
  const { status, body } = await app.request('GET', `/todos?${query}`);
  assert.equal(status, 200, `${query} ${JSON.stringify(body)}`);
  return body.data.map((todo) => todo.title);
}

const FILTERED = [
  { title: 'a', description: 'Demo notes', priority: 'HIGH', dueDate: day(-2), categoryId: '1' },
  { title: 'b DEMO', priority: 'HIGH', status: 'DONE', dueDate: day(-2) },
  { title: 'c 100%', priority: 'LOW', status: 'IN_PROGRESS', dueDate: day(0) },
  { title: 'd a_b', description: 'ÉCOLE', priority: 'HIGH', status: 'IN_PROGRESS', dueDate: day(2) },
  { title: 'e' },
];

const FILTERS = [
  ['status=TODO', ['a', 'e']],
  ['status=in_progress', ['c 100%', 'd a_b']],
  ['status=Done', ['b DEMO']],
  ['priority=high', ['a', 'b DEMO', 'd a_b']],
  ['categoryId=1', ['a']],
  ['search=DEMO', ['a', 'b DEMO']],
  ['search=%C3%A9cole', ['d a_b']],
  ['search=%25', ['c 100%']],
  ['search=_', ['d a_b']],
  ['search=a+b', []],
  ['search=', ['a', 'b DEMO', 'c 100%', 'd a_b', 'e']],
  ['search=%27%20OR%201%3D1', []],
  ['overdue=true', ['a']],
  ['overdue=false', ['a', 'b DEMO', 'c 100%', 'd a_b', 'e']],
  ['status=in_progress&priority=high', ['d a_b']],
  ['status=TODO&priority=HIGH&categoryId=1&search=notes&overdue=true', ['a']],
  ['status=DONE&overdue=true', []],
  ['unknown=1&status=DONE&status=TODO', ['b DEMO']],
];

test('filters work alone and together', async (t) => {
  const app = await seed(t, FILTERED);
  for (const [query, expected] of FILTERS) assert.deepEqual(await titles(app, query), expected, query);
});

test('an unknown or badly formed category gives an empty list', async (t) => {
  const app = await seed(t, FILTERED);
  for (const id of ['99', 'abc', '', '01', '99999999999999999999']) {
    assert.deepEqual(await app.request('GET', `/todos?categoryId=${id}`), {
      status: 200,
      body: { data: [], total: 0, page: 1, limit: 20 },
    });
  }
});

const SORTED = [
  { title: 'medium', dueDate: '2027-02-01' },
  { title: 'high', priority: 'HIGH' },
  { title: 'low', priority: 'LOW', dueDate: '2027-01-01' },
  { title: 'high 2', priority: 'HIGH', dueDate: '2027-02-01' },
  { title: 'low 2', priority: 'LOW' },
];

const SORTS = [
  ['', ['medium', 'high', 'low', 'high 2', 'low 2']],
  ['order=desc', ['low 2', 'high 2', 'low', 'high', 'medium']],
  ['sort=createdAt&order=asc', ['medium', 'high', 'low', 'high 2', 'low 2']],
  ['sort=priority', ['low', 'low 2', 'medium', 'high', 'high 2']],
  ['sort=priority&order=desc', ['high', 'high 2', 'medium', 'low', 'low 2']],
  ['sort=dueDate', ['low', 'medium', 'high 2', 'high', 'low 2']],
  ['sort=dueDate&order=desc', ['medium', 'high 2', 'low', 'high', 'low 2']],
];

test('todos are sorted, with undated ones last and ties in creation order', async (t) => {
  const app = await seed(t, SORTED);
  for (const [query, expected] of SORTS) assert.deepEqual(await titles(app, query), expected, query);
});

test('pages are cut from the filtered and sorted list, with the total of all matches', async (t) => {
  const app = await seed(t, SORTED);
  const page = async (query) => {
    const { body } = await app.request('GET', `/todos?${query}`);
    return { ...body, data: body.data.map((todo) => todo.title) };
  };
  assert.deepEqual(await page('page=2&limit=2'), { data: ['low', 'high 2'], total: 5, page: 2, limit: 2 });
  assert.deepEqual(await page('page=3&limit=2'), { data: ['low 2'], total: 5, page: 3, limit: 2 });
  assert.deepEqual(await page('page=4&limit=2'), { data: [], total: 5, page: 4, limit: 2 });
  assert.deepEqual(await page('page=9007199254740991&limit=100'), {
    data: [],
    total: 5,
    page: 9007199254740991,
    limit: 100,
  });
  assert.deepEqual(await page('priority=high&sort=dueDate&page=2&limit=1'), {
    data: ['high'],
    total: 2,
    page: 2,
    limit: 1,
  });
});

test('a page holds 20 todos by default and at most 100', async (t) => {
  const app = await seed(t, Array.from({ length: 101 }, (_, index) => ({ title: `${index + 1}` })));
  const first = (await app.request('GET', '/todos')).body;
  assert.deepEqual([first.data.length, first.total, first.page, first.limit], [20, 101, 1, 20]);
  assert.equal((await titles(app, 'limit=1')).length, 1);
  assert.equal((await titles(app, 'limit=100')).length, 100);
  assert.deepEqual(await titles(app, 'limit=100&page=2'), ['101']);
});

const INVALID = {
  status: ['OPEN', ''],
  priority: ['URGENT', ''],
  overdue: ['yes', 'TRUE', ''],
  sort: ['title', 'duedate', ''],
  order: ['up', 'ASC', ''],
  page: ['0', '', 'abc', '1.5', '-1', '01', '9007199254740992'],
  limit: ['0', '101', '', 'abc', '1.5', '-1'],
};

test('invalid parameters give their message, the first in the listed order', async (t) => {
  const app = await startApp(t);
  const error = (name) => ({ status: 400, body: { error: BAD[name] } });
  for (const [name, values] of Object.entries(INVALID)) {
    for (const value of values) {
      assert.deepEqual(await app.request('GET', `/todos?${name}=${value}`), error(name), `${name}=${value}`);
    }
  }
  const names = Object.keys(BAD);
  for (const [index, name] of names.entries()) {
    const query = names.slice(index).reverse().map((each) => `${each}=x`).join('&');
    assert.deepEqual(await app.request('GET', `/todos?${query}`), error(name), query);
  }
});
