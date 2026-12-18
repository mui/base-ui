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

const names: Record<string, string> = {
  'combobox/dialog-combobox': 'In a dialog',
  'combobox/dialog-combobox-multiple': 'Multiple selection in a dialog',
  'combobox/priority-combobox': 'Priority',
  'forms/rhf': 'React Hook Form',
  'menu/menu-anchor-el': 'Anchor element',
  'menu/menu-anchor-ref': 'Anchor ref',
  'performance/triggers-perf': 'Popup triggers',
  'popups/popups-in-popups': 'Nested popups',
  'scroll-area/tabs-scroll-area': 'In tabs',
  'tabs/tabs-3d-transform': '3D transform',
  'tabs/tabs-onValueChange': 'onValueChange',
};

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
    name: names[path] ?? (slug === group || slug === `${group}s` ? 'Basic' : formatName(name)),
  };
});

export type Experiment = (typeof experiments)[number];
