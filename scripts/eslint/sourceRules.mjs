const ERROR_PREFIX = 'Base UI: ';

function leadingText(node) {
  if (!node) {
    return null;
  }

  if (node.type === 'Literal') {
    return typeof node.value === 'string' ? node.value : null;
  }

  if (node.type === 'TemplateLiteral') {
    return node.quasis[0].value.cooked;
  }

  if (node.type === 'BinaryExpression' && node.operator === '+') {
    return leadingText(node.left);
  }

  const isArrayJoin =
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    node.callee.property.name === 'join' &&
    node.callee.object.type === 'ArrayExpression';

  if (isArrayJoin) {
    return leadingText(node.callee.object.elements[0]);
  }

  return null;
}

const errorMessagePrefix = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require error messages thrown by public packages to start with `Base UI: `.',
    },
    messages: {
      prefix: 'Start the error message with "Base UI: " so users can tell where it came from.',
    },
    schema: [],
  },
  create(context) {
    return {
      ThrowStatement(node) {
        const error = node.argument;

        if (error?.type !== 'NewExpression' || !/Error$/.test(error.callee.name ?? '')) {
          return;
        }

        const text = leadingText(error.arguments[0]);

        if (text === null || text.startsWith(ERROR_PREFIX)) {
          return;
        }

        context.report({ node: error, messageId: 'prefix' });
      },
    };
  },
};

export default {
  meta: { name: 'base-ui' },
  rules: {
    'error-message-prefix': errorMessagePrefix,
  },
};
