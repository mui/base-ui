import {
  baseSpecRules,
  createBaseConfig,
  createDocsConfig,
  createTestConfig,
  EXTENSION_TEST_FILE,
  EXTENSION_TS,
} from '@mui/internal-code-infra/eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import * as path from 'node:path';
import { fileURLToPath } from 'url';
import remarkConfig from './.remarkrc.mjs';
import baseUiSourceRules from './scripts/eslint/sourceRules.mjs';
import baseUiTestRules from './scripts/eslint/testRules.mjs';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);
const playgroundRootDir = path.join(dirname, 'playground', 'vite-app');

const baseConfig = createBaseConfig({
  baseDirectory: dirname,
  markdown: true,
  consistentTypeImports: true,
});

// Flat config replaces rule options rather than merging them, so any block that sets
// `no-restricted-syntax` for a narrower set of files drops everything the base config declared.
// Re-including these keeps the shared restrictions (React namespace imports, `throw Error()`,
// the `window.setTimeout` family) in force wherever an override adds an entry of its own.
const baseRestrictedSyntax = baseConfig
  .flatMap((entry) => entry.rules?.['no-restricted-syntax'] ?? [])
  .filter((entry) => typeof entry === 'object');

if (baseRestrictedSyntax.length === 0) {
  // Extracting nothing would silently drop every shared restriction from the overrides below,
  // which is the failure this re-inclusion exists to prevent — so fail loudly instead.
  throw new Error(
    'eslint.config.mjs: found no `no-restricted-syntax` entries in the base config. ' +
      'Its shape likely changed; update the extraction above before the overrides lose these rules.',
  );
}

const baseRestrictedGlobals = baseConfig.flatMap(
  (entry) => entry.rules?.['no-restricted-globals']?.slice(1) ?? [],
);

const OneLevelImportMessage = [
  'Prefer one level nested imports to avoid bundling everything in dev mode or breaking CJS/ESM split.',
  'See https://github.com/mui/material-ui/pull/24147 for the kind of win it can unlock.',
].join('\n');

const NO_RESTRICTED_IMPORTS_PATTERNS_DEEPLY_NESTED = [
  {
    regex: '@base-ui/react/(?:(?!internals/).+|internals/.+)/.+',
    message: OneLevelImportMessage,
  },
];

// Add relevant packages to the list below.
const NO_RESTRICTED_IMPORTS_PATHS_TOP_LEVEL_PACKAGES = [
  // { name: string, message: string }
];

