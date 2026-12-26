// Starts the real server on a free port with a temporary database.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const SERVER = resolve(import.meta.dirname, '../src/server.js');

async function launch(dbPath) {
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0', DB_PATH: dbPath },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const port = await new Promise((done, fail) => {
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/Listening on port (\d+)/);
      if (match) done(match[1]);
    });
    child.once('exit', (code) => fail(new Error(`server exited with code ${code}`)));
  });
  return { child, url: `http://127.0.0.1:${port}` };
}

async function kill(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill();
  await once(child, 'exit');
}

export async function startApp(t) {
  const folder = mkdtempSync(join(tmpdir(), 'todo-api-'));
  const dbPath = join(folder, 'todos.db');
  let server = await launch(dbPath);
  t.after(async () => {
    await kill(server.child);
    rmSync(folder, { recursive: true, force: true });
  });

  return {
    // A string body is sent as it is, anything else as JSON.
    async request(method, path, body) {
      const response = await fetch(server.url + path, {
        method,
        body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : undefined };
    },
    async restart() {
      await kill(server.child);
      server = await launch(dbPath);
    },
  };
}
