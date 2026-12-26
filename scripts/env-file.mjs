// Shared by setup, doctor and the MCP headers script. Never prints values.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const readEnv = (folder) => {
  const file = join(folder, '.env');
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
};

// Reads .env.example: the comment above a setting explains it.
// A comment that starts with "Optional" makes it optional. A value is its default.
export function readExample(folder) {
  const file = join(folder, '.env.example');
  if (!existsSync(file)) return [];
  const settings = [];
  let help = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const setting = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/);
    if (setting) {
      const name = setting[1];
      settings.push({ name, help, fallback: parseEnv(line)[name] ?? '', optional: /^optional/i.test(help[0] ?? '') });
      help = [];
    } else if (line.startsWith('#')) help.push(line.replace(/^#+\s*/, ''));
    else help = [];
  }
  return settings;
}
