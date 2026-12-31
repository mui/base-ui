import { resolve } from 'node:path';
import { mergeConfig, defineProject } from 'vitest/config';
// eslint-disable-next-line import/no-relative-packages
import sharedConfig from '../vitest.shared.mts';

export default mergeConfig(
  sharedConfig,
  defineProject({
    // Next.js preserves JSX for its compiler; component tests need Vite to transform it.
    oxc: {
      jsx: { runtime: 'automatic' },
    },
    test: {
      name: 'docs',
      exclude: ['**/*.browser.test.tsx'],
      root: resolve(import.meta.dirname, '..'),
      dir: import.meta.dirname,
      environment: 'node',
      // Dependencies such as stylelint `require()` ES modules, which the `vmForks` pool supports only
      // from Node.js 24.9.
      pool: 'forks',
      browser: {
        enabled: false,
        name: 'node',
      },
      env: {
        VITEST_ENV: 'node',
      },
    },
  }),
);
