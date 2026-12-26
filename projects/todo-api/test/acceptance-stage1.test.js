import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { test } from 'node:test';
import { startApp } from './helpers.js';

const APP = resolve(import.meta.dirname, '..');
const error = (status, message) => ({ status, body: { error: message } });

test('AC1: category endpoints work as described, ignoring query strings and unknown fields', async (t) => {
  const app = await startApp(t);
  const created = await app.request('POST', '/categories?x=1', { name: 'Work', id: 'abc', createdAt: 'now' });
  assert.deepEqual(created, { status: 201, body: { id: '1', name: 'Work' } });
  assert.deepEqual(await app.request('GET', '/categories?page=2'), { status: 200, body: { data: [created.body] } });
  assert.deepEqual(await app.request('DELETE', '/categories/1?force=true'), { status: 204, body: undefined });
  assert.deepEqual(await app.request('GET', '/categories'), { status: 200, body: { data: [] } });
});

test('AC1: odd but valid names are stored and returned exactly', async (t) => {
  const app = await startApp(t);
  const names = ["Robert'); DROP TABLE categories;--", '100% _done_', 'Два слова', '🚀', 'a'.repeat(5000)];
  for (const name of names) {
    const response = await app.request('POST', '/categories', { name });
    assert.equal(response.status, 201, name.slice(0, 30));
    assert.equal(response.body.name, name);
  }
  const listed = await app.request('GET', '/categories');
  assert.deepEqual(listed.body.data.map((category) => category.name), names);
});

test('AC1: concurrent creates of one name make a single category', async (t) => {
  const app = await startApp(t);
  const responses = await Promise.all(
    Array.from({ length: 20 }, (_, i) => app.request('POST', '/categories', { name: i % 2 ? 'work' : 'WORK' })),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, ...Array(19).fill(409)]);
  assert.equal((await app.request('GET', '/categories')).body.data.length, 1);
});

test('AC5: every wrong type or blank name gives 400 Category name is required', async (t) => {
  const app = await startApp(t);
  for (const name of [true, false, 0, [], ['Work'], {}, { a: 1 }, '\t\n', '\u00a0\u3000']) {
    const response = await app.request('POST', '/categories', { name });
    assert.deepEqual(response, error(400, 'Category name is required'), JSON.stringify(name));
  }
  assert.deepEqual((await app.request('GET', '/categories')).body, { data: [] });
});

test('AC5: non-English and padded duplicates give 409 Category already exists', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Δοκιμή' });
  for (const name of ['ΔΟΚΙΜΉ', '\t δοκιμή \n']) {
    assert.deepEqual(await app.request('POST', '/categories', { name }), error(409, 'Category already exists'), name);
  }
});

test('AC5: bad bodies give 400 Invalid request body, up to and over the size limit', async (t) => {
  const app = await startApp(t);
  for (const body of ['{', '{"name":"Work",}', "{'name':'Work'}", '42', 'true', 'name=Work', '   ']) {
    assert.deepEqual(await app.request('POST', '/categories', body), error(400, 'Invalid request body'), body);
  }
  const sized = (bytes) => JSON.stringify({ name: 'a'.repeat(bytes - '{"name":""}'.length) });
  assert.equal((await app.request('POST', '/categories', sized(1024 * 1024))).status, 201);
  assert.deepEqual(
    await app.request('POST', '/categories', sized(1024 * 1024 + 1)),
    error(400, 'Invalid request body'),
  );
});

test('AC5: unknown and badly formed ids give 404 Category not found', async (t) => {
  const app = await startApp(t);
  await app.request('POST', '/categories', { name: 'Work' });
  for (const id of ['0', '-1', '1e0', '0x1', '%31', '%', 'null', '1%20OR%201=1', '9007199254740993']) {
    assert.deepEqual(await app.request('DELETE', `/categories/${id}`), error(404, 'Category not found'), id);
  }
  assert.equal((await app.request('DELETE', '/categories/1')).status, 204);
  assert.deepEqual(await app.request('DELETE', '/categories/1'), error(404, 'Category not found'));
});

