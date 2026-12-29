// Modified to add conditional `aria-hidden` support:
// https://github.com/theKashey/aria-hidden/blob/9220c8f4a4fd35f63bee5510a9f41a37264382d4/src/index.ts
import { getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';

type Undo = () => void;

const ariaHiddenCounts = new WeakMap<Element, number>();
const markerCounts = new WeakMap<Element, number>();

// Elements that the page hides itself.
const uncontrolledElements = new WeakSet<Element>();

/**
 * Protect the popup subtree from inert markers. Passing an array also hides outside
 * content from screen readers, except for the extra elements and live regions.
 * Pass false for mark to apply only the screen reader scope.
 */
export function markOthers(
  avoidElements: Element[],
  ariaHiddenExcept?: (Element | null | undefined)[] | false,
  mark?: boolean,
): Undo {
  const body = ownerDocument(avoidElements[0]).body;
  // Read the native DOM members from the right window. Named inputs can shadow them on a form.
  const win = ownerWindow(body);
  const keepElements = new Set<Element>();
  const stopElements = new Set<Element>();

  function keep(target: Element | null | undefined) {
    if (!target) {
      return;
    }

    // The walk only visits light DOM descendants of body. Detached targets have no effect.
    const root = win.Node.prototype.getRootNode.call(target);
    const element = isShadowRoot(root) ? root.host : target;

    stopElements.add(element);
    for (
      let node: Element | null = element;
      node && !keepElements.has(node);
      node = Reflect.get(win.Node.prototype, 'parentElement', node)
    ) {
      keepElements.add(node);
    }
  }

  function hold(counts: WeakMap<Element, number>, attribute: string, value: string): Undo {
    const outside: Element[] = [];

    function walk(parent: Element) {
      if (stopElements.has(parent)) {
        return;
      }

      for (const node of Reflect.get(win.Element.prototype, 'children', parent)) {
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

    outside.forEach((element) => {
      const count = counts.get(element) ?? 0;
      const currentValue = element.getAttribute(attribute);

      counts.set(element, count + 1);

      if (currentValue === null || currentValue === 'false') {
        element.setAttribute(attribute, value);
      } else if (!count && value) {
        uncontrolledElements.add(element);
      }
    });

    return () => {
      outside.forEach((element) => {
        const count = counts.get(element)! - 1;
        counts.set(element, count);

        // Only `aria-hidden` has a value.
        if (!count && !(value && uncontrolledElements.delete(element))) {
          element.removeAttribute(attribute);
        }
      });
    };
  }

  avoidElements.forEach(keep);

  const releaseMarkers = mark !== false && hold(markerCounts, 'data-base-ui-inert', '');

  if (ariaHiddenExcept) {
    ariaHiddenExcept.forEach(keep);
    // Live regions are exempt from aria-hidden, but still get inert markers.
    body.querySelectorAll('[aria-live]:not([aria-live="off" i])').forEach(keep);
  }

  return mergeCleanups(
    releaseMarkers,
    ariaHiddenExcept && hold(ariaHiddenCounts, 'aria-hidden', 'true'),
  );
}
