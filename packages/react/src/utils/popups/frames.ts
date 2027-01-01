import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { getTarget } from '@base-ui/utils/shadowDom';
import { getNodeName, isElement } from '@floating-ui/utils/dom';

/**
 * Subscribes to the document of every same-origin iframe in `doc`, including nested iframes and
 * those that load later. Events inside an iframe never reach the document that embeds it.
 */
export function subscribeToFrames(doc: Document, subscribe: (frameDoc: Document) => () => void) {
  const cleanups = new Map<HTMLIFrameElement, () => void>();

  function connect(frame: HTMLIFrameElement) {
    cleanups.get(frame)?.();
    cleanups.delete(frame);

    // `null` for a cross-origin iframe.
    const frameDoc = frame.contentDocument;
    if (frameDoc) {
      cleanups.set(
        frame,
        mergeCleanups(subscribe(frameDoc), subscribeToFrames(frameDoc, subscribe)),
      );
    }
  }

  doc.querySelectorAll('iframe').forEach(connect);

  // `load` doesn't bubble. It also fires when an iframe navigates, which replaces its document.
  const unsubscribe = addEventListener(
    doc,
    'load',
    (event) => {
      const target = getTarget(event);
      if (isElement(target) && getNodeName(target) === 'iframe') {
        connect(target as HTMLIFrameElement);
      }
    },
    true,
  );

  return () => {
    unsubscribe();
    cleanups.forEach((cleanup) => cleanup());
    cleanups.clear();
  };
}

/** Finds the iframe in `doc` that an event inside it, or inside an iframe nested in it, came from. */
export function getEventFrame(event: Event, doc: Document): HTMLIFrameElement | null {
  let node = getTarget(event) as Node | null | undefined;

  while (node?.ownerDocument && node.ownerDocument !== doc) {
    node = node.ownerDocument.defaultView?.frameElement;
    if (node?.ownerDocument === doc) {
      return node as HTMLIFrameElement;
    }
  }

  return null;
}
