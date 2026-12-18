import { getComposedParentElement } from '../../../utils/popups/focus/tabbable';

/**
 * Which keys a control inside a tree item handles itself.
 * Keys assigned to `tree` navigate the item and the tree instead.
 */
export interface ControlKeys {
  /**
   * Left and Right arrows. With `tree`, they move to the previous or next cell,
   * and back to the item from the first one. In a text input, they move the
   * caret until it reaches the start or end of the text.
   */
  horizontal?: 'control' | 'tree' | undefined;
  /**
   * Up and Down arrows. With `tree`, they move to the same cell of the previous or next item.
   */
  vertical?: 'control' | 'tree' | undefined;
  /**
   * Home and End. With `tree`, they move to the first or last cell of the item, and
   * Ctrl+Home and Ctrl+End to the same cell of the first or last item.
   */
  homeEnd?: 'control' | 'tree' | undefined;
  /**
   * Escape. With `tree`, it moves focus back to the item.
   */
  escape?: 'control' | 'tree' | undefined;
}

/** The tree handles every navigation key: the control only acts on Enter and Space. */
export const ACTION_CONTROL_KEYS: Required<ControlKeys> = {
  horizontal: 'tree',
  vertical: 'tree',
  homeEnd: 'tree',
  escape: 'tree',
};

/** The control handles every navigation key, as a widget that uses them does. */
export const WIDGET_CONTROL_KEYS: Required<ControlKeys> = {
  horizontal: 'control',
  vertical: 'control',
  homeEnd: 'control',
  escape: 'control',
};

// Popup triggers such as `<Select.Trigger>` and `<Menu.Trigger>` open with the vertical arrows.
const POPUP_TRIGGER_CONTROL_KEYS: Required<ControlKeys> = {
  ...ACTION_CONTROL_KEYS,
  vertical: 'control',
};

// Inputs that act on a press, like a button.
const ACTION_INPUT_TYPES = new Set([
  'checkbox',
  'button',
  'submit',
  'reset',
  'image',
  'color',
  'file',
]);
// Single-line fields don't use the vertical arrows, so those still move between items.
const SINGLE_LINE_TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password']);
// Fields whose caret `selectionStart` exposes. Email and number fields hide it, so
// the tree can't tell when the caret reaches an edge, and they keep the arrows.
const CARET_TEXT_TYPES = new Set(['text', 'search', 'url', 'tel', 'password']);

// Widgets that use the arrow keys, on the focused element or on a composite around it, such as
// the radio group of a focused radio.
const WIDGET_ROLES = new Set([
  'combobox',
  'grid',
  'listbox',
  'menu',
  'menubar',
  'radiogroup',
  'searchbox',
  'slider',
  'spinbutton',
  'tablist',
  'textbox',
  'toolbar',
  'tree',
  'treegrid',
]);

/** Whether `element` opens a popup that the vertical arrows open, unlike a dialog. */
function hasArrowPopup(element: Element): boolean {
  const popup = element.getAttribute('aria-haspopup');
  return popup != null && popup !== 'false' && popup !== 'dialog';
}

function getTextFieldKeys(element: HTMLInputElement | HTMLTextAreaElement): Required<ControlKeys> {
  const isInput = element.localName === 'input';
  const type = isInput ? element.type : 'textarea';
  // A `list` attribute attaches native suggestions, which the vertical arrows browse, as do
  // the options of a combobox input.
  const singleLineText =
    isInput &&
    SINGLE_LINE_TEXT_TYPES.has(type) &&
    !element.hasAttribute('list') &&
    element.getAttribute('role') !== 'combobox' &&
    !hasArrowPopup(element);
  return {
    // The tree takes the horizontal arrows once they can't move the caret.
    horizontal: !isInput || CARET_TEXT_TYPES.has(type) ? 'tree' : 'control',
    vertical: singleLineText ? 'tree' : 'control',
    homeEnd: 'control',
    // A search field clears its value on Escape.
    escape: type === 'search' && element.value !== '' ? 'control' : 'tree',
  };
}

/**
 * The keys a control keeps by default, from what it is. Read on each key press, so it follows
 * the element's current attributes, such as the value of a search field.
 * `container` bounds the search for a composite widget around the control.
 */
export function getDefaultControlKeys(element: Element, container: Element): Required<ControlKeys> {
  const name = element.localName;
  if (name === 'input') {
    const input = element as HTMLInputElement;
    if (ACTION_INPUT_TYPES.has(input.type)) {
      return ACTION_CONTROL_KEYS;
    }
    return getTextFieldKeys(input);
  }
  if (name === 'textarea') {
    return getTextFieldKeys(element as HTMLTextAreaElement);
  }
  if (
    name === 'select' ||
    (element as HTMLElement).isContentEditable ||
    element.matches('[contenteditable]:not([contenteditable="false"])')
  ) {
    return WIDGET_CONTROL_KEYS;
  }
  // A popup trigger with a widget role, such as `<Select.Trigger>`, only needs the vertical arrows.
  if (hasArrowPopup(element)) {
    return POPUP_TRIGGER_CONTROL_KEYS;
  }
  for (
    let node: Element | null = element;
    node != null && node !== container;
    node = getComposedParentElement(node)
  ) {
    if (WIDGET_ROLES.has(node.getAttribute('role') ?? '')) {
      return WIDGET_CONTROL_KEYS;
    }
  }
  return ACTION_CONTROL_KEYS;
}
