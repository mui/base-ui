import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import type { PopupInteractionContext } from '../types';

type RequestStore = Pick<PopupInteractionContext, 'closeRequest'>;

/*
 * Close requests: the latest close dispatched to a floating root that `FloatingFocusManager`
 * hasn't used yet, and the rules that expire it.
 *
 * - `dispatchOpenChange` records every open change. A close replaces the pending request; an open
 *   leaves it, since a reopen can be dispatched before the focus manager sees the close.
 * - While its popup is open, the focus manager reports input and focus moves. Once the close has
 *   committed, its return job takes the request.
 * - A focus session marks the pending request when it starts and takes only a newer one. No
 *   session boundary has to clear the request: one made before a session never leaks into it, and
 *   a reopen's session can't erase the request its predecessor's job is about to take.
 *
 * Plain functions rather than methods, so roots without a focus manager carry only the writer.
 */

export interface CloseRequest {
  details: FloatingUIOpenChangeDetails & { nested?: boolean | undefined };
  /** Focus moved (`focusin`) while the request was pending. */
  moved?: boolean | undefined;
}

/**
 * The request pending when the mark was taken. Each close records a new object, and a request
 * never becomes pending again once replaced, expired or taken, so any other pending one is newer.
 */
export type CloseRequestMark = CloseRequest | undefined;

/** The single writer. */
export function recordCloseRequest(store: RequestStore, details: FloatingUIOpenChangeDetails) {
  if (!details.open) {
    store.closeRequest = { details };
  }
}

export function markCloseRequest(store: RequestStore): CloseRequestMark {
  return store.closeRequest;
}

/** Input while open expires a request it didn't make (a refused one, say). */
export function invalidateCloseRequest(store: RequestStore, event: Event) {
  if (store.closeRequest?.details.nativeEvent !== event) {
    store.closeRequest = undefined;
  }
}

/** Focus moved (`focusin`) while open. */
export function noteFocusMove(store: RequestStore) {
  if (store.closeRequest) {
    store.closeRequest.moved = true;
  }
}

/** Whether a request newer than `mark` is pending. */
export function hasCloseRequestSince(store: RequestStore, mark: CloseRequestMark) {
  return !!store.closeRequest && store.closeRequest !== mark;
}

/** Takes the pending request if it is newer than `mark`. */
export function takeCloseRequest(
  store: RequestStore,
  mark: CloseRequestMark,
): CloseRequest | undefined {
  const request = store.closeRequest;
  if (request && request !== mark) {
    store.closeRequest = undefined;
    return request;
  }
  return undefined;
}
