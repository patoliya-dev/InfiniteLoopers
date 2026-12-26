// Claude Code runs this on each GitHub MCP connection (headersHelper in .mcp.json).
// It prints the sign-in header from the private .env file, or {} if no token is saved.
import { join } from 'node:path';
import { readEnv } from './env-file.mjs';

const token = readEnv(join(import.meta.dirname, '..')).GITHUB_PERSONAL_ACCESS_TOKEN;
console.log(JSON.stringify(token ? { Authorization: `Bearer ${token}` } : {}));
