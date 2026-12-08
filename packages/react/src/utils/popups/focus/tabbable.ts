import { getComputedStyle, getNodeName, isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { isElementVisible } from '../../../internals/composite/listIndex';

export type FocusableElement = HTMLElement | SVGElement;

const CANDIDATE_SELECTOR =
  'a[href],button,input,select,textarea,summary,details,iframe,object,embed,[tabindex],[contenteditable]:not([contenteditable="false"]),audio[controls],video[controls]';

function getParentElement(element: Element) {
  const assignedSlot = (
    element as Element & {
      assignedSlot?: HTMLSlotElement | null | undefined;
    }
  ).assignedSlot;
  if (assignedSlot) {
    return assignedSlot;
  }

  if (element.parentElement) {
    return element.parentElement;
  }

  const rootNode = element.getRootNode();
  return isShadowRoot(rootNode) ? rootNode.host : null;
}

function getDetailsSummary(details: Element) {
  for (const child of details.children) {
    if (getNodeName(child) === 'summary') {
      return child;
    }
  }
  return undefined;
}

function isFocusableCandidate(element: Element | null): element is FocusableElement {
  const nodeName = element ? getNodeName(element) : '';

  return (
    element != null &&
    element.matches(CANDIDATE_SELECTOR) &&
    (nodeName !== 'summary' ||
      (element.parentElement != null &&
        getNodeName(element.parentElement) === 'details' &&
        getDetailsSummary(element.parentElement) === element)) &&
    (nodeName !== 'details' || getDetailsSummary(element) == null) &&
    (nodeName !== 'input' || (element as HTMLInputElement).type !== 'hidden')
  );
}

function isFocusableElement(
  element: Element | null,
  ancestorCache?: Map<Element, boolean>,
): element is FocusableElement {
  if (!isFocusableCandidate(element) || !element.isConnected || element.matches(':disabled')) {
    return false;
  }

  for (let current: Element | null = element; current; current = getParentElement(current)) {
    const isAncestor = current !== element;

    if (
      isAncestor &&
      getNodeName(current) === 'details' &&
      !(current as HTMLDetailsElement).open &&
      !contains(getDetailsSummary(current), element)
    ) {
      return false;
    }

    let visible = isAncestor ? ancestorCache?.get(current) : undefined;
    if (visible === undefined) {
      const isSlot = getNodeName(current) === 'slot';
      visible =
        !current.hasAttribute('inert') &&
        !current.hasAttribute('hidden') &&
        (isSlot ||
          (isAncestor
            ? getComputedStyle(current).display !== 'none'
            : isElementVisible(current, getComputedStyle(current))));
      if (isAncestor) {
        ancestorCache?.set(current, visible);
      }
    }

    if (!visible) {
      return false;
    }
  }

  return true;
}

export function getTabIndex(element: FocusableElement) {
  const tabIndex = element.tabIndex;
  if (tabIndex < 0) {
    const nodeName = getNodeName(element);
    if (
      nodeName === 'details' ||
      nodeName === 'audio' ||
      nodeName === 'video' ||
      (isHTMLElement(element) && element.isContentEditable)
    ) {
      return 0;
    }
  }

  return tabIndex;
}

function getNamedRadioInput(element: FocusableElement) {
  if (getNodeName(element) !== 'input') {
    return null;
  }

  const input = element as HTMLInputElement;
  return input.type === 'radio' && input.name !== '' ? input : null;
}

function isTabbableRadio(element: FocusableElement, candidates: FocusableElement[]) {
  const input = getNamedRadioInput(element);
  if (!input) {
    return true;
  }

  let firstMatch: HTMLInputElement | undefined;
  for (const candidate of candidates) {
    const radio = getNamedRadioInput(candidate);
    if (radio && radio.name === input.name && radio.form === input.form) {
      if (radio.checked) {
        return radio === input;
      }
      firstMatch ??= radio;
    }
  }

  return firstMatch === input;
}

function getComposedChildren(container: ParentNode): HTMLCollection | Element[] {
  if (isHTMLElement(container)) {
    if (getNodeName(container) === 'slot') {
      const assignedElements = (container as HTMLSlotElement).assignedElements({ flatten: true });
      if (assignedElements.length > 0) {
        return assignedElements;
      }
    }

    if (container.shadowRoot) {
      return container.shadowRoot.children;
    }
  }

  return container.children;
}

/**
 * Appends the composed-tree descendants of `container` that pass `test` to `list`, in tree order.
 */
function appendDescendants<T extends Element>(
  container: ParentNode,
  test: (element: Element) => element is T,
  list: T[],
) {
  for (const child of getComposedChildren(container)) {
    if (test(child)) {
      list.push(child);
    }

    appendDescendants(child, test, list);
  }
}

export function isTabbable(element: Element | null) {
  return isFocusableElement(element) && getTabIndex(element) >= 0;
}

export function focusable(container: Element) {
  const candidates: FocusableElement[] = [];
  appendDescendants(container, isFocusableCandidate, candidates);
  const ancestorCache = new Map<Element, boolean>();
  return candidates.filter((candidate) => isFocusableElement(candidate, ancestorCache));
}

export function tabbable(container: Element) {
  const candidates = focusable(container);
  return candidates.filter(
    (element) => getTabIndex(element) >= 0 && isTabbableRadio(element, candidates),
  );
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

  // Keep the anchor's composed-tree position separate from the focusable radio candidates.
  const list: FocusableElement[] = [];
  appendDescendants(ownerDocument(referenceElement).body, isFocusableCandidate, list);
  const index = list.indexOf(referenceElement as FocusableElement);
  if (index === -1) {
    return null;
  }

  const ancestorCache = new Map<Element, boolean>();
  let focusableCandidates: FocusableElement[] | null = null;
  for (let offset = 1; offset < list.length; offset += 1) {
    const element = list[(index + direction * offset + list.length) % list.length];
    if (
      !contains(exclude, element) &&
      getTabIndex(element) >= 0 &&
      isFocusableElement(element, ancestorCache)
    ) {
      if (!getNamedRadioInput(element)) {
        return element;
      }
      focusableCandidates ??= list.filter((item) => isFocusableElement(item, ancestorCache));
      if (isTabbableRadio(element, focusableCandidates)) {
        return element;
      }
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
