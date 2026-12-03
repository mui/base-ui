/* eslint-disable no-console */
import fs from 'node:fs/promises';
import path from 'node:path';

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const DOCS_PUBLIC = path.resolve(PACKAGE_ROOT, '../../docs/public');
const STAGE_DIR = path.join(PACKAGE_ROOT, 'published-docs');

// Always clear, otherwise a stale stage dir is copied into the build even when not publishing docs.
await fs.rm(STAGE_DIR, { recursive: true, force: true });

// The package is also a Claude Code plugin: the marketplace installs it from npm, so the plugin
// is the released package. The version lets Claude Code detect updates; without it the
// installed plugin reports `unknown`.
const PLUGIN_STAGE_DIR = path.join(PACKAGE_ROOT, 'published-plugin');
await fs.rm(PLUGIN_STAGE_DIR, { recursive: true, force: true });
await fs.mkdir(PLUGIN_STAGE_DIR);
const { version } = JSON.parse(await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'));
const pluginManifest = JSON.parse(
  await fs.readFile(path.join(PACKAGE_ROOT, '.claude-plugin/plugin.json'), 'utf8'),
);
await fs.writeFile(
  path.join(PLUGIN_STAGE_DIR, 'plugin.json'),
  `${JSON.stringify({ ...pluginManifest, version }, null, 2)}\n`,
);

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
