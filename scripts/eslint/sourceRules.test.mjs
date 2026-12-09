import { RuleTester } from 'eslint';
import baseUiSourceRules from './sourceRules.mjs';

if (typeof globalThis.describe !== 'function') {
  globalThis.describe = (_title, fn) => fn();
}

if (typeof globalThis.it !== 'function') {
  globalThis.it = (_title, fn) => fn();
}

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
    { code: "throw new Error('a');", errors },
    { code: 'throw new RangeError(`a`);', errors },
    { code: "throw new Error('a' + 'Base UI: ');", errors },
    { code: "throw new Error(['a', 'Base UI: b'].join(''));", errors },
  ],
});
