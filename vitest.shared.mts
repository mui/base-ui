import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UserWorkspaceConfig } from 'vitest/config';
// eslint-disable-next-line import/extensions
import viteConfig from '@base-ui/monorepo-tests/vite.shared.config.mjs';
import { playwright } from '@vitest/browser-playwright';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = resolve(CURRENT_DIR, './');
const environment = process.env.VITEST_ENV;

type BrowserModeConfig = (UserWorkspaceConfig['test'] & {})['browser'];

const supportedBrowsers = new Set(['chromium', 'webkit', 'firefox'] as const);
type SupportedBrowser = typeof supportedBrowsers extends Set<infer U> ? U : never;

// Tree-shaking tests invoke Vite's Node-only build API.
const nodeOnlyTestFiles = ['**/test/tree-shaking/**'];

function isSupportedBrowser(env: string | undefined): env is SupportedBrowser {
  return !!env && (supportedBrowsers as Set<string>).has(env);
}

function getBrowserConfig(): BrowserModeConfig {
  if (!environment) {
    return undefined;
  }

  let instances;

  if (environment === 'all-browsers') {
    instances = Array.from(supportedBrowsers, (browser) => ({ browser }));
  } else if (isSupportedBrowser(environment)) {
    instances = [{ browser: environment }];
  } else {
    return undefined;
  }

  return {
    enabled: true,
    provider: playwright({
      contextOptions: {
        timezoneId: 'UTC',
      },
    }),
    screenshotFailures: false,
    headless: true,
    instances,
  };
}

const browser = getBrowserConfig();

const config: UserWorkspaceConfig = {
  test: {
    sequence: {
      hooks: 'list',
    },
    exclude: [
      'node_modules',
      'build',
      '**/*.spec.*',
      ...(environment === 'all-browsers' || isSupportedBrowser(environment)
        ? nodeOnlyTestFiles
        : []),
    ],
    globals: true,
    setupFiles: [resolve(WORKSPACE_ROOT, './test/setupVitest.ts')],
    // Each jsdom test file still gets its own globals and modules, but workers are reused across
    // files instead of starting a process and loading jsdom for every one.
    // In browsers this pool would turn off the isolation between files.
    pool: browser ? undefined : 'vmForks',
    // Recycle workers before their heaps add up to more than CI's 8 GB containers can hold.
    vmMemoryLimit: '300MB',
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        pretendToBeVisual: true,
        url: 'http://localhost',
      },
    },
    browser,
    // One real pointer action can take over a second in Firefox on CI, so tests with several of them
    // run past the default 15 seconds.
    ...(environment === 'firefox' && { testTimeout: 30_000 }),
    env: {
      VITEST: 'true',
    },
    // Avoid committing tests that influence their own retry
    retry: process.env.CI ? 1 : 0,
  },
  resolve: viteConfig.resolve,
};

export default config;
