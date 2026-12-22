import { getComputedStyle, getNodeName, isHTMLElement } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { isElementVisible } from '../../../internals/composite/listIndex';

export type FocusableElement = HTMLElement | SVGElement;

const CANDIDATE_SELECTOR =
  'a[href],button,input:not([type="hidden"]),select,textarea,details>summary:first-of-type,details,iframe,object,embed,[tabindex],[contenteditable]:not([contenteditable="false"]),audio[controls],video[controls]';

function isFocusable(element: Element | null): element is FocusableElement {
  if (
    !element?.isConnected ||
    !element.matches(CANDIDATE_SELECTOR) ||
    element.matches(':disabled') ||
    // The summary takes focus instead when there is one.
    (getNodeName(element) === 'details' && element.querySelector(':scope>summary')) ||
    !isElementVisible(element)
  ) {
    return false;
  }

  let child: Element | null = null;
  let current: Element | null = element;
  while (current) {
    if (
      current.matches('[inert],[hidden]') ||
      (child &&
        ((current.matches('details:not([open])') && !child.matches('summary:first-of-type')) ||
          getComputedStyle(current).display === 'none'))
    ) {
      return false;
    }
    child = current;
    current =
      current.assignedSlot ||
      current.parentElement ||
      (current.getRootNode() as Partial<ShadowRoot>).host ||
      null;
  }

  return true;
}

function hasTabIndex(element: FocusableElement) {
  return (
    element.tabIndex >= 0 ||
    // Not every browser reports these as tabbable.
    /^(details|audio|video)$/.test(getNodeName(element)) ||
    (element as HTMLElement).isContentEditable
  );
}

/** Whether Tab stops at the radio in its group: at the checked one, or else at the first one. */
function isRadioTabStop(element: FocusableElement, elements: FocusableElement[]) {
  const { type, name, form } = element as HTMLInputElement;
  if (type !== 'radio' || !name) {
    return true;
  }
  const group = (elements as HTMLInputElement[]).filter(
    (radio) => radio.type === type && radio.name === name && radio.form === form,
  );
  return element === (group.find((radio) => radio.checked) || group[0]);
}

/**
 * Appends the composed-tree descendants of `container` that pass `test` to `list`, in tree order.
 */
function appendDescendants<T extends Element>(
  container: Element,
  test: (element: Element) => element is T,
  list: T[],
) {
  const assignedElements = (container as HTMLSlotElement).assignedElements?.({ flatten: true });
  Array.from(
    assignedElements?.length ? assignedElements : (container.shadowRoot || container).children,
  ).forEach((child) => {
    if (test(child)) {
      list.push(child);
    }
    appendDescendants(child, test, list);
  });
  return list;
}

export function isTabbable(element: Element | null) {
  return isFocusable(element) && hasTabIndex(element);
}

export function tabbable(container: Element) {
  const elements = appendDescendants(container, isFocusable, []);
  return elements.filter((element) => hasTabIndex(element) && isRadioTabStop(element, elements));
}

function getTabbableIn(container: HTMLElement, dir: 1 | -1): FocusableElement | undefined {
  const list = tabbable(container);
  const len = list.length;
  if (len === 0) {
    return undefined;
  }

  const active = activeElement(ownerDocument(container)) as FocusableElement;
  const index = list.indexOf(active);
  // eslint-disable-next-line no-nested-ternary
  const nextIndex = index === -1 ? (dir === 1 ? 0 : len - 1) : index + dir;

  return list[nextIndex];
}

export function getNextTabbable(referenceElement: Element | null): FocusableElement | null {
  return (
    getTabbableIn(ownerDocument(referenceElement).body, 1) || (referenceElement as FocusableElement)
  );
}

export function getPreviousTabbable(referenceElement: Element | null): FocusableElement | null {
  return (
    getTabbableIn(ownerDocument(referenceElement).body, -1) ||
    (referenceElement as FocusableElement)
  );
}

export function getTabbableNearElement(
  referenceElement: Element | null,
  direction: 1 | -1,
  exclude?: Element | null,
): FocusableElement | null {
  if (!referenceElement) {
    return null;
  }

  // The reference marks the position, even if it can't take focus.
  const list = appendDescendants(
    ownerDocument(referenceElement).body,
    (element): element is FocusableElement => element === referenceElement || isFocusable(element),
    [],
  );
  const index = list.indexOf(referenceElement as FocusableElement);
  if (index < 0) {
    return null;
  }

  const elements = isFocusable(referenceElement)
    ? list
    : list.filter((element) => element !== referenceElement);
  for (let offset = 1; offset < list.length; offset += 1) {
    const element = list[(index + direction * offset + list.length) % list.length];
    if (hasTabIndex(element) && !contains(exclude, element) && isRadioTabStop(element, elements)) {
      return element;
    }
  }

  return list[index];
}

export function isOutsideEvent(event: FocusEvent | React.FocusEvent, container?: Element) {
  const containerElement = container || (event.currentTarget as Element);
  const relatedTarget = event.relatedTarget as HTMLElement | null;
  return !relatedTarget || !contains(containerElement, relatedTarget);
}

export function disableFocusInside(container: HTMLElement) {
  const tabbableElements = tabbable(container);
  tabbableElements.forEach((element) => {
    element.dataset.tabindex = element.getAttribute('tabindex') || '';
    element.setAttribute('tabindex', '-1');
  });
}

export function enableFocusInside(container: HTMLElement) {
  const elements: HTMLElement[] = [];
  appendDescendants(
    container,
    (element): element is HTMLElement =>
      isHTMLElement(element) && element.matches('[data-tabindex]'),
    elements,
  );
  elements.forEach((element) => {
    const tabindex = element.dataset.tabindex;
    delete element.dataset.tabindex;
    if (tabindex) {
      element.setAttribute('tabindex', tabindex);
    } else {
      element.removeAttribute('tabindex');
    }
  });
}
