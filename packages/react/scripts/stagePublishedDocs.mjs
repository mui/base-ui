/* eslint-disable no-console */
import fs from 'node:fs/promises';
import path from 'node:path';

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const DOCS_PUBLIC = path.resolve(PACKAGE_ROOT, '../../docs/public');
const STAGE_DIR = path.join(PACKAGE_ROOT, 'published-docs');

const SKILLS_SOURCE = path.resolve(PACKAGE_ROOT, '../../skills');
const SKILLS_STAGE_DIR = path.join(PACKAGE_ROOT, 'published-skills');

// Always clear, otherwise a stale stage dir is copied into the build even when not publishing docs.
await fs.rm(STAGE_DIR, { recursive: true, force: true });
await fs.rm(SKILLS_STAGE_DIR, { recursive: true, force: true });

// Skills ship in every build: they need no generation step, and agent tools such as
// `skills experimental_sync` pick them up from `node_modules/@base-ui/react/skills/`,
// so the skill always matches the installed version.
let skillCount = 0;
for await (const skillFile of fs.glob('*/SKILL.md', { cwd: SKILLS_SOURCE })) {
  const skillDir = path.dirname(skillFile);
  await fs.cp(path.join(SKILLS_SOURCE, skillDir), path.join(SKILLS_STAGE_DIR, skillDir), {
    recursive: true,
  });
  skillCount += 1;
}

console.log(`[stage-docs] Staged ${skillCount} skills into published-skills/.`);

if (!process.env.BASE_UI_PUBLISH_DOCS) {
  console.log('[stage-docs] BASE_UI_PUBLISH_DOCS not set, skipping docs staging.');
  process.exit(0);
}

let count = 0;
for await (const entry of fs.glob('**/*.md', { cwd: DOCS_PUBLIC })) {
  const src = path.join(DOCS_PUBLIC, entry);
  const dst = path.join(STAGE_DIR, entry);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
  count += 1;
}

if (count === 0) {
  throw new Error('No markdown files found in docs/public/. Run "pnpm docs:generate-llms" first.');
}

console.log(`[stage-docs] Staged ${count} markdown files into published-docs/.`);
