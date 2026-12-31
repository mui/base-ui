import * as React from 'react';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globbySync } from 'globby';
import { camelToSentenceCase } from 'docs/src/utils/camelToSentenceCase';

const directory = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const names: Record<string, string> = {
  'combobox/dialog-combobox': 'In a dialog',
  'combobox/dialog-combobox-multiple': 'Multiple selection in a dialog',
  'combobox/priority-combobox': 'Priority',
  'forms/rhf': 'React Hook Form',
  'listbox/listbox-tanstack': 'TanStack Virtual',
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

function describeExperiment(file: string) {
  const path = file.replace(/\.tsx$/, '');
  const [group, slug] = path.split('/');
  const name = slug.startsWith(`${group}-`) ? slug.slice(group.length + 1) : slug;

  return {
    path,
    group: formatName(group),
    name: names[path] ?? (slug === group || slug === `${group}s` ? 'Basic' : formatName(name)),
  };
}

// Share the scan within a render. A module-level list would miss files added while next dev runs.
export const getExperiments = React.cache(() => {
  // Exclude helpers like forms/_icons.tsx and performance/utils/benchmark.tsx.
  const files = globbySync(['*/*.tsx', '!_*/**', '!*/_*.tsx', '!*/page.tsx', '!*/layout.tsx'], {
    cwd: directory,
  });

  return files.map(describeExperiment).sort((a, b) => a.name.localeCompare(b.name));
});
