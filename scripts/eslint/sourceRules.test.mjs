import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import baseUiSourceRules from './sourceRules.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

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
