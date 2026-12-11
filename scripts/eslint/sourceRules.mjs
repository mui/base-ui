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

function isGlobalReference(sourceCode, identifier) {
  const scope = sourceCode.getScope(identifier);
  const reference = scope.references.find((entry) => entry.identifier === identifier);
  return !reference?.resolved?.defs.length;
}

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
        if (!isGlobalReference(context.sourceCode, node.object)) {
          return;
        }

        context.report({ node, messageId: 'realm' });
      },
    };
  },
};

const noGlobalDomInstanceof = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      constructor:
        'Use the `is*` checks from `@floating-ui/utils/dom`: a global constructor is from the wrong realm inside iframes.',
    },
  },
  create(context) {
    return {
      'BinaryExpression[operator="instanceof"][right.type="Identifier"]'(node) {
        if (
          /^(Node|Element|Document|Window|ShadowRoot|(HTML|SVG)\w*Element)$/.test(
            node.right.name,
          ) &&
          isGlobalReference(context.sourceCode, node.right)
        ) {
          context.report({ node, messageId: 'constructor' });
        }
      },
    };
  },
};

function restrictDomMethod(name, interfaceName, message) {
  return {
    meta: { type: 'problem', schema: [], messages: { method: message } },
    create(context) {
      const { program, esTreeNodeToTSNodeMap } = context.sourceCode.parserServices;
      if (!program) {
        return {};
      }

      const checker = program.getTypeChecker();

      return {
        [`CallExpression[callee.type="MemberExpression"][callee.property.name="${name}"][callee.computed=false][arguments.length=1]`](
          node,
        ) {
          const receiver = esTreeNodeToTSNodeMap.get(node.callee.object);
          const type = checker.getNonNullableType(checker.getTypeAtLocation(receiver));
          const method = checker.getPropertyOfType(type, name);

          if (
            method?.declarations?.some(
              (declaration) =>
                declaration.parent.name?.text === interfaceName &&
                program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
            )
          ) {
            context.report({ node, messageId: 'method' });
          }
        },
      };
    },
  };
}

export default {
  meta: { name: 'base-ui' },
  rules: {
    'error-message-prefix': errorMessagePrefix,
    'no-global-realm-access': noGlobalRealmAccess,
    'no-global-dom-instanceof': noGlobalDomInstanceof,
    'no-native-node-contains': restrictDomMethod(
      'contains',
      'Node',
      'Use `contains(parent, child)` from `@base-ui/utils/shadowDom`: it crosses shadow roots.',
    ),
    'no-native-element-closest': restrictDomMethod(
      'closest',
      'Element',
      'Use `closest(node, selector)` from `@base-ui/utils/shadowDom`: it crosses shadow roots.',
    ),
  },
};
