import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globbySync } from 'globby';
import { camelToSentenceCase } from 'docs/src/utils/camelToSentenceCase';

// Keep helpers like forms/_icons.tsx and performance/utils/benchmark.tsx out of
// both the sidebar and the static export.
const directory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = globbySync(['*/*.tsx', '!_*/**', '!*/_*.tsx', '!*/page.tsx', '!*/layout.tsx'], {
  cwd: directory,
});

function formatName(slug: string) {
  return camelToSentenceCase(slug.replaceAll('-', ' ')).replace(/\bssr\b/i, 'SSR');
}

export const experiments = files.map((file) => {
  const path = file.replace(/\.tsx$/, '');
  const [group, slug] = path.split('/');
  const name = slug.startsWith(`${group}-`) ? slug.slice(group.length + 1) : slug;

  return {
    path,
    group: formatName(group),
    name: name === 'rhf' ? 'React Hook Form' : formatName(name),
  };
});

export type Experiment = (typeof experiments)[number];
