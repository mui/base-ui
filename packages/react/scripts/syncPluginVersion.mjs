/* eslint-disable no-console */
// Keeps the plugin manifests' version in step with package.json. The marketplaces install this
// package from npm, but Claude Code doesn't read package.json for the plugin version, so the
// manifests carry it. Runs as the `version` script, which `lerna version` calls after bumping
// package.json. With `--check`, fails instead of writing.
import fs from 'node:fs/promises';
import path from 'node:path';

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const MANIFESTS = ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json'];
const check = process.argv.includes('--check');

const { version } = JSON.parse(await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'));

const outdated = await Promise.all(
  MANIFESTS.map(async (manifest) => {
    const manifestPath = path.join(PACKAGE_ROOT, manifest);
    const content = await fs.readFile(manifestPath, 'utf8');
    if (JSON.parse(content).version === version) {
      return null;
    }
    if (!check) {
      // Replace only the version, so the file keeps its formatting.
      await fs.writeFile(
        manifestPath,
        content.replace(/"version": "[^"]*"/, `"version": "${version}"`),
      );
    }
    return manifest;
  }),
);

const mismatched = outdated.filter(Boolean);
if (check && mismatched.length > 0) {
  console.error(
    `${mismatched.join(', ')}: version differs from package.json (${version}). Run \`node scripts/syncPluginVersion.mjs\`.`,
  );
  process.exit(1);
}
