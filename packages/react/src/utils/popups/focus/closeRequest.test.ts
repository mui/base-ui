import { describe, expect, it } from 'vitest';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { DialogStore } from '../../../dialog/store/DialogStore';
import {
  invalidateCloseRequest,
  noteFocusMove,
  startCloseRequestSession,
  takeCloseRequest,
} from './closeRequest';

function createStore() {
  return new DialogStore({ open: true, openProp: true }, undefined);
}

function dispatchClose(store: DialogStore<unknown>, event: Event = new Event('base-ui')) {
  store.setOpen(false, createChangeEventDetails(REASONS.none, event));
  return event;
}

function dispatchOpen(store: DialogStore<unknown>) {
  store.setOpen(true, createChangeEventDetails(REASONS.triggerPress));
}

describe('DialogStore close requests', () => {
  it('records a close with its event and reason', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    const event = dispatchClose(store);

    const request = takeCloseRequest(store.context, session);
    expect(request?.event).toBe(event);
    expect(request?.reason).toBe(REASONS.none);
    expect(request?.moved).toBe(undefined);
  });

  it('drops a canceled close without losing an earlier accepted request', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    const first = dispatchClose(store);
    store.context.onOpenChange = (_, details) => details.cancel();
    dispatchClose(store);
    expect(takeCloseRequest(store.context, session)?.event).toBe(first);
  });

  it('records nothing for an open', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    dispatchOpen(store);

    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is taken once', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    dispatchClose(store);

    expect(takeCloseRequest(store.context, session)).not.toBe(undefined);
    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is replaced by a later close', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    dispatchClose(store);
    const later = dispatchClose(store);

    expect(takeCloseRequest(store.context, session)?.event).toBe(later);
  });

  it('survives a reopen dispatched and started before the close’s job runs', () => {
    const store = createStore();
    const closing = startCloseRequestSession(store.context);
    const event = dispatchClose(store);
    // `handle.open()` from a layout effect in the close commit: the popup store reopens before the
    // focus manager sees the close, and the reopened session starts before the close's job runs.
    dispatchOpen(store);
    const reopened = startCloseRequestSession(store.context);

    expect(takeCloseRequest(store.context, closing)?.event).toBe(event);
    expect(reopened.pending).toBeUndefined();
    const second = dispatchClose(store);
    expect(takeCloseRequest(store.context, reopened)?.event).toBe(second);
  });

  it('is not taken by a session that started after it', () => {
    const store = createStore();
    // A redundant close dispatched while the popup is closed.
    dispatchClose(store);
    const session = startCloseRequestSession(store.context);

    expect(session.pending).toBeUndefined();

    const event = dispatchClose(store);
    expect(takeCloseRequest(store.context, session)?.event).toBe(event);
  });

  it('is kept for a deferred close when there is no input in between', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    const event = dispatchClose(store, new MouseEvent('mouseleave'));
    noteFocusMove(store.context);

    const request = takeCloseRequest(store.context, session);
    expect(request?.event).toBe(event);
    expect(request?.moved).toBe(true);
  });

  it('expires on input it did not make', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    // A refused close, then the user presses inside.
    dispatchClose(store, new KeyboardEvent('keydown', { key: 'Tab' }));
    invalidateCloseRequest(store.context, new PointerEvent('pointerdown'));

    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is kept by its own event', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    const event = dispatchClose(store, new PointerEvent('pointerdown'));
    invalidateCloseRequest(store.context, event);

    expect(takeCloseRequest(store.context, session)?.event).toBe(event);
  });

  it('notes a focus move only while it is pending', () => {
    const store = createStore();
    const session = startCloseRequestSession(store.context);
    noteFocusMove(store.context);
    dispatchClose(store);

    expect(takeCloseRequest(store.context, session)?.moved).toBe(undefined);
  });
});
