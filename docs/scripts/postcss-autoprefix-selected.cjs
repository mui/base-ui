/* eslint-disable @typescript-eslint/no-require-imports -- Next.js loads PostCSS plugins through require(). */

const autoprefixer = require('autoprefixer');
const postcss = require('postcss');

// Add more properties to this list as needed.
const properties = new Set(['user-select']);

module.exports = () => {
  const processor = postcss([autoprefixer({ env: 'stable', remove: false })]);

  return {
    postcssPlugin: 'autoprefix-selected',
    OnceExit(root) {
      // Autoprefixer has no property allowlist. Give it only eligible declarations
      // and keep declarations from the same block together for fallback detection.
      const input = postcss.root();
      const blocks = new Map();
      const originals = new Map();

      root.walkDecls((declaration) => {
        const property = declaration.prop.toLowerCase().replace(/^-[a-z]+-/, '');
        if (!properties.has(property)) {
          return;
        }

        let block = blocks.get(declaration.parent);
        if (!block) {
          block = postcss.rule({ selector: '.autoprefix' });
          blocks.set(declaration.parent, block);
          input.append(block);
        }

        const copy = declaration.clone();
        block.append(copy);
        originals.set(copy, declaration);
      });

      if (originals.size === 0) {
        return;
      }

      processor.process(input, { from: __filename }).sync();
      let prefixes = [];
      input.walkDecls((declaration) => {
        const original = originals.get(declaration);
        if (original) {
          for (const prefix of prefixes) {
            original.before(prefix.clone());
          }
          prefixes = [];
        } else {
          prefixes.push(declaration);
        }
      });
    },
  };
};

module.exports.postcss = true;
