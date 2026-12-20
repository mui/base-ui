// Modified to add conditional `aria-hidden` support:
// https://github.com/theKashey/aria-hidden/blob/9220c8f4a4fd35f63bee5510a9f41a37264382d4/src/index.ts
import { getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { NOOP } from '../../../internals/noop';

type Undo = () => void;

interface MarkOthersOptions {
  ariaHidden?: boolean | undefined;
  mark?: boolean | undefined;
}

const markerName = 'data-base-ui-inert';

let ariaHiddenCounterMap = new WeakMap<Element, number>();
let uncontrolledElementsSet = new WeakSet<Element>();
let markerCounterMap = new WeakMap<Element, number>();
let lockCount = 0;

export function markOthers(avoidElements: Element[], options: MarkOthersOptions = {}): Undo {
  const { ariaHidden, mark = true } = options;
  if (!mark && !ariaHidden) {
    return NOOP;
  }

  const body = ownerDocument(avoidElements[0]).body;
  const keepElements = new Set<Element>();
  const stopElements = new Set<Element>();

  function keep(target: Element) {
    stopElements.add(target);
    let node: Element | null = target;
    while (node && !keepElements.has(node)) {
      keepElements.add(node);
      node = node.parentElement;
    }
  }

  function collectOutsideElements(parent: Element, outside: Element[]) {
    if (stopElements.has(parent)) {
      return;
    }

    for (const node of parent.children) {
      if (getNodeName(node) === 'script') {
        continue;
      }

      if (keepElements.has(node)) {
        collectOutsideElements(node, outside);
      } else {
        outside.push(node);
      }
    }
  }

  for (const target of avoidElements) {
    // The walk only visits light DOM descendants of body. Detached targets have no effect.
    const root = target.getRootNode();
    keep(isShadowRoot(root) ? root.host : target);
  }

  const markedElements: Element[] = [];
  const hiddenElements: Element[] = [];

  if (mark) {
    // Collect before exempting live regions, which still need the inert marker.
    collectOutsideElements(body, markedElements);
  }

  if (ariaHidden) {
    // `aria-live="off"` content is not a live region, so it is hidden like the rest of the page.
    body.querySelectorAll('[aria-live]:not([aria-live="off" i])').forEach(keep);
    collectOutsideElements(body, hiddenElements);

    hiddenElements.forEach((node) => {
      const attr = node.getAttribute('aria-hidden');
      const alreadyHidden = attr !== null && attr !== 'false';
      const counterValue = (ariaHiddenCounterMap.get(node) || 0) + 1;

      ariaHiddenCounterMap.set(node, counterValue);

      if (counterValue === 1 && alreadyHidden) {
        uncontrolledElementsSet.add(node);
      }

      if (!alreadyHidden) {
        node.setAttribute('aria-hidden', 'true');
      }
    });
  }

  markedElements.forEach((node) => {
    const markerValue = (markerCounterMap.get(node) || 0) + 1;

    markerCounterMap.set(node, markerValue);

    if (markerValue === 1) {
      node.setAttribute(markerName, '');
    }
  });

  lockCount += 1;

  return () => {
    hiddenElements.forEach((element) => {
      const counterValue = (ariaHiddenCounterMap.get(element) || 0) - 1;
      ariaHiddenCounterMap.set(element, counterValue);

      if (!counterValue) {
        if (!uncontrolledElementsSet.has(element)) {
          element.removeAttribute('aria-hidden');
        }

        uncontrolledElementsSet.delete(element);
      }
    });

    markedElements.forEach((element) => {
      const markerValue = (markerCounterMap.get(element) || 0) - 1;

      markerCounterMap.set(element, markerValue);

      if (!markerValue) {
        element.removeAttribute(markerName);
      }
    });

    lockCount -= 1;

    if (!lockCount) {
      ariaHiddenCounterMap = new WeakMap();
      uncontrolledElementsSet = new WeakSet();
      markerCounterMap = new WeakMap();
    }
  };
}
