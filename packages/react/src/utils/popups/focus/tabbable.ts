import { getComputedStyle, getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { isElementVisible } from '../../../internals/composite/listIndex';

export type FocusableElement = HTMLElement | SVGElement;

const CANDIDATE_SELECTOR =
  'a[href],button,input,select,textarea,summary,details,iframe,object,embed,[tabindex],[contenteditable]:not([contenteditable="false"]),audio[controls],video[controls]';

// The first `summary` child is the only one that toggles its `details`.
const EXCLUDED_SELECTOR = 'input[type="hidden"],summary:not(details>summary:first-of-type)';

// A form exposes its named controls as properties, which can shadow the built-in ones. These helpers
// go through the prototype so a control's name can't break the walk or make it endless.
function matches(element: Element, selector: string) {
  return Element.prototype.matches.call(element, selector);
}

export function getComposedParentElement(element: Element): Element | null {
  const parent =
    Reflect.get(Element.prototype, 'assignedSlot', element) ??
    Reflect.get(Element.prototype, 'parentElement', element);
  if (parent) {
    return parent;
  }

  const root = Node.prototype.getRootNode.call(element);
  return isShadowRoot(root) ? root.host : null;
}

function getDetailsSummary(details: Element) {
  return details.querySelector(':scope>summary');
}

export function isFocusableCandidate(element: Element | null): element is FocusableElement {
  return (
    element != null &&
    matches(element, CANDIDATE_SELECTOR) &&
    !matches(element, EXCLUDED_SELECTOR) &&
    (getNodeName(element) !== 'details' || !getDetailsSummary(element))
  );
}

function isFocusableElement(element: Element | null): element is FocusableElement {
  if (
    !isFocusableCandidate(element) ||
    matches(element, ':disabled') ||
    matches(element, '[inert],[hidden]') ||
    !isElementVisible(element)
  ) {
    return false;
  }

  for (
    let ancestor = getComposedParentElement(element);
    ancestor;
    ancestor = getComposedParentElement(ancestor)
  ) {
    const nodeName = getNodeName(ancestor);

    if (
      matches(ancestor, '[inert],[hidden]') ||
      (nodeName === 'details' &&
        !(ancestor as HTMLDetailsElement).open &&
        !contains(getDetailsSummary(ancestor), element)) ||
      // `checkVisibility()` already covers the ancestors.
      (!element.checkVisibility &&
        nodeName !== 'slot' &&
        getComputedStyle(ancestor).display === 'none')
    ) {
      return false;
    }
  }

  return true;
}

export function isInTabOrder(element: FocusableElement) {
  return (
    element.tabIndex >= 0 ||
    // Browsers can report `-1` for these even though they are tabbable without a `tabindex`. They
    // ignore an invalid `tabindex`, as if it were missing.
    (Number.isNaN(parseInt(element.getAttribute('tabindex') ?? '', 10)) &&
      (matches(element, 'details,audio,video') || (element as HTMLElement).isContentEditable))
  );
}

export function isTabbableRadio(element: FocusableElement, candidates: FocusableElement[]) {
  const { name, form } = element as HTMLInputElement;

  const isInGroup = (candidate: Element): candidate is HTMLInputElement =>
    matches(candidate, 'input[type="radio"]') &&
    (candidate as HTMLInputElement).name === name &&
    (candidate as HTMLInputElement).form === form;

  if (!name || !isInGroup(element)) {
    return true;
  }

  return (
    (candidates.find((candidate) => isInGroup(candidate) && candidate.checked) ||
      candidates.find(isInGroup)) === element
  );
}

export function getComposedChildren(container: Element): Element[] {
  // Check the name rather than the method: a form exposes its named controls as properties.
  if (getNodeName(container) === 'slot') {
    const assignedElements = (container as HTMLSlotElement).assignedElements({ flatten: true });
    if (assignedElements.length > 0) {
      return assignedElements;
    }
  }

  return Array.from(
    container.shadowRoot?.children ?? Reflect.get(Element.prototype, 'children', container),
  );
}

/**
 * Appends the composed-tree descendants of `container` that pass `test` to `list`, in tree order.
 */
function appendDescendants<T extends Element>(
  container: Element,
  test: (element: Element) => element is T,
  list: T[],
) {
  getComposedChildren(container).forEach((child) => {
    if (test(child)) {
      list.push(child);
    }

    appendDescendants(child, test, list);
  });
}

export function isTabbable(element: Element | null) {
  return isFocusableElement(element) && isInTabOrder(element);
}

/** Includes hidden and disabled elements, unlike `focusable`. */
export function getFocusableCandidates(container: Element) {
  const candidates: FocusableElement[] = [];
  appendDescendants(container, isFocusableCandidate, candidates);
  return candidates;
}

export function focusable(container: Element) {
  return getFocusableCandidates(container).filter(isFocusableElement);
}

export function tabbable(container: Element) {
  const candidates = focusable(container);
  return candidates.filter(
    (element) => isInTabOrder(element) && isTabbableRadio(element, candidates),
  );
}

function getTabbableFromFocus(
  referenceElement: Element | null,
  dir: 1 | -1,
): FocusableElement | null {
  const doc = ownerDocument(referenceElement);
  const list = tabbable(doc.body);
  const index = list.indexOf(activeElement(doc) as FocusableElement);

  return (
    list[index === -1 && dir === -1 ? list.length - 1 : index + dir] ||
    (referenceElement as FocusableElement)
  );
}

export function getNextTabbable(referenceElement: Element | null) {
  return getTabbableFromFocus(referenceElement, 1);
}

export function getPreviousTabbable(referenceElement: Element | null) {
  return getTabbableFromFocus(referenceElement, -1);
}

export function getTabbableNearElement(
  referenceElement: Element | null,
  direction: 1 | -1,
  exclude?: Element | null,
): FocusableElement | null {
  if (!referenceElement) {
    return null;
  }

  // Keep the anchor's composed-tree position separate from the focusable radio candidates.
  const list: FocusableElement[] = [];
  appendDescendants(ownerDocument(referenceElement).body, isFocusableCandidate, list);
  const index = list.indexOf(referenceElement as FocusableElement);
  if (index === -1) {
    return null;
  }

  const candidates = list.filter(isFocusableElement);
  for (let offset = 1; offset < list.length; offset += 1) {
    const element = list[(index + direction * offset + list.length) % list.length];
    if (
      !contains(exclude, element) &&
      isTabbable(element) &&
      isTabbableRadio(element, candidates)
    ) {
      return element;
    }
  }

  return list[index];
}

export function isOutsideEvent(event: FocusEvent | React.FocusEvent, container?: Element) {
  return !contains(container || (event.currentTarget as Element), event.relatedTarget as Element);
}

export function disableFocusInside(container: HTMLElement) {
  tabbable(container).forEach((element) => {
    element.dataset.tabindex = element.getAttribute('tabindex') || '';
    element.setAttribute('tabindex', '-1');
  });
}

export function enableFocusInside(container: HTMLElement) {
  const elements: FocusableElement[] = [];
  appendDescendants(
    container,
    (element): element is FocusableElement => matches(element, '[data-tabindex]'),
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
