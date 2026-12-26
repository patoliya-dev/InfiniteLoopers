import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './helpers.js';

test('unknown routes and methods give 404 Not found', async (t) => {
  const app = await startApp(t);
  for (const [method, path] of [['GET', '/nope'], ['PUT', '/categories'], ['GET', '/categories/1'], ['GET', '//']]) {
    const response = await app.request(method, path);
    assert.deepEqual(response, { status: 404, body: { error: 'Not found' } }, `${method} ${path}`);
  }
});

test('a body that is not a JSON object gives 400 Invalid request body', async (t) => {
  const app = await startApp(t);
  const tooLarge = JSON.stringify({ name: 'a'.repeat(1024 * 1024) });
  for (const body of ['{"name":', '[]', 'null', '"Work"', '', tooLarge]) {
    const response = await app.request('POST', '/categories', body);
    assert.deepEqual(response, { status: 400, body: { error: 'Invalid request body' } }, body.slice(0, 20));
  }
  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [] });
});
