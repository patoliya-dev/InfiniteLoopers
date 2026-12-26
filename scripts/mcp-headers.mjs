// Claude Code runs this on each MCP connection (headersHelper in .mcp.json).
// It prints sign-in headers from the private .env file, or {} to use the default sign-in.
import { join } from 'node:path';
import { readEnv } from './env-file.mjs';

const env = readEnv(join(import.meta.dirname, '..'));
const authorization = {
  github: () => env.GITHUB_PERSONAL_ACCESS_TOKEN && `Bearer ${env.GITHUB_PERSONAL_ACCESS_TOKEN}`,
  atlassian: () => env.ATLASSIAN_EMAIL && env.ATLASSIAN_API_TOKEN
    && `Basic ${Buffer.from(`${env.ATLASSIAN_EMAIL}:${env.ATLASSIAN_API_TOKEN}`).toString('base64')}`,
}[process.env.CLAUDE_CODE_MCP_SERVER_NAME]?.();
console.log(JSON.stringify(authorization ? { Authorization: authorization } : {}));
