// Modified to add conditional `aria-hidden` support:
// https://github.com/theKashey/aria-hidden/blob/9220c8f4a4fd35f63bee5510a9f41a37264382d4/src/index.ts
import { getNodeName, isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from '@base-ui/utils/owner';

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

function unwrapHost(node: Node | null): Element | null {
  if (!node) {
    return null;
  }

  return isShadowRoot(node) ? node.host : unwrapHost(node.parentNode);
}

const correctElements = (parent: HTMLElement, targets: Element[]): Element[] =>
  targets
    .map((target) => {
      if (parent.contains(target)) {
        return target;
      }

      const correctedTarget = unwrapHost(target);

      if (parent.contains(correctedTarget)) {
        return correctedTarget;
      }

      return null;
    })
    .filter((x): x is Element => x != null);

const buildKeepSet = (targets: Element[]): Set<Node> => {
  const keep = new Set<Node>();

  targets.forEach((target) => {
    let node: Node | null = target;
    while (node && !keep.has(node)) {
      keep.add(node);
      node = node.parentNode;
    }
  });

  return keep;
};

const collectOutsideElements = (
  root: HTMLElement,
  keepElements: Set<Node>,
  stopElements: Set<Node>,
): Element[] => {
  const outside: Element[] = [];

  const walk = (parent: Element | null) => {
    if (!parent || stopElements.has(parent)) {
      return;
    }

    Array.from(parent.children).forEach((node: Element) => {
      if (getNodeName(node) === 'script') {
        return;
      }

      if (keepElements.has(node)) {
        walk(node);
      } else {
        outside.push(node);
      }
    });
  };

  walk(root);

  return outside;
};

export function markOthers(
  uncorrectedAvoidElements: Element[],
  options: MarkOthersOptions = {},
): Undo {
  const { ariaHidden = false, mark = true } = options;
  const body = ownerDocument(uncorrectedAvoidElements[0]).body;
  const avoidElements = correctElements(body, uncorrectedAvoidElements);
  const markerTargets = mark
    ? collectOutsideElements(body, buildKeepSet(avoidElements), new Set<Node>(avoidElements))
    : [];
  const hiddenElements: Element[] = [];
  const markedElements: Element[] = [];

  if (ariaHidden) {
    // `aria-live="off"` content is not a live region, so it is hidden like the rest of the page.
    const ariaLiveElements = correctElements(
      body,
      Array.from(body.querySelectorAll('[aria-live]:not([aria-live="off" i])')),
    );
    const controlElements = avoidElements.concat(ariaLiveElements);
    const controlTargets = collectOutsideElements(
      body,
      buildKeepSet(controlElements),
      new Set<Node>(controlElements),
    );

    controlTargets.forEach((node) => {
      const attr = node.getAttribute('aria-hidden');
      const alreadyHidden = attr !== null && attr !== 'false';
      const counterValue = (ariaHiddenCounterMap.get(node) || 0) + 1;

      ariaHiddenCounterMap.set(node, counterValue);
      hiddenElements.push(node);

      if (counterValue === 1 && alreadyHidden) {
        uncontrolledElementsSet.add(node);
      }

      if (!alreadyHidden) {
        node.setAttribute('aria-hidden', 'true');
      }
    });
  }

  markerTargets.forEach((node) => {
    const markerValue = (markerCounterMap.get(node) || 0) + 1;

    markerCounterMap.set(node, markerValue);
    markedElements.push(node);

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

interface ModalMark {
  layer: number;
  apply: () => Undo;
  undo?: Undo | undefined;
}

const modalMarks = new WeakMap<Document, ModalMark[]>();

export function markOutsideModal(
  floating: HTMLElement,
  layer: number,
  ariaInside: Element[],
  markerInside: Element[],
): Undo {
  const doc = ownerDocument(floating);
  let marks = modalMarks.get(doc);
  if (!marks) {
    marks = [];
    modalMarks.set(doc, marks);
  }

  const stack = marks;
  const mark: ModalMark = {
    layer,
    apply() {
      const undoAria = markOthers(ariaInside, { ariaHidden: true, mark: false });
      const undoMarker = markOthers(markerInside);
      return () => {
        undoMarker();
        undoAria();
      };
    },
  };
  const nextIndex = stack.findIndex((entry) => entry.layer > layer);
  if (nextIndex === -1) {
    // A later modal can reuse DOM that an earlier modal marked while it was
    // closed. Only the top modal controls the outside marks until it closes.
    const previous = stack.at(-1);
    if (previous) {
      previous.undo?.();
      previous.undo = undefined;
    }
    stack.push(mark);
    mark.undo = mark.apply();
  } else {
    stack.splice(nextIndex, 0, mark);
  }

  return () => {
    const index = stack.indexOf(mark);
    if (index === -1) {
      return;
    }
    const wasTop = index === stack.length - 1;
    stack.splice(index, 1);
    if (wasTop) {
      mark.undo?.();
      const next = stack.at(-1);
      if (next) {
        next.undo = next.apply();
      }
    }
    if (stack.length === 0) {
      modalMarks.delete(doc);
    }
  };
}
