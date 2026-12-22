import { isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';

/** How many open popups hide each element. */
const hideCounts = new WeakMap<Element, number>();

/** Maps an element inside shadow roots to the host in the document. */
function getDocumentElement(element: Element) {
  let current = element;
  let root = current.getRootNode();
  while (isShadowRoot(root)) {
    current = root.host;
    root = current.getRootNode();
  }
  return current;
}

/**
 * Hides everything in the document except `insideElements`, their ancestors, and live regions from
 * assistive technology. Returns a function that undoes it.
 */
export function hideOthers(insideElements: Element[]) {
  const { body } = ownerDocument(insideElements[0]);
  const hidden: Element[] = [];
  const kept = new Set(insideElements.map(getDocumentElement));
  // `aria-live="off"` content is not a live region, so it is hidden like the rest of the page.
  body
    .querySelectorAll('[aria-live]:not([aria-live="off" i])')
    .forEach((element) => kept.add(element));

  const ancestors = new Set<Element>();
  kept.forEach((element) => {
    let parent = element.parentElement;
    while (parent && !ancestors.has(parent)) {
      ancestors.add(parent);
      parent = parent.parentElement;
    }
  });

  function hideChildren(parent: Element) {
    Array.from(parent.children).forEach((node) => {
      if (kept.has(node) || node.localName === 'script') {
        return;
      }

      if (ancestors.has(node)) {
        hideChildren(node);
        return;
      }

      const count = hideCounts.get(node) || 0;
      // Without a count, `aria-hidden` belongs to the page and stays when the popup closes.
      if (count || (node.getAttribute('aria-hidden') || 'false') === 'false') {
        node.setAttribute('aria-hidden', 'true');
        hideCounts.set(node, count + 1);
        hidden.push(node);
      }
    });
  }

  hideChildren(body);

  return () => {
    hidden.forEach((node) => {
      const count = hideCounts.get(node)! - 1;
      hideCounts.set(node, count);
      if (!count) {
        node.removeAttribute('aria-hidden');
      }
    });
  };
}
