import stylelint from 'stylelint';
import { describe, expect, it } from 'vitest';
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

    expect(warnings).toEqual([
      'Add "-webkit-user-select: none" before "user-select": Older Safari versions require the prefixed property. (base-ui/require-webkit-user-select)',
    ]);
  });

  it('allows user-select paired with the -webkit- prefix', async () => {
    const warnings = await lint(`
      .Test {
        -webkit-user-select: none;
        user-select: none;
      }
    `);

    expect(warnings).toEqual([]);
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

    expect(warnings).toHaveLength(1);
  });

  it('inserts the prefixed declaration on fix', async () => {
    const result = await stylelint.lint({
      code: '.Test {\n  color: red;\n  user-select: none;\n}\n',
      config,
      fix: true,
    });

    expect(result.code).toBe(
      '.Test {\n  color: red;\n  -webkit-user-select: none;\n  user-select: none;\n}\n',
    );
  });
  it.each([
    {
      name: 'later values',
      input: '.x { user-select: text; user-select: none; }',
      output:
        '.x { -webkit-user-select: text; user-select: text; -webkit-user-select: none; user-select: none; }',
    },
    {
      name: 'important declarations',
      input:
        '.x { -webkit-user-select: text !important; user-select: none !important; user-select: text; }',
      output:
        '.x { -webkit-user-select: none !important; user-select: none !important; -webkit-user-select: text; user-select: text; }',
    },
  ])('preserves $name when fixing overrides', async ({ input, output }) => {
    const result = await stylelint.lint({ code: input, config, fix: true });

    expect(result.code).toBe(output);
    expect(await lint(output)).toEqual([]);
  });
});
