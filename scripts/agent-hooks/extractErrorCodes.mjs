import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ERROR_CODES_PATH = 'docs/src/error-codes.json';
const SOURCE_PATTERN = /^packages\/[^/]+\/src\/.*\.tsx?$/;

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function block(reason) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  process.exit(0);
}

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');

// Without this, a block re-enters the hook, which blocks again forever.
if (input.stop_hook_active) {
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
} catch (error) {
  block(`\`pnpm extract-error-codes\` failed:\n${error.stderr?.toString() ?? error.message}`);
}

if (fs.readFileSync(path.resolve(ERROR_CODES_PATH), 'utf8') === before) {
  process.exit(0);
}

block(
  `\`pnpm extract-error-codes\` updated ${ERROR_CODES_PATH}. Review the diff: when a new code ` +
    'replaces a message whose arguments and meaning did not change, update the original entry ' +
    'instead and drop the new code.',
);
