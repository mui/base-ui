// Modified to add conditional `aria-hidden` support:
// https://github.com/theKashey/aria-hidden/blob/9220c8f4a4fd35f63bee5510a9f41a37264382d4/src/index.ts
import { getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { NOOP } from '@base-ui/utils/empty';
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

export function markOthers(avoidElements: Element[], options: MarkOthersOptions = {}): Undo {
  const { ariaHidden = false, mark = true } = options;
  if (!mark && !ariaHidden) {
    return NOOP;
  }

  const { body } = ownerDocument(avoidElements[0]);
  const keepElements = new Set<Element>();
  const stopElements = new Set<Element>();

  function keep(target: Element) {
    // The walk only visits light DOM descendants of body. Detached targets have no effect.
    const root = target.getRootNode();
    const element = isShadowRoot(root) ? root.host : target;

    stopElements.add(element);
    let node: Element | null = element;
    while (node && !keepElements.has(node)) {
      keepElements.add(node);
      node = node.parentElement;
    }
  }

  function getOutsideElements() {
    const outside: Element[] = [];

    function walk(parent: Element) {
      if (stopElements.has(parent)) {
        return;
      }

      for (const node of parent.children) {
        if (getNodeName(node) === 'script') {
          continue;
        }

        if (keepElements.has(node)) {
          walk(node);
        } else {
          outside.push(node);
        }
      }
    }

    walk(body);
    return outside;
  }

  avoidElements.forEach(keep);

  const releaseMarkers = mark && hold(getOutsideElements(), markerCounts, 'data-base-ui-inert', '');

  if (ariaHidden) {
    // Live regions are exempt from aria-hidden, but still get inert markers.
    body.querySelectorAll('[aria-live]:not([aria-live="off" i])').forEach(keep);
  }

  return mergeCleanups(
    releaseMarkers,
    ariaHidden && hold(getOutsideElements(), ariaHiddenCounts, 'aria-hidden', 'true'),
  );
}
