import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import stylelint from 'stylelint';
import requireWebkitUserSelect, { ruleName } from './require-webkit-user-select.mjs';

const config = {
  plugins: [requireWebkitUserSelect],
  rules: { [ruleName]: true },
};

async function lint(code) {
  const result = await stylelint.lint({ code, config });

  return result.results[0].warnings.map((warning) => warning.text);
}

describe(`stylelint rule ${ruleName}`, () => {
  it('reports user-select without the -webkit- prefix in the same block', async () => {
    const warnings = await lint(`
      .Test {
        user-select: none;
      }
    `);

    assert.deepEqual(warnings, [
      'Add "-webkit-user-select: none" before "user-select": Safari only supports the prefixed property. (base-ui/require-webkit-user-select)',
    ]);
  });

  it('allows user-select paired with the -webkit- prefix', async () => {
    const warnings = await lint(`
      .Test {
        -webkit-user-select: none;
        user-select: none;
      }
    `);

    assert.deepEqual(warnings, []);
  });

  it('does not count a prefix from another block', async () => {
    const warnings = await lint(`
      .Other {
        -webkit-user-select: none;
      }

      .Test {
        user-select: text;
      }
    `);

    assert.equal(warnings.length, 1);
  });

  it('inserts the prefixed declaration on fix', async () => {
    const result = await stylelint.lint({
      code: '.Test {\n  color: red;\n  user-select: none;\n}\n',
      config,
      fix: true,
    });

    assert.equal(
      result.code,
      '.Test {\n  color: red;\n  -webkit-user-select: none;\n  user-select: none;\n}\n',
    );
  });
});
