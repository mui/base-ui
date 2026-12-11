import * as path from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const fixtureBuilds = new Map<string, Promise<string[]>>();

function buildFixture(name: string): Promise<string[]> {
  const cached = fixtureBuilds.get(name);
  if (cached) {
    return cached;
  }
  const pending = buildFixtureOnce(name);
  fixtureBuilds.set(name, pending);
  return pending;
}

async function buildFixtureOnce(name: string): Promise<string[]> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: true,
      lib: {
        entry: path.join(import.meta.dirname, 'fixtures', name),
        formats: ['es'],
      },
      rollupOptions: {
        external: ['react', 'react/jsx-runtime', 'react-dom'],
      },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  return outputs.flatMap((output) =>
    'output' in output
      ? output.output.flatMap((chunk) => (chunk.type === 'chunk' ? Object.keys(chunk.modules) : []))
      : [],
  );
}

const includes = (modules: string[], pattern: RegExp) => modules.some((id) => pattern.test(id));

describe('Tree tree shaking', () => {
  it.each([
    { name: 'the filtering plugin', pattern: /\/tree\/plugins\/TreeFilteringPlugin\.ts$/ },
    { name: 'the filter parts', pattern: /\/tree\/(filter-provider|input|clear)\// },
    { name: 'the collator-based matcher', pattern: /\/internals\/filter\.ts$/ },
  ])('keeps $name out of a tree without Tree.FilterProvider', async ({ pattern }) => {
    const rootOnly = await buildFixture('tree-root-only.tsx');
    const itemList = await buildFixture('tree-list.tsx');
    const withFilter = await buildFixture('tree-with-filter-provider.tsx');
    expect(includes(rootOnly, pattern)).toBe(false);
    expect(includes(itemList, pattern)).toBe(false);
    expect(includes(withFilter, pattern)).toBe(true);
  });

  it.each([
    { name: 'the provider', pattern: /\/tree\/action-provider\// },
    { name: 'the cell parts', pattern: /\/tree\/(action|link-action)\// },
    { name: 'the cell key handling', pattern: /\/tree\/grid\/utils\// },
    { name: 'the grid navigation', pattern: /\/tree\/grid\/plugins\/TreeGridPlugin\.ts$/ },
    { name: 'the focus guards', pattern: /\/utils\/popups\/focus\/FocusGuard\.tsx$/ },
  ])('keeps $name out of a tree without Tree.ActionProvider', async ({ pattern }) => {
    const itemList = await buildFixture('tree-list.tsx');
    const withControls = await buildFixture('tree-with-action-provider.tsx');
    expect(includes(itemList, pattern)).toBe(false);
    expect(includes(withControls, pattern)).toBe(true);
  });

  // `Tree.Checkbox` only shows the selection, so it doesn't need a real checkbox.
  it.each([
    { name: 'the Checkbox component', pattern: /\/src\/checkbox\// },
    { name: 'the CheckboxGroup component', pattern: /\/src\/checkbox-group\// },
  ])('keeps $name out of the trees that render Tree.Checkbox', async ({ pattern }) => {
    const itemList = await buildFixture('tree-list.tsx');
    const withControls = await buildFixture('tree-with-action-provider.tsx');
    expect(includes(itemList, /\/tree\/checkbox\/TreeCheckbox\.tsx$/)).toBe(true);
    expect(includes(withControls, /\/tree\/checkbox\/TreeCheckbox\.tsx$/)).toBe(true);
    expect(includes(itemList, pattern)).toBe(false);
    expect(includes(withControls, pattern)).toBe(false);
  });

  it('keeps the status plugin out of a tree without Tree.Status', async () => {
    const pattern = /\/tree\/plugins\/TreeStatusPlugin\.ts$/;
    const itemList = await buildFixture('tree-list.tsx');
    const withStatus = await buildFixture('tree-with-status.tsx');
    expect(includes(itemList, pattern)).toBe(false);
    expect(includes(withStatus, pattern)).toBe(true);
  });

  it('keeps the public createItems factory out of a standard Tree.Root-only build', async () => {
    const rootOnly = await buildFixture('tree-root-only.tsx');
    const withCreateItems = await buildFixture('tree-with-create-items.tsx');

    expect(rootOnly.some((id) => id.endsWith('/tree/items/createItems.ts'))).toBe(false);
    expect(withCreateItems.some((id) => id.endsWith('/tree/items/createItems.ts'))).toBe(true);
  });
});
