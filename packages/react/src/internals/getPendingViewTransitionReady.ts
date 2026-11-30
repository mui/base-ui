import { ownerDocument } from '@base-ui/utils/owner';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';

const pendingReadyByTransition = new WeakMap<ViewTransition, Promise<void> | null>();
const fallbackPendingReadyByDocument = new WeakMap<Document, Promise<void>>();
let supportsActiveViewTransitionSelector: boolean | undefined;

function matchesActiveViewTransition(doc: Document) {
  if (supportsActiveViewTransitionSelector === false) {
    return false;
  }
  try {
    const matches = doc.documentElement.matches(':active-view-transition');
    supportsActiveViewTransitionSelector = true;
    return matches;
  } catch {
    supportsActiveViewTransitionSelector = false;
    return false;
  }
}

function hasViewTransitionAnimations(doc: Document) {
  return doc.documentElement
    .getAnimations({ subtree: true })
    .some((animation) =>
      (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'),
    );
}

/**
 * Without `document.activeViewTransition` there is no `ready` promise. The transition is ready
 * once its pseudo-element animations exist, or it has already ended, so check every frame.
 */
function getFallbackPendingReady(doc: Document): Promise<void> | null {
  let pendingReady = fallbackPendingReadyByDocument.get(doc);
  if (pendingReady) {
    return pendingReady;
  }
  if (
    typeof doc.startViewTransition !== 'function' ||
    !matchesActiveViewTransition(doc) ||
    hasViewTransitionAnimations(doc)
  ) {
    return null;
  }

  pendingReady = new Promise<void>((resolve) => {
    function check() {
      if (!matchesActiveViewTransition(doc) || hasViewTransitionAnimations(doc)) {
        fallbackPendingReadyByDocument.delete(doc);
        resolve();
      } else {
        AnimationFrame.request(check);
      }
    }
    AnimationFrame.request(check);
  });
  fallbackPendingReadyByDocument.set(doc, pendingReady);
  return pendingReady;
}

function getDocumentPendingReady(doc: Document): Promise<void> | null {
  if (!('activeViewTransition' in doc)) {
    return getFallbackPendingReady(doc);
  }

  const transition = doc.activeViewTransition;
  if (!transition) {
    return null;
  }

  let pendingReady = pendingReadyByTransition.get(transition);
  if (pendingReady === undefined) {
    const settle = () => {
      pendingReadyByTransition.set(transition, null);
    };
    pendingReady = transition.ready.then(settle, settle);
    pendingReadyByTransition.set(transition, pendingReady);
  }
  return pendingReady;
}

/**
 * Returns a promise that settles once an active view transition is ready, or `null` when there is
 * none to wait for.
 *
 * React skips a view transition when a `flushSync` runs while the transition is still preparing,
 * so callers that flush synchronously wait for this promise first. Once the transition is ready,
 * `flushSync` no longer interrupts it.
 *
 * The element's document and the main document are both checked: `flushSync` commits every React
 * root, and the root that started the transition can live in another document than the element,
 * such as when the element is portaled into an iframe.
 *
 * Browsers without `document.activeViewTransition` fall back to the `:active-view-transition`
 * selector and check each frame whether the transition is ready.
 */
export function getPendingViewTransitionReady(element: Element | null): Promise<unknown> | null {
  const doc = ownerDocument(element);
  const ownReady = getDocumentPendingReady(doc);
  const mainReady =
    typeof document !== 'undefined' && doc !== document ? getDocumentPendingReady(document) : null;

  if (ownReady && mainReady) {
    return Promise.all([ownReady, mainReady]);
  }
  return ownReady ?? mainReady;
}
