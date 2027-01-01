import { ownerWindow } from '@base-ui/utils/owner';
import { contains } from '@base-ui/utils/shadowDom';
import { getComposedParentElement } from '../../utils/popups/focus/tabbable';

const INTERACTIVE_ROLES = new Set([
  'button',
  'checkbox',
  'combobox',
  'link',
  'listbox',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'searchbox',
  'slider',
  'spinbutton',
  'switch',
  'tab',
  'textbox',
  'tree',
  'treeitem',
  'row',
  'treegrid',
]);

function isInteractiveElement(node: Element, row: Element): boolean {
  const win = ownerWindow(node);
  if (
    node instanceof win.HTMLButtonElement ||
    node instanceof win.HTMLInputElement ||
    node instanceof win.HTMLSelectElement ||
    node instanceof win.HTMLTextAreaElement
  ) {
    // Disabled ones too: an event on one of their descendants must not select or expand the item.
    return true;
  }
  if (node instanceof win.HTMLLabelElement) {
    const control = node.control;
    return control != null && contains(row, control);
  }
  if (node.localName === 'a') {
    return node.hasAttribute('href');
  }
  if (node.localName === 'audio' || node.localName === 'video') {
    return node.hasAttribute('controls');
  }
  if (!(node instanceof win.HTMLElement)) {
    return false;
  }
  return (
    node.isContentEditable ||
    node.localName === 'summary' ||
    INTERACTIVE_ROLES.has(node.getAttribute('role') ?? '')
  );
}

export function isWithinInteractiveContent(
  target: Element,
  row: Element,
  isOwner: (node: Element) => boolean,
): boolean {
  for (
    let node: Element | null = target;
    node !== null && node !== row;
    node = getComposedParentElement(node)
  ) {
    if (isOwner(node) || isInteractiveElement(node, row)) {
      return true;
    }
  }
  return false;
}
