import { ownerDocument } from '@base-ui/utils/owner';

const pendingReadyByTransition = new WeakMap<ViewTransition, Promise<void> | null>();

function getDocumentPendingReady(doc: Document): Promise<void> | null {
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
 * Browsers without `document.activeViewTransition` return `null` and keep flushing synchronously,
 * so a popup update can still skip a preparing view transition there.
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
