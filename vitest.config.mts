import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = resolve(CURRENT_DIR, './');

export default defineConfig({
  test: {
    projects: [
      'packages/*/vitest.config.mts',
      'docs/vitest.config.mts',
      'test/e2e/vitest.config.mts',
      'test/regressions/vitest.config.mts',
    ],
    // Recycle `vmForks` workers before their heaps add up to more than CI's 8 GB containers can hold.
    // Vitest reads this option only from the root config and ignores it in a project's.
    vmMemoryLimit: '300MB',
    reporters: process.env.CI
      ? ['default', ['junit', { outputFile: './test-results/junit.xml' }]]
      : ['default'],
    coverage: {
      provider: 'istanbul',
      reporter: [['text', { maxCols: 200 }], 'lcov'],
      reportsDirectory: resolve(WORKSPACE_ROOT, 'coverage'),
      include: ['src/**/*.ts', 'src/**/*.tsx', 'packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
      exclude: ['**/*.test.{js,ts,tsx}', '**/*.test/*'],
    },
  },
});
