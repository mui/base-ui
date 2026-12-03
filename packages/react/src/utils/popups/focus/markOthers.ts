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

interface MarkOthersState {
  ariaHiddenCounterMap: WeakMap<Element, number>;
  uncontrolledElementsSet: WeakSet<Element>;
  markerCounterMap: WeakMap<Element, number>;
  uncontrolledMarkerSet: WeakSet<Element>;
  lockCount: number;
}

// Stored on the document so separate copies of Base UI on one page share the same counters.
const STATE_KEY: unique symbol = Symbol.for('@base-ui/markOthers/v1');

type DocumentWithState = Document & { [STATE_KEY]?: MarkOthersState | undefined };

function getState(doc: DocumentWithState): MarkOthersState {
  let state = doc[STATE_KEY];
  if (!state) {
    state = {
      ariaHiddenCounterMap: new WeakMap(),
      uncontrolledElementsSet: new WeakSet(),
      markerCounterMap: new WeakMap(),
      uncontrolledMarkerSet: new WeakSet(),
      lockCount: 0,
    };
    doc[STATE_KEY] = state;
  }
  return state;
}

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

function applyAttributeToOthers(
  uncorrectedAvoidElements: Element[],
  body: HTMLElement,
  ariaHidden: boolean,
  { mark = true }: MarkOthersOptions,
): Undo {
  const state = getState(ownerDocument(body));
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
      const counterValue = (state.ariaHiddenCounterMap.get(node) || 0) + 1;

      state.ariaHiddenCounterMap.set(node, counterValue);
      hiddenElements.push(node);

      if (counterValue === 1 && alreadyHidden) {
        state.uncontrolledElementsSet.add(node);
      }

      if (!alreadyHidden) {
        node.setAttribute('aria-hidden', 'true');
      }
    });
  }

  if (mark) {
    markerTargets.forEach((node) => {
      const markerValue = (state.markerCounterMap.get(node) || 0) + 1;

      state.markerCounterMap.set(node, markerValue);
      markedElements.push(node);

      if (markerValue === 1) {
        // A marker present before any shared count was set by something outside this shared
        // state (for example, an older copy of Base UI), so leave it in place on release.
        if (node.hasAttribute(markerName)) {
          state.uncontrolledMarkerSet.add(node);
        } else {
          node.setAttribute(markerName, '');
        }
      }
    });
  }

  state.lockCount += 1;

  return () => {
    hiddenElements.forEach((element) => {
      const counterValue = (state.ariaHiddenCounterMap.get(element) || 0) - 1;
      state.ariaHiddenCounterMap.set(element, counterValue);

      if (!counterValue) {
        if (!state.uncontrolledElementsSet.has(element)) {
          element.removeAttribute('aria-hidden');
        }

        state.uncontrolledElementsSet.delete(element);
      }
    });

    if (mark) {
      markedElements.forEach((element) => {
        const markerValue = (state.markerCounterMap.get(element) || 0) - 1;

        state.markerCounterMap.set(element, markerValue);

        if (!markerValue) {
          if (!state.uncontrolledMarkerSet.has(element)) {
            element.removeAttribute(markerName);
          }

          state.uncontrolledMarkerSet.delete(element);
        }
      });
    }

    state.lockCount -= 1;

    if (!state.lockCount) {
      state.ariaHiddenCounterMap = new WeakMap();
      state.uncontrolledElementsSet = new WeakSet();
      state.markerCounterMap = new WeakMap();
      state.uncontrolledMarkerSet = new WeakSet();
    }
  };
}

export function markOthers(avoidElements: Element[], options: MarkOthersOptions = {}): Undo {
  const { ariaHidden = false, mark = true } = options;
  const body = ownerDocument(avoidElements[0]).body;
  return applyAttributeToOthers(avoidElements, body, ariaHidden, { mark });
}
