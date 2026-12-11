export interface FileItem {
  value: string;
  label: string;
  children?: FileItem[];
}

export function isFolder(item: FileItem | undefined): boolean {
  return item?.children !== undefined;
}

export const BASE_UI_FILES: FileItem[] = [
  {
    value: '.circleci',
    label: '.circleci',
    children: [{ value: '.circleci/config.yml', label: 'config.yml' }],
  },
  {
    value: '.github',
    label: '.github',
    children: [
      {
        value: '.github/ISSUE_TEMPLATE',
        label: 'ISSUE_TEMPLATE',
        children: [
          { value: '.github/ISSUE_TEMPLATE/bug_report.md', label: 'bug_report.md' },
          {
            value: '.github/ISSUE_TEMPLATE/feature_request.md',
            label: 'feature_request.md',
          },
        ],
      },
      {
        value: '.github/workflows',
        label: 'workflows',
        children: [
          { value: '.github/workflows/ci.yml', label: 'ci.yml' },
          { value: '.github/workflows/release.yml', label: 'release.yml' },
        ],
      },
      { value: '.github/CODEOWNERS', label: 'CODEOWNERS' },
      { value: '.github/dependabot.yml', label: 'dependabot.yml' },
      { value: '.github/PULL_REQUEST_TEMPLATE.md', label: 'PULL_REQUEST_TEMPLATE.md' },
    ],
  },
  {
    value: '.vscode',
    label: '.vscode',
    children: [
      { value: '.vscode/extensions.json', label: 'extensions.json' },
      { value: '.vscode/settings.json', label: 'settings.json' },
    ],
  },
  {
    value: 'docs',
    label: 'docs',
    children: [
      {
        value: 'docs/public',
        label: 'public',
        children: [{ value: 'docs/public/favicon.ico', label: 'favicon.ico' }],
      },
      {
        value: 'docs/src',
        label: 'src',
        children: [
          {
            value: 'docs/src/app',
            label: 'app',
            children: [
              { value: 'docs/src/app/layout.tsx', label: 'layout.tsx' },
              { value: 'docs/src/app/page.tsx', label: 'page.tsx' },
            ],
          },
          {
            value: 'docs/src/components',
            label: 'components',
            children: [
              { value: 'docs/src/components/Header.tsx', label: 'Header.tsx' },
              { value: 'docs/src/components/Sidebar.tsx', label: 'Sidebar.tsx' },
              { value: 'docs/src/components/CodeBlock.tsx', label: 'CodeBlock.tsx' },
            ],
          },
          {
            value: 'docs/src/icons',
            label: 'icons',
            children: [{ value: 'docs/src/icons/index.ts', label: 'index.ts' }],
          },
          {
            value: 'docs/src/utils',
            label: 'utils',
            children: [{ value: 'docs/src/utils/index.ts', label: 'index.ts' }],
          },
          { value: 'docs/src/mdx-components.tsx', label: 'mdx-components.tsx' },
        ],
      },
      { value: 'docs/next.config.mjs', label: 'next.config.mjs' },
      { value: 'docs/package.json', label: 'package.json' },
      { value: 'docs/postcss.config.js', label: 'postcss.config.js' },
      { value: 'docs/tsconfig.json', label: 'tsconfig.json' },
    ],
  },
  {
    value: 'packages',
    label: 'packages',
    children: [
      {
        value: 'packages/react',
        label: 'react',
        children: [
          {
            value: 'packages/react/src',
            label: 'src',
            children: [
              {
                value: 'packages/react/src/accordion',
                label: 'accordion',
                children: [
                  {
                    value: 'packages/react/src/accordion/header',
                    label: 'header',
                    children: [
                      {
                        value: 'packages/react/src/accordion/header/AccordionHeader.tsx',
                        label: 'AccordionHeader.tsx',
                      },
                      {
                        value: 'packages/react/src/accordion/header/AccordionHeader.test.tsx',
                        label: 'AccordionHeader.test.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/accordion/item',
                    label: 'item',
                    children: [
                      {
                        value: 'packages/react/src/accordion/item/AccordionItem.tsx',
                        label: 'AccordionItem.tsx',
                      },
                      {
                        value: 'packages/react/src/accordion/item/AccordionItem.test.tsx',
                        label: 'AccordionItem.test.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/accordion/panel',
                    label: 'panel',
                    children: [
                      {
                        value: 'packages/react/src/accordion/panel/AccordionPanel.tsx',
                        label: 'AccordionPanel.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/accordion/root',
                    label: 'root',
                    children: [
                      {
                        value: 'packages/react/src/accordion/root/AccordionRoot.tsx',
                        label: 'AccordionRoot.tsx',
                      },
                      {
                        value: 'packages/react/src/accordion/root/AccordionRoot.test.tsx',
                        label: 'AccordionRoot.test.tsx',
                      },
                      {
                        value: 'packages/react/src/accordion/root/AccordionRootContext.ts',
                        label: 'AccordionRootContext.ts',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/accordion/trigger',
                    label: 'trigger',
                    children: [
                      {
                        value: 'packages/react/src/accordion/trigger/AccordionTrigger.tsx',
                        label: 'AccordionTrigger.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/accordion/index.ts',
                    label: 'index.ts',
                  },
                  {
                    value: 'packages/react/src/accordion/index.parts.ts',
                    label: 'index.parts.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/alert-dialog',
                label: 'alert-dialog',
                children: [
                  {
                    value: 'packages/react/src/alert-dialog/index.ts',
                    label: 'index.ts',
                  },
                  {
                    value: 'packages/react/src/alert-dialog/index.parts.ts',
                    label: 'index.parts.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/button',
                label: 'button',
                children: [
                  {
                    value: 'packages/react/src/button/Button.tsx',
                    label: 'Button.tsx',
                  },
                  {
                    value: 'packages/react/src/button/Button.test.tsx',
                    label: 'Button.test.tsx',
                  },
                  { value: 'packages/react/src/button/index.ts', label: 'index.ts' },
                ],
              },
              {
                value: 'packages/react/src/checkbox',
                label: 'checkbox',
                children: [
                  {
                    value: 'packages/react/src/checkbox/root',
                    label: 'root',
                    children: [
                      {
                        value: 'packages/react/src/checkbox/root/CheckboxRoot.tsx',
                        label: 'CheckboxRoot.tsx',
                      },
                      {
                        value: 'packages/react/src/checkbox/root/CheckboxRoot.test.tsx',
                        label: 'CheckboxRoot.test.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/checkbox/indicator',
                    label: 'indicator',
                    children: [
                      {
                        value: 'packages/react/src/checkbox/indicator/CheckboxIndicator.tsx',
                        label: 'CheckboxIndicator.tsx',
                      },
                    ],
                  },
                  { value: 'packages/react/src/checkbox/index.ts', label: 'index.ts' },
                ],
              },
              {
                value: 'packages/react/src/collapsible',
                label: 'collapsible',
                children: [
                  {
                    value: 'packages/react/src/collapsible/index.ts',
                    label: 'index.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/combobox',
                label: 'combobox',
                children: [
                  {
                    value: 'packages/react/src/combobox/root',
                    label: 'root',
                    children: [
                      {
                        value: 'packages/react/src/combobox/root/ComboboxRoot.tsx',
                        label: 'ComboboxRoot.tsx',
                      },
                      {
                        value: 'packages/react/src/combobox/root/ComboboxRoot.test.tsx',
                        label: 'ComboboxRoot.test.tsx',
                      },
                      {
                        value: 'packages/react/src/combobox/root/ComboboxRootContext.tsx',
                        label: 'ComboboxRootContext.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/combobox/input',
                    label: 'input',
                    children: [
                      {
                        value: 'packages/react/src/combobox/input/ComboboxInput.tsx',
                        label: 'ComboboxInput.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/combobox/item',
                    label: 'item',
                    children: [
                      {
                        value: 'packages/react/src/combobox/item/ComboboxItem.tsx',
                        label: 'ComboboxItem.tsx',
                      },
                    ],
                  },
                  {
                    value: 'packages/react/src/combobox/popup',
                    label: 'popup',
                    children: [
                      {
                        value: 'packages/react/src/combobox/popup/ComboboxPopup.tsx',
                        label: 'ComboboxPopup.tsx',
                      },
                    ],
                  },
                  { value: 'packages/react/src/combobox/index.ts', label: 'index.ts' },
                ],
              },
              {
                value: 'packages/react/src/context-menu',
                label: 'context-menu',
                children: [
                  {
                    value: 'packages/react/src/context-menu/index.ts',
                    label: 'index.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/dialog',
                label: 'dialog',
                children: [
                  { value: 'packages/react/src/dialog/index.ts', label: 'index.ts' },
                  {
                    value: 'packages/react/src/dialog/index.parts.ts',
                    label: 'index.parts.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/field',
                label: 'field',
                children: [{ value: 'packages/react/src/field/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/form',
                label: 'form',
                children: [{ value: 'packages/react/src/form/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/input',
                label: 'input',
                children: [{ value: 'packages/react/src/input/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/menu',
                label: 'menu',
                children: [
                  { value: 'packages/react/src/menu/index.ts', label: 'index.ts' },
                  {
                    value: 'packages/react/src/menu/index.parts.ts',
                    label: 'index.parts.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/popover',
                label: 'popover',
                children: [{ value: 'packages/react/src/popover/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/progress',
                label: 'progress',
                children: [{ value: 'packages/react/src/progress/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/select',
                label: 'select',
                children: [
                  { value: 'packages/react/src/select/index.ts', label: 'index.ts' },
                  {
                    value: 'packages/react/src/select/index.parts.ts',
                    label: 'index.parts.ts',
                  },
                ],
              },
              {
                value: 'packages/react/src/slider',
                label: 'slider',
                children: [{ value: 'packages/react/src/slider/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/switch',
                label: 'switch',
                children: [{ value: 'packages/react/src/switch/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/tabs',
                label: 'tabs',
                children: [{ value: 'packages/react/src/tabs/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/toast',
                label: 'toast',
                children: [{ value: 'packages/react/src/toast/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/toggle',
                label: 'toggle',
                children: [{ value: 'packages/react/src/toggle/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/tooltip',
                label: 'tooltip',
                children: [{ value: 'packages/react/src/tooltip/index.ts', label: 'index.ts' }],
              },
              {
                value: 'packages/react/src/tree',
                label: 'tree',
                children: [{ value: 'packages/react/src/tree/index.ts', label: 'index.ts' }],
              },
              { value: 'packages/react/src/index.ts', label: 'index.ts' },
            ],
          },
          { value: 'packages/react/package.json', label: 'package.json' },
        ],
      },
      {
        value: 'packages/utils',
        label: 'utils',
        children: [
          {
            value: 'packages/utils/src',
            label: 'src',
            children: [
              {
                value: 'packages/utils/src/store',
                label: 'store',
                children: [
                  { value: 'packages/utils/src/store/Store.ts', label: 'Store.ts' },
                  {
                    value: 'packages/utils/src/store/ReactStore.ts',
                    label: 'ReactStore.ts',
                  },
                  {
                    value: 'packages/utils/src/store/ReactStore.test.tsx',
                    label: 'ReactStore.test.tsx',
                  },
                  {
                    value: 'packages/utils/src/store/useStore.ts',
                    label: 'useStore.ts',
                  },
                  {
                    value: 'packages/utils/src/store/createSelector.ts',
                    label: 'createSelector.ts',
                  },
                  { value: 'packages/utils/src/store/index.ts', label: 'index.ts' },
                ],
              },
              {
                value: 'packages/utils/src/useControlled.ts',
                label: 'useControlled.ts',
              },
              {
                value: 'packages/utils/src/useControlled.test.tsx',
                label: 'useControlled.test.tsx',
              },
              {
                value: 'packages/utils/src/useMergedRefs.ts',
                label: 'useMergedRefs.ts',
              },
              {
                value: 'packages/utils/src/useMergedRefs.test.tsx',
                label: 'useMergedRefs.test.tsx',
              },
              { value: 'packages/utils/src/useId.ts', label: 'useId.ts' },
              { value: 'packages/utils/src/useId.test.tsx', label: 'useId.test.tsx' },
              { value: 'packages/utils/src/generateId.ts', label: 'generateId.ts' },
              { value: 'packages/utils/src/owner.ts', label: 'owner.ts' },
              {
                value: 'packages/utils/src/useStableCallback.ts',
                label: 'useStableCallback.ts',
              },
              {
                value: 'packages/utils/src/useAnimationFrame.ts',
                label: 'useAnimationFrame.ts',
              },
              {
                value: 'packages/utils/src/visuallyHidden.ts',
                label: 'visuallyHidden.ts',
              },
              { value: 'packages/utils/src/warn.ts', label: 'warn.ts' },
            ],
          },
          { value: 'packages/utils/package.json', label: 'package.json' },
        ],
      },
    ],
  },
  {
    value: 'scripts',
    label: 'scripts',
    children: [
      {
        value: 'scripts/api-docs-builder',
        label: 'api-docs-builder',
        children: [{ value: 'scripts/api-docs-builder/index.ts', label: 'index.ts' }],
      },
      { value: 'scripts/changelog.config.mjs', label: 'changelog.config.mjs' },
      { value: 'scripts/tsconfig.json', label: 'tsconfig.json' },
    ],
  },
  {
    value: 'test',
    label: 'test',
    children: [
      {
        value: 'test/e2e',
        label: 'e2e',
        children: [{ value: 'test/e2e/index.test.ts', label: 'index.test.ts' }],
      },
      {
        value: 'test/regressions',
        label: 'regressions',
        children: [{ value: 'test/regressions/index.test.ts', label: 'index.test.ts' }],
      },
      { value: 'test/setupVitest.ts', label: 'setupVitest.ts' },
      { value: 'test/package.json', label: 'package.json' },
    ],
  },
  { value: '.editorconfig', label: '.editorconfig' },
  { value: '.gitignore', label: '.gitignore' },
  { value: 'CHANGELOG.md', label: 'CHANGELOG.md' },
  { value: 'CONTRIBUTING.md', label: 'CONTRIBUTING.md' },
  { value: 'LICENSE', label: 'LICENSE' },
  { value: 'README.md', label: 'README.md' },
  { value: 'babel.config.mjs', label: 'babel.config.mjs' },
  { value: 'eslint.config.mjs', label: 'eslint.config.mjs' },
  { value: 'lerna.json', label: 'lerna.json' },
  { value: 'netlify.toml', label: 'netlify.toml' },
  { value: 'nx.json', label: 'nx.json' },
  { value: 'package.json', label: 'package.json' },
  { value: 'pnpm-lock.yaml', label: 'pnpm-lock.yaml' },
  { value: 'pnpm-workspace.yaml', label: 'pnpm-workspace.yaml' },
  { value: 'prettier.config.mjs', label: 'prettier.config.mjs' },
  { value: 'tsconfig.json', label: 'tsconfig.json' },
  { value: 'vitest.config.mts', label: 'vitest.config.mts' },
  { value: 'vitest.shared.mts', label: 'vitest.shared.mts' },
];