test('AC5: unknown paths and methods give 404 Not found', async (t) => {
  const app = await startApp(t);
  for (const [method, path] of [
    ['GET', '/'],
    ['DELETE', '/categories'],
    ['DELETE', '/categories/'],
    ['DELETE', '/categories/1/x'],
    ['PATCH', '/categories/1'],
    ['GET', '/Categories'],
  ]) {
    assert.deepEqual(await app.request(method, path), error(404, 'Not found'), `${method} ${path}`);
  }
});

test('AC5: a client that drops mid-body changes nothing and the app keeps serving', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'todo-api-drop-'));
  const server = await run(t, process.execPath, [join(APP, 'src/server.js')], {
    PORT: '0',
    DB_PATH: join(folder, 'todos.db'),
  });
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const socket = connect(server.port, '127.0.0.1');
  await once(socket, 'connect');
  socket.write('POST /categories HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n{"name":"Work"}');
  await new Promise((done) => setTimeout(done, 100));
  socket.destroy();
  await new Promise((done) => setTimeout(done, 100));
  const response = await fetch(`http://127.0.0.1:${server.port}/categories`);
  assert.deepEqual(await response.json(), { data: [] });
});

test('AC6: names, order, deletions, uniqueness and unused ids survive two restarts', async (t) => {
  const app = await startApp(t);
  for (const name of ['Work', 'Études', 'Gone']) await app.request('POST', '/categories', { name });
  await app.request('DELETE', '/categories/3');
  const before = await app.request('GET', '/categories');
  await app.restart();
  await app.restart();
  assert.deepEqual(await app.request('GET', '/categories'), before);
  assert.deepEqual(
    await app.request('POST', '/categories', { name: 'études' }),
    error(409, 'Category already exists'),
  );
  assert.equal((await app.request('POST', '/categories', { name: 'New' })).body.id, '4');
});

// A copy of the app as a fresh clone would have it: no dependencies, data or .env.
function freshClone(t) {
  const folder = mkdtempSync(join(tmpdir(), 'todo-api-clone-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const clone = join(folder, 'todo-api');
  cpSync(APP, clone, {
    recursive: true,
    filter: (source) => !['node_modules', 'data', '.env'].includes(basename(source)),
  });
  return { folder, clone };
}

// Runs a command and waits until it says which port it listens on.
async function run(t, command, args, settings, cwd) {
  const env = { ...process.env, ...settings };
  for (const [name, value] of Object.entries(settings)) if (value === undefined) delete env[name];
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill();
    await once(child, 'exit');
  });
  const port = await new Promise((done, fail) => {
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/Listening on port (\d+)/);
      if (match) done(Number(match[1]));
    });
    child.once('exit', (code) => fail(new Error(`exited with code ${code}: ${output}`)));
  });
  return { port };
}

const portIsFree = (port) =>
  new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, () => probe.close(() => done(true)));
  });

test('AC7: start.sh in a fresh clone, run from another folder, listens on 8080 by default', async (t) => {
  if (!(await portIsFree(8080))) return t.skip('port 8080 is in use');
  const { folder, clone } = freshClone(t);
  const server = await run(t, join(clone, 'start.sh'), [], { PORT: undefined, DB_PATH: undefined }, folder);
  assert.equal(server.port, 8080);
  const response = await fetch('http://127.0.0.1:8080/categories');
  assert.deepEqual(await response.json(), { data: [] });
});

test('AC7: the README names the start and test commands and port 8080', () => {
  const readme = readFileSync(join(APP, 'README.md'), 'utf8');
  for (const text of ['./start.sh', './test.sh', '8080']) assert.ok(readme.includes(text), text);
});

test('AC8: test.sh in a fresh clone, run from another folder, exits 0 on pass and non-zero on failure', (t) => {
  const { folder, clone } = freshClone(t);
  // Replace the suite so that test.sh does not run this test again.
  rmSync(join(clone, 'test'), { recursive: true });
  mkdirSync(join(clone, 'test'));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const runWith = (body) => {
    writeFileSync(join(clone, 'test/probe.test.js'), `import { test } from 'node:test';\ntest('probe', () => {${body}});\n`);
    return spawnSync(join(clone, 'test.sh'), [], { cwd: folder, env }).status;
  };
  assert.equal(runWith(''), 0);
  assert.notEqual(runWith("throw new Error('boom');"), 0);
});
