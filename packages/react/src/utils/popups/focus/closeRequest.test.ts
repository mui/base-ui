import { describe, expect, it } from 'vitest';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { PopupTriggerMap } from '../popupTriggerMap';
import {
  hasCloseRequestSince,
  invalidateCloseRequest,
  markCloseRequest,
  noteFocusMove,
  takeCloseRequest,
} from './closeRequest';
import { FloatingRootStore } from '../floating-root/FloatingRootStore';

function createStore() {
  return new FloatingRootStore({
    open: true,
    anchorElement: null,
    positionerElement: null,
    triggerElements: new PopupTriggerMap(),
    defaultPopupId: undefined,
    onOpenChange: undefined,
  });
}

function dispatchClose(store: FloatingRootStore, event: Event = new Event('base-ui')) {
  store.setOpen(false, createChangeEventDetails(REASONS.none, event));
  return event;
}

function dispatchOpen(store: FloatingRootStore) {
  store.setOpen(true, createChangeEventDetails(REASONS.triggerPress));
}

// Close request lifetime as event sequences. A mark is a focus session starting (or initial
// focus being scheduled); a take is the session's return job, once its close has committed.
describe('FloatingRootStore close requests', () => {
  it('records a close with its event and reason', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    const event = dispatchClose(store);

    const request = takeCloseRequest(store.context, session);
    expect(request?.details.nativeEvent).toBe(event);
    expect(request?.details.reason).toBe(REASONS.none);
    expect(request?.moved).toBe(undefined);
  });

  it('records nothing for an open', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    dispatchOpen(store);

    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is taken once', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    dispatchClose(store);

    expect(takeCloseRequest(store.context, session)).not.toBe(undefined);
    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is replaced by a later close', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    dispatchClose(store);
    const later = dispatchClose(store);

    expect(takeCloseRequest(store.context, session)?.details.nativeEvent).toBe(later);
  });

  it('survives a reopen dispatched and started before the close’s job runs', () => {
    const store = createStore();
    const closing = markCloseRequest(store.context);
    const event = dispatchClose(store);
    // `handle.open()` from a layout effect in the close commit: the popup store reopens before the
    // focus manager sees the close, and the reopened session starts before the close's job runs.
    dispatchOpen(store);
    const reopened = markCloseRequest(store.context);

    expect(takeCloseRequest(store.context, closing)?.details.nativeEvent).toBe(event);
    expect(takeCloseRequest(store.context, reopened)).toBe(undefined);
  });

  it('is not taken by a session that started after it', () => {
    const store = createStore();
    // A redundant close dispatched while the popup is closed.
    dispatchClose(store);
    const session = markCloseRequest(store.context);

    expect(hasCloseRequestSince(store.context, session)).toBe(false);
    expect(takeCloseRequest(store.context, session)).toBe(undefined);

    const event = dispatchClose(store);
    expect(takeCloseRequest(store.context, session)?.details.nativeEvent).toBe(event);
  });

  it('is kept for a deferred close when there is no input in between', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    const event = dispatchClose(store, new MouseEvent('mouseleave'));
    noteFocusMove(store.context);

    const request = takeCloseRequest(store.context, session);
    expect(request?.details.nativeEvent).toBe(event);
    expect(request?.moved).toBe(true);
  });

  it('expires on input it did not make', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    // A refused close, then the user presses inside.
    dispatchClose(store, new KeyboardEvent('keydown', { key: 'Tab' }));
    invalidateCloseRequest(store.context, new PointerEvent('pointerdown'));

    expect(hasCloseRequestSince(store.context, session)).toBe(false);
    expect(takeCloseRequest(store.context, session)).toBe(undefined);
  });

  it('is kept by its own event', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    const event = dispatchClose(store, new PointerEvent('pointerdown'));
    invalidateCloseRequest(store.context, event);

    expect(takeCloseRequest(store.context, session)?.details.nativeEvent).toBe(event);
  });

  it('notes a focus move only while it is pending', () => {
    const store = createStore();
    const session = markCloseRequest(store.context);
    noteFocusMove(store.context);
    dispatchClose(store);

    expect(takeCloseRequest(store.context, session)?.moved).toBe(undefined);
  });
});
