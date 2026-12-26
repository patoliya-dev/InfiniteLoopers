// Workspace check that costs no model tokens: npm run doctor
// Tools an app needs are checked per ticket, by the analyst.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const run = (cmd) => execSync(cmd, { stdio: 'pipe', timeout: 20000 }).toString().trim();
const checkToken = async () => {
  const headers = { Authorization: `Bearer ${process.env.GITHUB_PERSONAL_ACCESS_TOKEN}`, 'User-Agent': 'doctor' };
  const { ok } = await fetch('https://api.github.com/user', { headers, signal: AbortSignal.timeout(10000) });
  if (!ok) throw 1;
};

// The last field marks optional checks: they warn but never block a ticket.
const checks = [
  ['Node >= 22.20', () => { const [a, b] = process.versions.node.split('.').map(Number); if (a < 22 || (a === 22 && b < 20)) throw 1; }, 'Install Node 22.20 or newer'],
  ['GitHub token works', checkToken, 'No pull request will be opened. Set GITHUB_PERSONAL_ACCESS_TOKEN (pasted once), then restart the editor', 'optional'],
  ['Git remote reachable', () => run('git ls-remote --heads origin'), 'The branch cannot be pushed. Check your SSH key', 'optional'],
  ['OpenSpec installed', () => run('npx --no-install openspec --version'), 'Run: npm install'],
  ['OpenSpec skills', () => { if (!existsSync('.claude/skills/openspec-propose/SKILL.md')) throw 1; }, 'Run: npx openspec init --tools claude'],
];

let failed = 0;
for (const [name, check, fix, optional] of checks) {
  try { await check(); console.log(`ok   ${name}`); }
  catch {
    if (!optional) failed++;
    console.log(`${optional ? 'WARN' : 'FAIL'} ${name} -> ${fix}`);
  }
}
console.log('MCP servers: check with /mcp inside Claude Code');
process.exit(failed ? 1 : 0);
