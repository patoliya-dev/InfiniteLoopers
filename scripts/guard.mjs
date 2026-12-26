// Safety hooks, set up in .claude/settings.json. Claude Code runs this before each action.
// - App code can only change after an engineer approves the ticket's spec.
// - Commits only go through on a ticket branch, with that approval and passing tests.
// - Commands that could do lasting damage are blocked, because agents run without permission prompts.
// Exit code 2 blocks the action and shows the reason to the agent.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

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

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

// Why app code may not change right now, or undefined if it may.
function approvalProblem() {
  const ticket = branch();
  if (ticket === 'main') return 'app code never changes on main. Run /build-ticket <TICKET-ID>, which creates a branch.';
  if (!isTicket(ticket)) return undefined;
  const spec = specFingerprint(ticket);
  if (!spec) return `${ticket} has no spec yet. Write it and get it approved first.`;
  if (readJson(approvalFile())[ticket] === spec) return undefined;
  return `the current spec for ${ticket} is not approved. Show it to the engineer and ask them to reply "approve ${ticket}". Only their own message counts.`;
}

function requireApproval() {
  const problem = approvalProblem();
  if (problem) block(problem);
}

// Uncommitted app files with their size and time, to see what a command changed.
function appFiles() {
  const lines = git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all', '--', 'projects').split('\0').filter(Boolean);
  return Object.fromEntries(lines.map((line) => {
    const info = statSync(join(root, line.slice(3)), { throwIfNoEntry: false });
    return [line.slice(3), info ? `${info.size}:${info.mtimeMs}` : 'deleted'];
  }));
}
const snapshotFile = (id) => join(tmpdir(), `guard-${createHash('sha256').update(`${root}:${id}`).digest('hex').slice(0, 16)}.json`);

// Catches app changes that the command text did not reveal, such as writes from a script.
function afterBash({ tool_use_id: id }) {
  const file = snapshotFile(id);
  if (!existsSync(file)) return;
  const before = readJson(file);
  rmSync(file);
  const now = appFiles();
  const changed = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((name) => before[name] !== now[name]);
  const problem = changed.length && approvalProblem();
  if (problem) block(`that command changed app files, but ${problem} Stop, and undo only what the command changed: ${changed.slice(0, 10).join(', ')}`);
}

function onPrompt({ prompt = '' }) {
  const text = prompt.replace(/<(ide_\w+|system-reminder)>[\s\S]*?<\/\1>/g, '').trim();
  const ticket = branch();
  if (!isTicket(ticket)) return;
  // The ticket ID is required, so a "yes" to some other question never approves a spec.
  const isApproval = new RegExp(`^(yes[\\s,.!]+)?approved?\\s+${ticket}[\\s.!]*$`, 'i').test(text);
  const spec = isApproval && specFingerprint(ticket);
  if (!spec) return;
  const approvals = readJson(approvalFile());
  if (approvals[ticket] === spec) return;
  writeFileSync(approvalFile(), JSON.stringify({ ...approvals, [ticket]: spec }));
  console.log(`The engineer approved the current spec for ${ticket}. If the spec changes, it needs approval again.`);
}

function onEdit({ file_path: file, notebook_path: notebook }) {
  const path = relative(root, resolve(root, file ?? notebook ?? ''));
  if (path.includes('ticket-approval')) block('only the engineer can approve a spec.');
  if (/^projects\/[^/]+\//.test(path)) requireApproval();
}

// Recursive deletes are fine inside the repo or the temp folder, and nowhere else.
function deletesOutside(command) {
  const inside = (path, folder) => path.startsWith(folder + sep);
  return [...command.matchAll(/\brm\s+([^;&|\n]+)/g)].some(([, args]) => {
    const words = args.replace(/["']/g, '').split(/\s+/).filter(Boolean);
    if (!words.some((word) => /^(-[a-z]*r[a-z]*|--recursive)$/i.test(word))) return false;
    return words.filter((word) => !word.startsWith('-') && !/[<>]/.test(word)).some((word) => {
      const path = resolve(root, word);
      return /^(~|\$\{?HOME)/.test(word) || path === root || inside(root, path) || path === join(root, '.git') || inside(path, join(root, '.git')) || !(inside(path, root) || inside(path, tmpdir()));
    });
  });
}

const dangers = [
  [/(^|[\s;&|(])(sudo|doas)\s/, 'agents never use admin rights. Give the engineer the command to run.'],
  [/\bgit\b[^\n;&|]*\spush\b[^\n;&|]*(\s--force|\s-[a-z]*f\b|\s--delete|\s--mirror|\s\+\w)/, 'force pushes and remote deletes can destroy the team\'s work.'],
  [/\bgit\b[^\n;&|]*\spush\b[^\n;&|]*[\s:]main\b/, 'main only changes through a pull request.'],
  [/\bgit\b[^\n;&|]*\s(reset\s[^\n;&|]*--hard|clean\s[^\n;&|]*-[a-z]*f)/, 'this deletes uncommitted work.'],
  [/\b(curl|wget)\b[^\n;&]*\|\s*(ba|z|da)?sh\b/, 'never run a script straight from the internet.'],
  [/\b(npm|pnpm|yarn)\s+publish\b/, 'agents never publish packages.'],
  [/\b(cat|head|tail|less|more|sed|awk|grep|cp|strings|base64|xxd|od)\b[^\n;&|]*(^|[\s/"'=])\.env(?![\w.-])/, 'never read a .env file. Use: npm run setup -- <folder> --check'],
];

function onBash({ command = '' }, { cwd = root, tool_use_id: id }) {
  for (const [pattern, reason] of dangers) if (pattern.test(command)) block(reason);
  if (deletesOutside(command)) block('this deletes files outside the project.');
  if (command.includes('ticket-approval')) block('only the engineer can approve a spec.');
  const writesToApp = />\s*["']?[^\s"'|;&]*projects\/\w/.test(command)
    || (/projects\/\w/.test(command) && /\b(tee|cp|mv|mkdir|touch|sed\s+-i|npm\s+(init|install|i|create)|npx\s+create)\b/.test(command));
  const worksInApp = /^projects\/\w/.test(relative(root, cwd)) || /\b(cd|pushd)\s+["']?[^\s"';&|]*projects\/\w/.test(command);
  const writes = />(?!\s*(&|\/dev\/|\/tmp\/))|\b(tee|cp|mv|mkdir|touch|rm|sed\s+-i|(npm|pnpm|yarn)\s+(init|install|i|ci|add|create)|npx\s+create)\b/.test(command);
  if (writesToApp || (worksInApp && writes)) requireApproval();
  if (id && approvalProblem()) writeFileSync(snapshotFile(id), JSON.stringify(appFiles()));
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

// For a restarted run: node scripts/guard.mjs --status
if (process.argv.includes('--status')) {
  console.log(approvalProblem() ?? (isTicket(branch()) ? `The current spec for ${branch()} is approved.` : 'Not on a ticket branch.'));
  process.exit(0);
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (input.hook_event_name === 'UserPromptSubmit') onPrompt(input);
  else if (input.hook_event_name.startsWith('PostToolUse')) afterBash(input);
  else if (input.tool_name === 'Bash') onBash(input.tool_input, input);
  else onEdit(input.tool_input);
} catch (error) {
  block(`the safety check itself failed (${error.message}). Tell the engineer.`);
}
