import type { PopupInteractionContext } from '../types';

type RequestStore = Pick<PopupInteractionContext, 'closeRequest'>;

export interface CloseRequest {
  event: Event;
  reason: string;
  nested?: boolean | undefined;
  /** Focus moved after the request was made. */
  moved?: boolean | undefined;
}

// Only an active focus manager needs the event. A reopen can start a new session before the
// preceding close job runs, so each job keeps its own slot until it takes the request.
export interface CloseRequestSession {
  pending?: CloseRequest | undefined;
}

export function startCloseRequestSession(store: RequestStore): CloseRequestSession {
  const session = {};
  store.closeRequest = session;
  return session;
}

/** Input while open expires a request it didn't make (a refused one, say). */
export function invalidateCloseRequest(store: RequestStore, event: Event) {
  const session = store.closeRequest;
  if (session?.pending && session.pending.event !== event) {
    session.pending = undefined;
  }
}

export function noteFocusMove(store: RequestStore) {
  const request = store.closeRequest?.pending;
  if (request) {
    request.moved = true;
  }
}

export function takeCloseRequest(store: RequestStore, session: CloseRequestSession) {
  if (store.closeRequest === session) {
    store.closeRequest = undefined;
  }
  const request = session.pending;
  session.pending = undefined;
  return request;
}
