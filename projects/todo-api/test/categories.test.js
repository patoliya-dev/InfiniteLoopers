import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

test('create, list in creation order and delete categories', async (t) => {
  const app = await startApp(t);
  assert.deepEqual(await app.request('GET', '/categories'), { status: 200, body: { data: [] } });

  const work = await app.request('POST', '/categories', { name: '  Work ', id: '99', extra: true });
  assert.equal(work.status, 201);
  assert.deepEqual(work.body, { id: '1', name: 'Work' });
  const home = await app.request('POST', '/categories', { name: 'Home' });

  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [work.body, home.body] });

  assert.deepEqual(await app.request('DELETE', `/categories/${home.body.id}`), { status: 204, body: undefined });
  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [work.body] });

  const next = await app.request('POST', '/categories', { name: 'Home' });
  assert.equal(next.body.id, '3', 'ids are never reused');
});

test('a missing or blank name gives 400', async (t) => {
  const app = await startApp(t);
  for (const body of [{}, { name: null }, { name: 5 }, { name: '' }, { name: '   ' }]) {
    const response = await app.request('POST', '/categories', body);
    assert.deepEqual(response, { status: 400, body: { error: 'Category name is required' } }, JSON.stringify(body));
  }
  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [] });
});

test('a duplicate name in any case gives 409', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  await app.request('POST', '/categories', { name: 'Études' });
  for (const name of ['work', ' WORK ', 'études']) {
    const response = await app.request('POST', '/categories', { name });
    assert.deepEqual(response, { status: 409, body: { error: 'Category already exists' } }, name);
  }
  assert.equal((await app.request('GET', '/categories')).body.data.length, 2);
});

test('deleting an unknown or badly formed id gives 404', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  for (const id of ['999', 'abc', '01', '1.0', '99999999999999999999']) {
    const response = await app.request('DELETE', `/categories/${id}`);
    assert.deepEqual(response, { status: 404, body: { error: 'Category not found' } }, id);
  }
  assert.equal((await app.request('GET', '/categories')).body.data.length, 1);
});

test('categories survive a restart', async (t) => {
  const app = await startApp(t);
  const work = await app.request('POST', '/categories', { name: 'Work' });
  await app.restart();
  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [work.body] });
});
