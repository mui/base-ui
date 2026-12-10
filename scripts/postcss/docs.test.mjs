import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const docsDirectory = fileURLToPath(new URL('../../docs/', import.meta.url));
const requireFromDocs = createRequire(new URL('../../docs/package.json', import.meta.url));
const postcss = requireFromDocs('postcss');
const { getPostCssPlugins } = requireFromDocs('next/dist/build/webpack/config/blocks/css/plugins');

it('adds user-select prefixes in the docs pipeline without prefixing other properties', async () => {
  const plugins = await getPostCssPlugins(docsDirectory);
  const processor = postcss(plugins);
  const options = {
    from: fileURLToPath(new URL('../../docs/src/demo.module.css', import.meta.url)),
  };

  const result = await processor.process(
    '.demo { user-select: text; user-select: none !important; backdrop-filter: blur(2px); }',
    options,
  );

  expect(result.css).toBe(
    '.demo { -webkit-user-select: text; user-select: text; -webkit-user-select: none !important; user-select: none !important; backdrop-filter: blur(2px); }',
  );
  expect((await processor.process(result.css, options)).css).toBe(result.css);
});