export default defineConfig(
  globalIgnores(['./examples', './playground/vite-app/dist']),
  baseConfig,
  // eslint-plugin-mdx loads `.remarkrc.mjs` itself, but ESLint doesn't know
  // that file is a config dependency, so `--cache` doesn't invalidate when
  // it changes. Embedding the imported value in a setting puts its content
  // into the resolved-config hash, forcing cache invalidation on edits.
  { settings: { remarkConfig } },
  {
    name: 'Playground Vite app overrides',
    files: ['playground/vite-app/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: playgroundRootDir,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    name: 'Base UI overrides',
    files: [`**/*${EXTENSION_TS}`],
    settings: {
      'import/resolver': {
        typescript: {
          project: ['tsconfig.json'],
        },
      },
      next: {
        rootDir: 'docs',
      },
    },
    /**
     * Sorted alphanumerically within each group. built-in and each plugin form
     * their own groups.
     */
    rules: {
      // @TODO: Remove this once we move away from namespaces
      '@typescript-eslint/no-namespace': 'off',
      'import/export': 'off', // FIXME: Maximum call stack exceeded
      'no-restricted-imports': [
        'error',
        {
          patterns: NO_RESTRICTED_IMPORTS_PATTERNS_DEEPLY_NESTED,
        },
      ],
      // We LOVE non-breaking spaces, and both straight and curly quotes here
      'no-irregular-whitespace': ['warn', { skipJSXText: true, skipStrings: true }],
      'react/react-in-jsx-scope': 'off',
      'react/no-unescaped-entities': ['warn', { forbid: ['>', '}'] }],
      'react/prop-types': 'off',
      'react-hooks/exhaustive-deps': [
        'error',
        {
          additionalHooks: 'useIsoLayoutEffect',
        },
      ],

      // Modern browsers imply rel="noopener" for target="_blank", so no rel is required.
      // See https://github.com/mui/material-ui/pull/40447
      // TODO move to mui/mui-public.
      'react/jsx-no-target-blank': 'off',

      // This prevents us from creating components like `<h1 {...props} />`
      'jsx-a11y/heading-has-content': 'off',
      'jsx-a11y/anchor-has-content': 'off',

      // This rule doesn't recognise <label> wrapped around custom controls
      'jsx-a11y/label-has-associated-control': 'off',
      // Turn off new eslint-plugin-react-hooks rules till we can fix all warnings
      'react-hooks/error-boundaries': 'off',
      'react-hooks/globals': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/incompatible-library': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/use-memo': 'off',
    },
  },
  {
    files: [`packages/*/src/**/*${EXTENSION_TS}`],
    ignores: [`**/*${EXTENSION_TEST_FILE}`, `**/*.spec${EXTENSION_TS}`, `test/**/*${EXTENSION_TS}`],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: dirname,
      },
    },
    plugins: {
      'base-ui': baseUiSourceRules,
    },
    rules: {
      'base-ui/error-message-prefix': 'error',
      'mui/add-undef-to-optional': 'error',
      'mui/disallow-react-api-in-server-components': 'error',
      'mui/no-floating-cleanup': 'error',
      'no-restricted-globals': [
        'error',
        ...baseRestrictedGlobals,
        {
          name: 'setTimeout',
          message: 'Use `useTimeout` from `@base-ui/utils/useTimeout`.',
        },
        {
          name: 'requestAnimationFrame',
          message: 'Use `useAnimationFrame` from `@base-ui/utils/useAnimationFrame`.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...baseRestrictedSyntax.filter((entry) => !entry.message.includes('global setTimeout')),
        {
          selector: "MemberExpression[object.name='React'][property.name='useLayoutEffect']",
          message: 'Use `useIsoLayoutEffect` from `@base-ui/utils/useIsoLayoutEffect`.',
        },
        {
          selector: 'MemberExpression[object.name=/^(document|window)$/]',
          message:
            'Use `ownerDocument(node)` or `ownerWindow(node)` from `@base-ui/utils/owner`: ' +
            'the global points at the wrong realm inside iframes.',
        },
        {
          selector: "MemberExpression[property.name='activeElement']",
          message:
            'Use `activeElement(doc)` from `@base-ui/utils/shadowDom`: it descends into shadow roots.',
        },
        {
          selector: "CallExpression[callee.property.name='closest']",
          message:
            'Use `closest(node, selector)` from `@base-ui/utils/shadowDom`: it crosses shadow roots.',
        },
        {
          // One argument matches `Node.contains`; `classList.contains` and the collator filter differ.
          selector:
            "CallExpression[callee.property.name='contains'][arguments.length=1][callee.object.property.name!='classList']",
          message:
            'Use `contains(parent, child)` from `@base-ui/utils/shadowDom`: it crosses shadow roots.',
        },
        {
          selector:
            "BinaryExpression[operator='instanceof'][right.name=/^(Node|Element|Document|Window|ShadowRoot|(HTML|SVG)\\w*Element)$/]",
          message:
            'Use the `is*` checks from `@floating-ui/utils/dom`: a global constructor is from the wrong realm inside iframes.',
        },
      ],
    },
  },
  {
    name: 'Implementations of the DOM and timing utilities, and scripts that run before React',
    files: [
      'packages/utils/src/{shadowDom,useAnimationFrame,useIdleCallback,useIsoLayoutEffect,useTimeout}.ts',
      'packages/utils/src/testUtils.ts',
      'packages/react/src/internals/TimeoutManager.ts',
      'packages/react/src/*/utils/test-utils.ts',
      'packages/react/src/**/prehydrationScript.template.js',
    ],
    rules: {
      'no-restricted-globals': ['error', ...baseRestrictedGlobals],
      'no-restricted-syntax': ['error', ...baseRestrictedSyntax],
    },
  },
  {
    files: [
      // matching the pattern of the test runner
      `**/*${EXTENSION_TEST_FILE}`,
      // shared suites that test files call
      'packages/react/test/describeConformance.tsx',
      'packages/react/test/conformanceTests/*.tsx',
      'packages/react/test/*Tests.tsx',
    ],
    extends: createTestConfig(),
    plugins: {
      'base-ui-test': baseUiTestRules,
    },
    rules: {
      'mui/add-undef-to-optional': 'off',
      // Tests type lazily-loaded modules with `typeof import('./x')`, which the rule's
      // `disallowTypeAnnotations` default rejects. Top-level type imports stay enforced.
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports', disallowTypeAnnotations: false },
      ],
      // These helpers assert internally (shared between multiple tests).
      'vitest/expect-expect': [
        'error',
        {
          assertFunctionNames: [
            'expect',
            'expect*',
            'assert*',
            'openAndCloseDialog',
            'openAndClosePopover',
            'takeScreenshot',
            'waitForBubbleToOverlapActiveTab',
          ],
        },
      ],
      // Parameterized suites pass loop variables as titles.
      'vitest/valid-title': ['error', { allowArguments: true }],
      'no-restricted-syntax': [
        'error',
        ...baseRestrictedSyntax,
        {
          // `timeStamp` is read-only and not an `EventInit` member, so `fireEvent` accepts it from
          // the type system and then silently drops it: the event ends up stamped off the
          // environment's clock instead, which is the real one in a browser. Velocity-sensitive
          // assertions then depend on how long the runner took between two calls.
          selector:
            "CallExpression[callee.object.name='fireEvent'] ObjectExpression > Property[key.name='timeStamp']",
          message:
            '`fireEvent` silently drops `timeStamp`, so the event is stamped off the environment clock ' +
            '— the real one in a browser. Use `firePointer` from `#test-utils` for pointer events; ' +
            'touch events have no equivalent helper yet.',
        },
      ],
      'base-ui-test/no-chai-style': 'error',
      'base-ui-test/no-event-init-spies': 'error',
      'base-ui-test/no-standalone-user-event-setup': 'error',
      'base-ui-test/no-tests-in-foreach': 'error',
      'base-ui-test/wait-for-single-expect': 'error',
      'vitest/no-conditional-expect': 'error',
      'vitest/no-disabled-tests': 'error',
    },
  },
  {
    files: [`test/e2e/**/*${EXTENSION_TEST_FILE}`],
    rules: {
      // The e2e suite asserts with Playwright's `expect` (initPlaywrightMatchers),
      // which the scope-naive vitest globals rule mistakes for the vitest global.
      'vitest/prefer-importing-vitest-globals': 'off',
    },
  },
  {
    name: 'Base UI React tests',
    // `#test-utils` exists only in @base-ui/react; @base-ui/utils tests can't depend on it.
    files: [
      `packages/react/**/*${EXTENSION_TEST_FILE}`,
      'packages/react/test/describeConformance.tsx',
      'packages/react/test/conformanceTests/*.tsx',
      'packages/react/test/*Tests.tsx',
    ],
    rules: {
      // Assumes the async `#test-utils` renderer: awaiting the synchronous
      // `@mui/internal-test-utils` renderer (used by @base-ui/utils tests) flushes nothing.
      'base-ui-test/no-flush-after-render': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@mui/internal-test-utils',
              importNames: ['createRenderer', 'describeConformance'],
              message:
                "Import from '#test-utils': its `render` is async and wrapped in act, and its conformance suite is the Base UI one.",
            },
          ],
          patterns: [
            ...NO_RESTRICTED_IMPORTS_PATTERNS_DEEPLY_NESTED,
            {
              regex: '(^|/)test/(createRenderer|describeConformance)$',
              message: "Import test utilities from '#test-utils'.",
            },
          ],
        },
      ],
    },
  },
  baseSpecRules,
  {
    name: 'MUI ESLint config for docs',
    files: [`docs/**/*${EXTENSION_TS}`],
    extends: createDocsConfig(),
    rules: {
      '@typescript-eslint/no-use-before-define': 'off',
      'import/extensions': [
        'error',
        // Ignores extensions in package imports as well as local ts/tsx imports but .mjs is always required
        'ignorePackages',
        {
          ts: 'never',
          tsx: 'never',
          mjs: 'always',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: NO_RESTRICTED_IMPORTS_PATHS_TOP_LEVEL_PACKAGES,
          patterns: NO_RESTRICTED_IMPORTS_PATTERNS_DEEPLY_NESTED,
        },
      ],
    },
  },
  {
    files: [`docs/src/app/(private)/experiments/**/*${EXTENSION_TS}`],
    rules: {
      '@typescript-eslint/no-use-before-define': 'off',
      'no-alert': 'off',
      'no-console': 'off',
      'import/no-relative-packages': 'off',
    },
  },
  {
    files: [`docs/src/app/(docs)/react/utils/use-render/demos/**/*${EXTENSION_TS}`],
    rules: {
      'jsx-a11y/control-has-associated-label': 'off',
      'react/button-has-type': 'off',
    },
  },
  {
    name: 'Disable image rule for demos',
    files: [
      `docs/src/app/(docs)/**/demos/**/*${EXTENSION_TS}`,
      `docs/src/app/(private)/experiments/**/*${EXTENSION_TS}`,
    ],
    ignores: ['docs/src/app/(private)/experiments/**/page.tsx'],
    rules: {
      '@next/next/no-img-element': 'off',
    },
  },
  {
    files: [`test/**/*${EXTENSION_TS}`],
    rules: {
      'guard-for-in': 'off',
      'testing-library/prefer-screen-queries': 'off', // Enable usage of playwright queries
      'testing-library/no-await-sync-queries': 'off',
      'testing-library/render-result-naming-convention': 'off', // inconsequential in regression tests
      'mui/consistent-production-guard': 'off',
    },
  },
);
