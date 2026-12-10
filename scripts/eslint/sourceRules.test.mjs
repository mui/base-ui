import { ESLint, RuleTester } from 'eslint';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import baseUiSourceRules from './sourceRules.mjs';

Object.assign(RuleTester, { describe, it, itOnly: it.only });

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const { rules } = baseUiSourceRules;
const errors = [{ messageId: 'prefix' }];

ruleTester.run('error-message-prefix', rules['error-message-prefix'], {
  valid: [
    "throw new Error('Base UI: a');",
    'throw new Error(`Base UI: a`);',
    "throw new TypeError('Base UI: ' + a);",
    "throw new Error(['Base UI: a', 'b'].join('\\n'));",
    // Not resolvable statically.
    'throw new Error(message);',
    "const error = new Error('a');",
  ],
  invalid: [
    { code: 'throw new Error();', output: null, errors },
    {
      code: "throw new Error('a');",
      output: "throw new Error('Base UI: a');",
      errors,
    },
    {
      code: `throw new RangeError(\`Invalid value: \${value}\`);`,
      output: `throw new RangeError(\`Base UI: Invalid value: \${value}\`);`,
      errors,
    },
    { code: "throw new Error('a' + 'Base UI: ');", output: null, errors },
    { code: "throw new Error(['a', 'Base UI: b'].join(''));", output: null, errors },
  ],
});

const sourceLinter = new ESLint();
const filePath = new URL('../../packages/utils/src/shadowDom.ts', import.meta.url);

async function diagnostics(code, message) {
  const [result] = await sourceLinter.lintText(code, { filePath: fileURLToPath(filePath) });
  expect(result.messages.filter((entry) => entry.fatal)).toEqual([]);
  return result.messages
    .filter((entry) => entry.message.includes(message))
    .map((entry) => entry.line);
}

describe('DOM source restrictions', () => {
  it('reports node containment and allows an aliased class list', async () => {
    const lines = await diagnostics(
      'export function check(el: Element, child: Element) {\n' +
        '  const tokens = el.classList;\n' +
        "  if (tokens.contains('selected')) { return false; }\n  return el.contains(child);\n" +
        '}',
      'Use `contains(parent, child)`',
    );
    expect(lines).toEqual([4]);
  }, 15_000);

  it('reports global document and window member access and allows local bindings', async () => {
    const lines = await diagnostics(
      'export function append(document: Document, window: Window, node: Node) {\n' +
        '  document.body.append(node);\n' +
        '  return window.document;\n' +
        '}\n' +
        'export const body = document.body;\n' +
        'export const location = window.location;',
      'the global points at the wrong realm',
    );
    expect(lines).toEqual([5, 6]);
  });
});
