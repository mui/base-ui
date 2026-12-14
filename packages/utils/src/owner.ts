export { getWindow as ownerWindow } from '@floating-ui/utils/dom';

export function ownerDocument(node: Element | null) {
  // eslint-disable-next-line mui/no-global-realm-access -- The owner helper falls back to the global document when there is no node.
  return node?.ownerDocument || document;
}
