// Modified to add conditional `aria-hidden` support:
// https://github.com/theKashey/aria-hidden/blob/9220c8f4a4fd35f63bee5510a9f41a37264382d4/src/index.ts
import { getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument } from '@base-ui/utils/owner';

type Undo = () => void;

interface MarkOthersOptions {
  ariaHidden?: boolean | undefined;
  mark?: boolean | undefined;
}

const ariaHiddenCounts = new WeakMap<Element, number>();
const markerCounts = new WeakMap<Element, number>();

// Elements that the page hides itself.
const uncontrolledElements = new WeakSet<Element>();

function unwrapHost(node: Node | null): Element | null {
  if (!node) {
    return null;
  }

  return isShadowRoot(node) ? node.host : unwrapHost(node.parentNode);
}

function correctElements(parent: Element, targets: Iterable<Element>) {
  return Array.from(targets, (target) =>
    parent.contains(target) ? target : unwrapHost(target),
  ).filter((target): target is Element => parent.contains(target));
}

function getOutsideElements(root: Element, avoidElements: Element[]) {
  const outside: Element[] = [];
  const keep = new Set<Node>();
  const stopElements = new Set(avoidElements);

  avoidElements.forEach((element) => {
    let node: Node | null = element;
    while (node && !keep.has(node)) {
      keep.add(node);
      node = node.parentNode;
    }
  });

  function walk(parent: Element) {
    if (stopElements.has(parent)) {
      return;
    }

    Array.from(parent.children).forEach((node) => {
      if (getNodeName(node) === 'script') {
        return;
      }

      if (keep.has(node)) {
        walk(node);
      } else {
        outside.push(node);
      }
    });
  }

  walk(root);

  return outside;
}

function hold(
  elements: Element[],
  counts: WeakMap<Element, number>,
  attribute: string,
  value: string,
): Undo {
  elements.forEach((element) => {
    const count = counts.get(element) || 0;
    const currentValue = element.getAttribute(attribute);

    counts.set(element, count + 1);

    if (currentValue === null || currentValue === 'false') {
      element.setAttribute(attribute, value);
    } else if (!count && value) {
      uncontrolledElements.add(element);
    }
  });

  return () => {
    elements.forEach((element) => {
      const count = counts.get(element)! - 1;
      counts.set(element, count);

      // Only `aria-hidden` has a value.
      if (!count && !(value && uncontrolledElements.delete(element))) {
        element.removeAttribute(attribute);
      }
    });
  };
}

export function markOthers(
  uncorrectedAvoidElements: Element[],
  options: MarkOthersOptions = {},
): Undo {
  const { ariaHidden = false, mark = true } = options;
  const { body } = ownerDocument(uncorrectedAvoidElements[0]);
  const avoidElements = correctElements(body, uncorrectedAvoidElements);

  return mergeCleanups(
    mark && hold(getOutsideElements(body, avoidElements), markerCounts, 'data-base-ui-inert', ''),
    ariaHidden &&
      hold(
        getOutsideElements(
          body,
          avoidElements.concat(
            // `aria-live="off"` content is not a live region, so it is hidden like the rest of the
            // page.
            correctElements(body, body.querySelectorAll('[aria-live]:not([aria-live="off" i])')),
          ),
        ),
        ariaHiddenCounts,
        'aria-hidden',
        'true',
      ),
  );
}
