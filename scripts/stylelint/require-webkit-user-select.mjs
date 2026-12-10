import stylelint from 'stylelint';

const ruleName = 'base-ui/require-webkit-user-select';

const PROPERTY = 'user-select';
const PREFIXED_PROPERTY = '-webkit-user-select';

const messages = stylelint.utils.ruleMessages(ruleName, {
  missing: (value) =>
    `Add "${PREFIXED_PROPERTY}: ${value}" before "${PROPERTY}": Older Safari versions require the prefixed property.`,
  mismatch:
    'Match the order, values, and priority of user-select declarations in their -webkit-user-select counterparts.',
});

const rule = (primary) => {
  return (root, result) => {
    const validOptions = stylelint.utils.validateOptions(result, ruleName, {
      actual: primary,
      possible: [true, false],
    });

    if (!validOptions || primary === false) {
      return;
    }

    const blocks = new Set();
    root.walkDecls(/^user-select$/i, (declaration) => {
      blocks.add(declaration.parent);
    });

    for (const block of blocks) {
      const standard = [];
      const prefixed = [];
      block.each((node) => {
        if (node.type === 'decl') {
          const property = node.prop.toLowerCase();
          if (property === PROPERTY) {
            standard.push(node);
          } else if (property === PREFIXED_PROPERTY) {
            prefixed.push(node);
          }
        }
      });

      // A stale prefixed declaration can override a new fallback, especially with !important.
      const matches = standard.every(
        (declaration, index) =>
          declaration.value === prefixed[index]?.value &&
          Boolean(declaration.important) === Boolean(prefixed[index]?.important),
      );
      if (matches && standard.length === prefixed.length) {
        continue;
      }

      const first = standard[0];
      stylelint.utils.report({
        ruleName,
        result,
        node: first,
        message:
          prefixed.length === 0
            ? messages.missing(first.value + (first.important ? ' !important' : ''))
            : messages.mismatch,
        word: first.prop,
        fix: () => {
          for (const declaration of prefixed) {
            declaration.remove();
          }
          for (const declaration of standard) {
            declaration.cloneBefore({ prop: PREFIXED_PROPERTY });
          }
        },
      });
    }
  };
};

const plugin = stylelint.createPlugin(
  ruleName,
  Object.assign(rule, { ruleName, messages, meta: { fixable: true } }),
);

export { messages, ruleName };

export default plugin;
