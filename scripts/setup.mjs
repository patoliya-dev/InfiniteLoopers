// Asks for missing settings and saves them in a private .env file.
//   npm run setup                            workspace keys
//   npm run setup -- projects/<app>          one app's settings
//   npm run setup -- <folder> --all          ask again for everything
//   npm run setup -- <folder> --check        only list what is missing (used by agents)
import { chmodSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { readEnv, readExample } from './env-file.mjs';

const args = process.argv.slice(2);
const folder = args.find((arg) => !arg.startsWith('--')) ?? '.';
if (!existsSync(folder)) {
  console.error(`No such folder: ${folder}`);
  process.exit(2);
}
const settings = readExample(folder);
const saved = readEnv(folder);
const command = `npm run setup${folder === '.' ? '' : ` -- ${folder}`}`;

if (args.includes('--check')) {
  const missing = settings.filter(({ name, fallback }) => !(saved[name] || process.env[name] || fallback));
  for (const { name, optional, help } of missing) console.log(`${optional ? 'OPTIONAL' : 'MISSING'} ${name}${help.length ? `: ${help.join(' ')}` : ''}`);
  const blocked = missing.some(({ optional }) => !optional);
  console.log(missing.length ? `To add them, run in a terminal: ${command}` : 'All settings are present.');
  process.exit(blocked ? 1 : 0);
}

if (!process.stdin.isTTY) {
  console.error(`Run this in a terminal, so keys stay out of the chat: ${command}`);
  process.exit(2);
}

const problemWith = (name, value) => {
  if (/['\r\n]/.test(value)) return 'It cannot contain a single quote or a line break.';
  if ((value.match(/github_pat_|gh[a-z]_/g) ?? []).length > 1) return 'It looks pasted more than once.';
  if (name === 'GITHUB_PERSONAL_ACCESS_TOKEN' && !/^(github_pat_|gh[a-z]_)\w+$/.test(value)) return 'It does not look like a GitHub token.';
};

let hidden = false;
const output = new Writable({ write(chunk, encoding, done) { if (!hidden) process.stdout.write(chunk, encoding); done(); } });
const prompt = createInterface({ input: process.stdin, output, terminal: true });
prompt.on('SIGINT', () => { console.log('\nStopped. Nothing was saved.'); process.exit(130); });

const ask = async (label, secret) => {
  if (secret) process.stdout.write(label);
  hidden = secret;
  const answer = (await prompt.question(secret ? '' : label)).trim();
  hidden = false;
  if (secret) process.stdout.write('\n');
  return answer;
};

const todo = settings.filter(({ name }) => args.includes('--all') || !saved[name]);
if (!todo.length) console.log('All settings are already saved. Use --all to change them.');
for (const { name, help, fallback, optional } of todo) {
  const secret = /TOKEN|SECRET|PASSWORD|KEY|AUTH|CREDENTIAL/i.test(name);
  const current = saved[name] || fallback;
  const hint = saved[name] ? 'Enter keeps the saved value' : fallback ? `Enter uses ${fallback}` : optional ? 'Enter skips' : 'required';
  console.log(`\n${name}${help.length ? `\n  ${help.join('\n  ')}` : ''}`);
  for (;;) {
    const value = (await ask(`  Value (${hint}${secret ? ', hidden' : ''}): `, secret)) || current;
    const problem = value ? problemWith(name, value) : optional ? undefined : 'This one is required.';
    if (problem) { console.log(`  ${problem} Try again.`); continue; }
    if (value) saved[name] = value;
    break;
  }
}
prompt.close();

const file = join(folder, '.env');
const quote = (value) => (/^[\w./:@%+,=-]*$/.test(value) ? value : `'${value}'`);
writeFileSync(file, Object.entries(saved).map(([name, value]) => `${name}=${quote(value)}\n`).join(''), { mode: 0o600 });
chmodSync(file, 0o600);
console.log(`\nSaved to ${file}. Git ignores this file.`);
if (folder === '.') console.log('In Claude Code, open /mcp and reconnect github, and sign in to atlassian if you have not yet. Then run: npm run doctor');
