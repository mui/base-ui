import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ERROR_CODES_PATH = 'docs/src/error-codes.json';
const SOURCE_PATTERN = /^packages\/[^/]+\/src\/.*\.tsx?$/;

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');

// Antigravity sends camelCase fields and keeps the agent running on `continue`; Claude Code and
// Codex send snake_case and use `block`.
const isAntigravity = 'hookEventName' in input;

function block(reason) {
  const decision = isAntigravity ? 'continue' : 'block';
  process.stdout.write(JSON.stringify({ decision, reason }));
  process.exit(0);
}

// Antigravity documents `continuationActive` but leaves it false on continued turns (agy 1.5.27),
// so a block that repeats on every stop loops there. Only block on a change, which can't repeat.
if (input.stop_hook_active || input.continuationActive) {
  process.exit(0);
}

// Antigravity also fires Stop on errors and user cancels; only a finished turn should continue.
if (isAntigravity && input.terminationReason !== 'NO_TOOL_CALL') {
  process.exit(0);
}

process.chdir(git('rev-parse', '--show-toplevel'));

const changedFiles = [
  ...git('diff', '--name-only', 'HEAD').split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
];

if (!changedFiles.some((file) => SOURCE_PATTERN.test(file))) {
  process.exit(0);
}

const before = fs.readFileSync(path.resolve(ERROR_CODES_PATH), 'utf8');

try {
  execFileSync('pnpm', ['extract-error-codes'], { stdio: 'pipe' });
} catch {
  process.exit(0);
}

if (fs.readFileSync(path.resolve(ERROR_CODES_PATH), 'utf8') === before) {
  process.exit(0);
}

block(
  `\`pnpm extract-error-codes\` updated ${ERROR_CODES_PATH}. Review the diff: when a new code ` +
    'replaces a message whose arguments and meaning did not change, update the original entry ' +
    'instead and drop the new code.',
);
