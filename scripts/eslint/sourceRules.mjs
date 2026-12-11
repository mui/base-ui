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
    fixable: 'code',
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

        const message = error.arguments[0];
        const text = message ? leadingText(message) : '';

        if (text === null || text.startsWith(ERROR_PREFIX)) {
          return;
        }

        context.report({
          node: error,
          messageId: 'prefix',
          fix(fixer) {
            if (message?.type !== 'Literal' && message?.type !== 'TemplateLiteral') {
              return null;
            }

            const start = message.range[0];
            return fixer.insertTextAfterRange([start, start + 1], ERROR_PREFIX);
          },
        });
      },
    };
  },
};

const noGlobalRealmAccess = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      realm:
        'Use `ownerDocument(node)` or `ownerWindow(node)` from `@base-ui/utils/owner`: ' +
        'the global points at the wrong realm inside iframes.',
    },
  },
  create(context) {
    return {
      'MemberExpression[object.type="Identifier"][object.name=/^(document|window)$/]'(node) {
        const scope = context.sourceCode.getScope(node);
        const reference = scope.references.find((entry) => entry.identifier === node.object);
        if (reference?.resolved?.defs.length) {
          return;
        }

        context.report({ node, messageId: 'realm' });
      },
    };
  },
};

const noNativeNodeContains = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      contains:
        'Use `contains(parent, child)` from `@base-ui/utils/shadowDom`: it crosses shadow roots.',
    },
  },
  create(context) {
    const { program, esTreeNodeToTSNodeMap } = context.sourceCode.parserServices;
    if (!program) {
      return {};
    }

    const checker = program.getTypeChecker();

    return {
      'CallExpression[callee.type="MemberExpression"][callee.property.name="contains"][callee.computed=false][arguments.length=1]'(
        node,
      ) {
        const receiver = esTreeNodeToTSNodeMap.get(node.callee.object);
        const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
        const method = checker.getPropertyOfType(type, 'contains');

        if (
          method?.declarations?.some(
            (declaration) =>
              declaration.parent.name?.text === 'Node' &&
              program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
          )
        ) {
          context.report({ node, messageId: 'contains' });
        }
      },
    };
  },
};

export default {
  meta: { name: 'base-ui' },
  rules: {
    'error-message-prefix': errorMessagePrefix,
    'no-global-realm-access': noGlobalRealmAccess,
    'no-native-node-contains': noNativeNodeContains,
  },
};
