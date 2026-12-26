// Safety hooks, set up in .claude/settings.json. Claude Code runs this before each action.
// - App code can only change after an engineer approves the ticket's spec.
// - Commits only go through on a ticket branch, with that approval and passing tests.
// Exit code 2 blocks the action and shows the reason to the agent.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
const block = (reason) => { console.error(`Blocked: ${reason}`); process.exit(2); };

const approvalFile = () => resolve(root, git('rev-parse', '--git-path', 'ticket-approval.json'));
const branch = () => git('branch', '--show-current');
const isTicket = (name) => /^[A-Z][A-Z0-9_]*-\d+$/.test(name);

// The spec's fingerprint. tasks.md and handoffs.md are left out because they change during the build.
function specFingerprint(ticket) {
  const isChange = new RegExp(`^(\\d{4}-\\d\\d-\\d\\d-)?${ticket.toLowerCase()}(-|$)`);
  const list = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  const changes = join(root, 'openspec/changes');
  const folder = [changes, join(changes, 'archive')].flatMap((dir) => list(dir).filter((name) => isChange.test(name)).map((name) => join(dir, name)))[0];
  if (!folder || !existsSync(join(folder, 'proposal.md'))) return undefined;
  const specs = list(join(folder, 'specs')).length ? readdirSync(join(folder, 'specs'), { recursive: true }).filter((name) => name.endsWith('.md')).map((name) => join('specs', name)) : [];
  const hash = createHash('sha256');
  for (const name of ['proposal.md', 'design.md', ...specs.sort()]) {
    if (existsSync(join(folder, name))) hash.update(`${name}\n`).update(readFileSync(join(folder, name)));
  }
  return hash.digest('hex');
}

function requireApproval() {
  const ticket = branch();
  if (ticket === 'main') block('app code never changes on main. Run /build-ticket <TICKET-ID>, which creates a branch.');
  if (!isTicket(ticket)) return;
  const spec = specFingerprint(ticket);
  if (!spec) block(`${ticket} has no spec yet. Write it and get it approved first.`);
  const approvals = existsSync(approvalFile()) ? JSON.parse(readFileSync(approvalFile(), 'utf8')) : {};
  if (approvals[ticket] !== spec) block(`the current spec for ${ticket} is not approved. Show it to the engineer and ask them to reply "approve ${ticket}". Only their own message counts.`);
}

function onPrompt({ prompt = '' }) {
  const text = prompt.replace(/<(ide_\w+|system-reminder)>[\s\S]*?<\/\1>/g, '').trim();
  const ticket = branch();
  if (!isTicket(ticket)) return;
  const words = 'yes|yep|ok|okay|approved?|lgtm|proceed|go ahead|looks good';
  const isApproval = new RegExp(`^(${words})([\\s,.!]+(${words}|please|pls|the|this|spec|it|${ticket}))*[\\s.!]*$`, 'i').test(text);
  const spec = isApproval && specFingerprint(ticket);
  if (!spec) return;
  const approvals = existsSync(approvalFile()) ? JSON.parse(readFileSync(approvalFile(), 'utf8')) : {};
  if (approvals[ticket] === spec) return;
  writeFileSync(approvalFile(), JSON.stringify({ ...approvals, [ticket]: spec }));
  console.log(`The engineer approved the current spec for ${ticket}. If the spec changes, it needs approval again.`);
}

function onEdit({ file_path: file, notebook_path: notebook }) {
  const path = relative(root, resolve(root, file ?? notebook ?? ''));
  if (path.includes('ticket-approval')) block('only the engineer can approve a spec.');
  if (/^projects\/[^/]+\//.test(path)) requireApproval();
}

function onBash({ command = '' }) {
  if (command.includes('ticket-approval')) block('only the engineer can approve a spec.');
  const writesToApp = />\s*["']?[^\s"'|;&]*projects\/\w/.test(command)
    || (/projects\/\w/.test(command) && /\b(tee|cp|mv|mkdir|touch|sed\s+-i|npm\s+(init|install|i|create)|npx\s+create)\b/.test(command));
  if (writesToApp) requireApproval();
  if (/\bgit\b(\s+-[cC]\s+\S+)*\s+commit\b/.test(command)) onCommit(command);
}

function onCommit(command) {
  const ticket = branch();
  if (ticket === 'main') block('nobody commits on main. Use the ticket branch and a pull request.');
  if (isTicket(ticket) && !command.includes(`${ticket}: `) && !/\s(-F\s+[^-\s]|--file[ =][^-\s]|--no-edit)/.test(command)) block(`the commit message must start with "${ticket}: ".`);
  const changed = git('status', '--porcelain', '--untracked-files=all', '--', 'projects').split('\n');
  const apps = new Set(changed.flatMap((line) => line.match(/projects\/([^/"]+)\//)?.[1] ?? []));
  if (!apps.size) return;
  requireApproval();
  for (const app of apps) {
    const folder = join(root, 'projects', app);
    if (!existsSync(folder)) continue;
    if (!existsSync(join(folder, 'test.sh'))) block(`projects/${app} has no test.sh, so its tests cannot be checked.`);
    const { status, stdout, stderr } = spawnSync('bash', ['test.sh'], { cwd: folder, encoding: 'utf8', timeout: 540_000, maxBuffer: 64 * 1024 * 1024 });
    if (status !== 0) block(`the tests in projects/${app} fail, so nothing was committed. Fix the cause.\n${`${stdout}${stderr}`.split('\n').slice(-30).join('\n')}`);
  }
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (input.hook_event_name === 'UserPromptSubmit') onPrompt(input);
  else if (input.tool_name === 'Bash') onBash(input.tool_input);
  else onEdit(input.tool_input);
} catch (error) {
  block(`the safety check itself failed (${error.message}). Tell the engineer.`);
}
