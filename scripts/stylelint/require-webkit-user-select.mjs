import stylelint from 'stylelint';

const ruleName = 'base-ui/require-webkit-user-select';

const PROPERTY = 'user-select';
const PREFIXED_PROPERTY = '-webkit-user-select';

const messages = stylelint.utils.ruleMessages(ruleName, {
  missing: (value) =>
    `Add "${PREFIXED_PROPERTY}: ${value}" before "${PROPERTY}": Older versions of Safari require the prefixed property.`,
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

    root.walkDecls(PROPERTY, (declaration) => {
      const hasPrefix = declaration.parent.some(
        (node) => node.type === 'decl' && node.prop.toLowerCase() === PREFIXED_PROPERTY,
      );

      if (hasPrefix) {
        return;
      }

      stylelint.utils.report({
        ruleName,
        result,
        node: declaration,
        message: messages.missing(declaration.value),
        word: declaration.prop,
        fix: () => {
          declaration.cloneBefore({ prop: PREFIXED_PROPERTY });
        },
      });
    });
  };
};

const plugin = stylelint.createPlugin(
  ruleName,
  Object.assign(rule, { ruleName, messages, meta: { fixable: true } }),
);

export { messages, ruleName };

export default plugin;
