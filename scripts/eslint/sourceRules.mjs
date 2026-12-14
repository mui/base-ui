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
