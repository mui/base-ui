import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { cleanup, createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { platform as mockedPlatform } from './platform';
import { useScrollLock } from './useScrollLock';

vi.mock('./platform', async (importOriginal) => {
  const { platform } = await importOriginal<typeof import('./platform')>();
  return {
    platform: {
      ...platform,
      engine: { ...platform.engine, webkit: true },
      os: { ...platform.os, ios: true, apple: true },
    },
  };
});

interface TouchPointInit {
  identifier?: number;
  clientX: number;
  clientY: number;
  touchType?: 'direct' | 'stylus';
  target?: EventTarget;
}

function createTouchEvent(
  target: Node,
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  points: TouchPointInit[],
  { cancelable = type !== 'touchcancel' }: { cancelable?: boolean } = {},
) {
  const touches = points.map((point, index) => ({
    identifier: point.identifier ?? index + 1,
    target: point.target ?? target,
    clientX: point.clientX,
    clientY: point.clientY,
    ...(point.touchType ? { touchType: point.touchType } : {}),
  }));
  const event = new Event(type, { bubbles: true, cancelable, composed: true });
  return Object.assign(event, {
    touches: type === 'touchend' || type === 'touchcancel' ? [] : touches,
    targetTouches: type === 'touchend' || type === 'touchcancel' ? [] : touches,
    changedTouches: touches,
  });
}

function dispatchTouch(
  target: Node,
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  points: TouchPointInit[],
  options?: { cancelable?: boolean },
) {
  const event = createTouchEvent(target, type, points, options);
  fireEvent(target, event);
  return event;
}

function mockScrollMetrics(
  element: HTMLElement,
  metrics: {
    clientHeight?: number;
    scrollHeight?: number;
    scrollTop?: number;
    clientWidth?: number;
    scrollWidth?: number;
    scrollLeft?: number;
  },
) {
  if (metrics.clientHeight !== undefined) {
    Object.defineProperty(element, 'clientHeight', {
      value: metrics.clientHeight,
      configurable: true,
    });
  }
  if (metrics.scrollHeight !== undefined) {
    Object.defineProperty(element, 'scrollHeight', {
      value: metrics.scrollHeight,
      configurable: true,
    });
  }
  if (metrics.scrollTop !== undefined) {
    element.scrollTop = metrics.scrollTop;
  }
  if (metrics.clientWidth !== undefined) {
    Object.defineProperty(element, 'clientWidth', {
      value: metrics.clientWidth,
      configurable: true,
    });
  }
  if (metrics.scrollWidth !== undefined) {
    Object.defineProperty(element, 'scrollWidth', {
      value: metrics.scrollWidth,
      configurable: true,
    });
  }
  if (metrics.scrollLeft !== undefined) {
    element.scrollLeft = metrics.scrollLeft;
  }
}

function ScrollLock(props: {
  enabled?: boolean;
  referenceElement?: Element | null;
  children?: React.ReactNode;
}) {
  useScrollLock(props.enabled ?? true, props.referenceElement);
  return props.children ?? null;
}

describe('useScrollLock on iOS', () => {
  const { render, clock } = createRenderer();
  clock.withFakeTimers();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    // Unmount while fake timers are still active so the deferred unlock runs cleanly.
    cleanup();
    clock.tick(1);
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
    window.getSelection()?.removeAllRanges();
  });

  it('prevents touchmove on non-scrollable content and short overflow lists while locked', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="plain">Plain content</div>
        <div data-testid="short-list" style={{ overflowY: 'auto' }}>
          <div data-testid="short-item">Item 1</div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const plain = screen.getByTestId('plain');
    dispatchTouch(plain, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const plainMove = dispatchTouch(plain, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(plain, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(plainMove.defaultPrevented).toBe(true);

    const shortList = screen.getByTestId('short-list');
    const shortItem = screen.getByTestId('short-item');
    mockScrollMetrics(shortList, { clientHeight: 120, scrollHeight: 120, scrollTop: 0 });

    dispatchTouch(shortItem, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const shortMove = dispatchTouch(shortItem, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(shortItem, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(shortMove.defaultPrevented).toBe(true);
  });

  it('allows touchmove inside a vertically scrollable container that can scroll in the drag direction', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="list" style={{ overflowY: 'auto' }}>
          <div data-testid="item">Item</div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const list = screen.getByTestId('list');
    const item = screen.getByTestId('item');
    mockScrollMetrics(list, { clientHeight: 200, scrollHeight: 600, scrollTop: 0 });

    // At top edge dragging up (scrolling down) is allowed.
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const scrollDown = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(scrollDown.defaultPrevented).toBe(false);

    // At top edge dragging down (overscrolling past top) is prevented.
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const overscrollTop = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 120 }]);
    expect(overscrollTop.defaultPrevented).toBe(true);

    // In the middle both directions are allowed.
    list.scrollTop = 150;
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const middleUp = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    const middleDown = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 90 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 90 }]);
    expect(middleUp.defaultPrevented).toBe(false);
    expect(middleDown.defaultPrevented).toBe(false);

    // At bottom edge (including fractional Retina scrollTop) dragging up is prevented, down is allowed.
    list.scrollTop = 399.4;
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const overscrollBottom = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(overscrollBottom.defaultPrevented).toBe(true);

    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const scrollBackUp = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 120 }]);
    expect(scrollBackUp.defaultPrevented).toBe(false);
  });

  it('allows scroll chaining to an outer scrollable ancestor when an inner container is at its boundary', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="outer" style={{ overflowY: 'auto' }}>
          <div data-testid="inner" style={{ overflowY: 'auto' }}>
            <div data-testid="item">Item</div>
          </div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const outer = screen.getByTestId('outer');
    const inner = screen.getByTestId('inner');
    const item = screen.getByTestId('item');
    mockScrollMetrics(outer, { clientHeight: 300, scrollHeight: 800, scrollTop: 50 });
    mockScrollMetrics(inner, { clientHeight: 100, scrollHeight: 400, scrollTop: 0 });

    // Inner is at top, but outer can still scroll up.
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const chainedMove = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 120 }]);
    expect(chainedMove.defaultPrevented).toBe(false);

    // Once outer is also at top, dragging down is prevented.
    outer.scrollTop = 0;
    dispatchTouch(item, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const blockedMove = dispatchTouch(item, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    dispatchTouch(item, 'touchend', [{ clientX: 50, clientY: 120 }]);
    expect(blockedMove.defaultPrevented).toBe(true);
  });

  it('handles horizontal scrollers (LTR and RTL) and defers cross-axis blocking within slop', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="ltr" style={{ overflowX: 'auto' }}>
          <div data-testid="ltr-item">LTR</div>
        </div>
        <div data-testid="rtl" style={{ overflowX: 'auto', direction: 'rtl' }}>
          <div data-testid="rtl-item">RTL</div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const ltr = screen.getByTestId('ltr');
    const ltrItem = screen.getByTestId('ltr-item');
    mockScrollMetrics(ltr, {
      clientWidth: 200,
      scrollWidth: 600,
      scrollLeft: 0,
      clientHeight: 100,
      scrollHeight: 100,
    });

    // LTR: dragging left scrolls toward the end.
    dispatchTouch(ltrItem, 'touchstart', [{ clientX: 100, clientY: 50 }]);
    const ltrLeft = dispatchTouch(ltrItem, 'touchmove', [{ clientX: 80, clientY: 50 }]);
    dispatchTouch(ltrItem, 'touchend', [{ clientX: 80, clientY: 50 }]);
    expect(ltrLeft.defaultPrevented).toBe(false);

    // LTR at scrollLeft 0: dragging right past start edge is prevented.
    dispatchTouch(ltrItem, 'touchstart', [{ clientX: 100, clientY: 50 }]);
    const ltrRightAtStart = dispatchTouch(ltrItem, 'touchmove', [{ clientX: 120, clientY: 50 }]);
    dispatchTouch(ltrItem, 'touchend', [{ clientX: 120, clientY: 50 }]);
    expect(ltrRightAtStart.defaultPrevented).toBe(true);

    // Vertical drag on horizontal-only scroller: sub-slop waits, past slop prevents.
    dispatchTouch(ltrItem, 'touchstart', [{ clientX: 100, clientY: 50 }]);
    const subSlopVertical = dispatchTouch(ltrItem, 'touchmove', [{ clientX: 100, clientY: 47 }]);
    const pastSlopVertical = dispatchTouch(ltrItem, 'touchmove', [{ clientX: 100, clientY: 35 }]);
    dispatchTouch(ltrItem, 'touchend', [{ clientX: 100, clientY: 35 }]);
    expect(subSlopVertical.defaultPrevented).toBe(false);
    expect(pastSlopVertical.defaultPrevented).toBe(true);

    // RTL: scrollLeft starts at 0 (right edge) and decreases to -maxScroll toward the left.
    const rtl = screen.getByTestId('rtl');
    const rtlItem = screen.getByTestId('rtl-item');
    mockScrollMetrics(rtl, {
      clientWidth: 200,
      scrollWidth: 600,
      scrollLeft: 0,
      clientHeight: 100,
      scrollHeight: 100,
    });

    dispatchTouch(rtlItem, 'touchstart', [{ clientX: 100, clientY: 50 }]);
    const rtlRight = dispatchTouch(rtlItem, 'touchmove', [{ clientX: 120, clientY: 50 }]);
    dispatchTouch(rtlItem, 'touchend', [{ clientX: 120, clientY: 50 }]);
    expect(rtlRight.defaultPrevented).toBe(false);

    dispatchTouch(rtlItem, 'touchstart', [{ clientX: 100, clientY: 50 }]);
    const rtlLeftAtOrigin = dispatchTouch(rtlItem, 'touchmove', [{ clientX: 80, clientY: 50 }]);
    dispatchTouch(rtlItem, 'touchend', [{ clientX: 80, clientY: 50 }]);
    expect(rtlLeftAtOrigin.defaultPrevented).toBe(true);
  });

  it('allows scrolling inside overflowing textareas and prevents non-overflowing textareas', async () => {
    await render(
      <ScrollLock enabled>
        <textarea data-testid="scrollable-ta" defaultValue="long text" />
        <textarea data-testid="short-ta" defaultValue="short" />
      </ScrollLock>,
    );
    clock.tick(1);

    const scrollableTa = screen.getByTestId('scrollable-ta');
    mockScrollMetrics(scrollableTa, { clientHeight: 80, scrollHeight: 240, scrollTop: 0 });

    dispatchTouch(scrollableTa, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const scrollableMove = dispatchTouch(scrollableTa, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(scrollableTa, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(scrollableMove.defaultPrevented).toBe(false);

    const shortTa = screen.getByTestId('short-ta');
    mockScrollMetrics(shortTa, { clientHeight: 80, scrollHeight: 80, scrollTop: 0 });

    dispatchTouch(shortTa, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const shortMove = dispatchTouch(shortTa, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(shortTa, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(shortMove.defaultPrevented).toBe(true);
  });

  it('finds scrollable ancestors when the touch target is a Text node or inside a shadow root', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="list" style={{ overflowY: 'auto' }}>
          <div data-testid="item">Text node target</div>
        </div>
        <div data-testid="shadow-host" />
      </ScrollLock>,
    );
    clock.tick(1);

    const list = screen.getByTestId('list');
    const item = screen.getByTestId('item');
    mockScrollMetrics(list, { clientHeight: 100, scrollHeight: 400, scrollTop: 0 });

    const textNode = item.firstChild!;
    dispatchTouch(textNode, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const textMove = dispatchTouch(textNode, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(textNode, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(textMove.defaultPrevented).toBe(false);

    const shadowHost = screen.getByTestId('shadow-host');
    const shadowRoot = shadowHost.attachShadow({ mode: 'open' });
    const shadowScroll = document.createElement('div');
    shadowScroll.style.overflowY = 'auto';
    const shadowChild = document.createElement('div');
    shadowScroll.appendChild(shadowChild);
    shadowRoot.appendChild(shadowScroll);
    mockScrollMetrics(shadowScroll, { clientHeight: 100, scrollHeight: 300, scrollTop: 0 });

    dispatchTouch(shadowChild, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const shadowScrollMove = dispatchTouch(shadowChild, 'touchmove', [
      { clientX: 50, clientY: 80 },
    ]);
    dispatchTouch(shadowChild, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(shadowScrollMove.defaultPrevented).toBe(false);
  });

  it('does not prevent touchmove on native range inputs', async () => {
    await render(
      <ScrollLock enabled>
        <input type="range" data-testid="range" />
      </ScrollLock>,
    );
    clock.tick(1);

    const range = screen.getByTestId('range');
    dispatchTouch(range, 'touchstart', [{ clientX: 20, clientY: 50 }]);
    const move = dispatchTouch(range, 'touchmove', [{ clientX: 60, clientY: 50 }]);
    dispatchTouch(range, 'touchend', [{ clientX: 60, clientY: 50 }]);
    expect(move.defaultPrevented).toBe(false);
  });

  it('does not prevent multi-touch gestures or panning while pinch-zoomed', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="content">Content</div>
      </ScrollLock>,
    );
    clock.tick(1);

    const content = screen.getByTestId('content');

    // Two-finger pinch gesture.
    dispatchTouch(content, 'touchstart', [
      { identifier: 1, clientX: 50, clientY: 100 },
      { identifier: 2, clientX: 150, clientY: 100 },
    ]);
    const pinchMove = dispatchTouch(content, 'touchmove', [
      { identifier: 1, clientX: 30, clientY: 100 },
      { identifier: 2, clientX: 170, clientY: 100 },
    ]);
    expect(pinchMove.defaultPrevented).toBe(false);

    // One finger lifts while the other keeps moving: still ignored until all touches end.
    const partialEnd = createTouchEvent(content, 'touchend', [
      { identifier: 2, clientX: 170, clientY: 100 },
    ]);
    Object.assign(partialEnd, {
      touches: [{ identifier: 1, target: content, clientX: 30, clientY: 100 }],
    });
    fireEvent(content, partialEnd);

    const tailMove = dispatchTouch(content, 'touchmove', [
      { identifier: 1, clientX: 30, clientY: 120 },
    ]);
    expect(tailMove.defaultPrevented).toBe(false);

    dispatchTouch(content, 'touchend', [{ identifier: 1, clientX: 30, clientY: 120 }]);

    // Pinch-zoomed visualViewport (scale !== 1) allows single-finger panning.
    const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { scale: 2 },
    });
    try {
      dispatchTouch(content, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const zoomedPan = dispatchTouch(content, 'touchmove', [{ clientX: 50, clientY: 80 }]);
      dispatchTouch(content, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(zoomedPan.defaultPrevented).toBe(false);
    } finally {
      if (originalVisualViewport) {
        Object.defineProperty(window, 'visualViewport', originalVisualViewport);
      } else {
        delete (window as { visualViewport?: VisualViewport }).visualViewport;
      }
    }
  });

  it('does not prevent Apple Pencil / stylus gestures or zero-distance touchmoves', async () => {
    await render(
      <ScrollLock enabled>
        <button type="button" data-testid="button">
          Tap me
        </button>
      </ScrollLock>,
    );
    clock.tick(1);

    const button = screen.getByTestId('button');

    // Compatibility touch events following a `pen` pointerdown (Apple Pencil).
    fireEvent.pointerDown(button, { pointerType: 'pen', pointerId: 1 });
    dispatchTouch(button, 'touchstart', [{ clientX: 50, clientY: 50 }]);
    const penMove = dispatchTouch(button, 'touchmove', [{ clientX: 51, clientY: 52 }]);
    fireEvent.pointerUp(button, { pointerType: 'pen', pointerId: 1 });
    dispatchTouch(button, 'touchend', [{ clientX: 51, clientY: 52 }]);
    expect(penMove.defaultPrevented).toBe(false);

    // WebKit native `touchType: 'stylus'`.
    dispatchTouch(button, 'touchstart', [{ clientX: 50, clientY: 50, touchType: 'stylus' }]);
    const stylusMove = dispatchTouch(button, 'touchmove', [
      { clientX: 52, clientY: 54, touchType: 'stylus' },
    ]);
    dispatchTouch(button, 'touchend', [{ clientX: 52, clientY: 54, touchType: 'stylus' }]);
    expect(stylusMove.defaultPrevented).toBe(false);

    // Zero-distance touchmove (stationary touch update) is not prevented.
    dispatchTouch(button, 'touchstart', [{ clientX: 50, clientY: 50 }]);
    const stationaryMove = dispatchTouch(button, 'touchmove', [{ clientX: 50, clientY: 50 }]);
    dispatchTouch(button, 'touchend', [{ clientX: 50, clientY: 50 }]);
    expect(stationaryMove.defaultPrevented).toBe(false);

    // Normal finger drag right after pen interaction is still prevented.
    dispatchTouch(button, 'touchstart', [{ clientX: 50, clientY: 50 }]);
    const fingerDrag = dispatchTouch(button, 'touchmove', [{ clientX: 50, clientY: 30 }]);
    dispatchTouch(button, 'touchend', [{ clientX: 50, clientY: 30 }]);
    expect(fingerDrag.defaultPrevented).toBe(true);
  });

  it('does not prevent touchmove while adjusting an active text selection', async () => {
    await render(
      <ScrollLock enabled>
        <input data-testid="input" defaultValue="Selectable text" />
        <div data-testid="body">Body</div>
      </ScrollLock>,
    );
    clock.tick(1);

    const input = screen.getByTestId('input') as HTMLInputElement;
    const body = screen.getByTestId('body');

    // Collapsed caret in a focused text input still prevents background drag.
    input.focus();
    input.setSelectionRange(5, 5);
    dispatchTouch(body, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const collapsedMove = dispatchTouch(body, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(body, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(collapsedMove.defaultPrevented).toBe(true);

    // Active range selection allows dragging selection handles.
    input.setSelectionRange(0, 5);
    dispatchTouch(body, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const selectionMove = dispatchTouch(body, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(body, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(selectionMove.defaultPrevented).toBe(false);

    // Non-collapsed document selection (e.g. contentEditable or text) also allows selection handles.
    input.blur();
    const selection = window.getSelection();
    expect(selection).not.toBeNull();
    const range = document.createRange();
    range.setStart(body.firstChild!, 0);
    range.setEnd(body.firstChild!, 4);
    selection!.removeAllRanges();
    selection!.addRange(range);

    dispatchTouch(body, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const docSelectionMove = dispatchTouch(body, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(body, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(docSelectionMove.defaultPrevented).toBe(false);
    selection!.removeAllRanges();
  });

  it('ignores overflow: hidden containers and the document/body page scroller', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="clipped" style={{ overflowY: 'hidden' }}>
          <div data-testid="clipped-child">Clipped</div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const clipped = screen.getByTestId('clipped');
    const clippedChild = screen.getByTestId('clipped-child');
    mockScrollMetrics(clipped, { clientHeight: 100, scrollHeight: 500, scrollTop: 0 });
    mockScrollMetrics(document.body, { clientHeight: 800, scrollHeight: 4000, scrollTop: 0 });
    mockScrollMetrics(document.documentElement, {
      clientHeight: 800,
      scrollHeight: 4000,
      scrollTop: 0,
    });

    try {
      dispatchTouch(clippedChild, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const clippedMove = dispatchTouch(clippedChild, 'touchmove', [{ clientX: 50, clientY: 80 }]);
      dispatchTouch(clippedChild, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(clippedMove.defaultPrevented).toBe(true);

      // Dragging directly on body is also prevented despite body having page overflow.
      dispatchTouch(document.body, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const bodyMove = dispatchTouch(document.body, 'touchmove', [{ clientX: 50, clientY: 80 }]);
      dispatchTouch(document.body, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(bodyMove.defaultPrevented).toBe(true);
    } finally {
      Reflect.deleteProperty(document.body, 'clientHeight');
      Reflect.deleteProperty(document.body, 'scrollHeight');
      Reflect.deleteProperty(document.documentElement, 'clientHeight');
      Reflect.deleteProperty(document.documentElement, 'scrollHeight');
    }
  });

  it('handles column-reverse scrollers, non-cancelable touchmove, and touchmove without touchstart', async () => {
    await render(
      <ScrollLock enabled>
        <div data-testid="plain">Plain</div>
        <div
          data-testid="reversed"
          style={{ display: 'flex', flexDirection: 'column-reverse', overflowY: 'auto' }}
        >
          <div data-testid="reversed-item">Reversed</div>
        </div>
      </ScrollLock>,
    );
    clock.tick(1);

    const plain = screen.getByTestId('plain');
    // Non-cancelable touchmove is ignored.
    dispatchTouch(plain, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const nonCancelable = dispatchTouch(plain, 'touchmove', [{ clientX: 50, clientY: 80 }], {
      cancelable: false,
    });
    dispatchTouch(plain, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(nonCancelable.defaultPrevented).toBe(false);

    // Touchmove without a preceding touchstart prevents immediately on non-scrollable targets.
    const orphanMove = dispatchTouch(plain, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(plain, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(orphanMove.defaultPrevented).toBe(true);

    // Column-reverse: scrollTop starts at 0 (bottom) and decreases toward -maxScroll (top).
    const reversed = screen.getByTestId('reversed');
    const reversedItem = screen.getByTestId('reversed-item');
    mockScrollMetrics(reversed, { clientHeight: 100, scrollHeight: 400, scrollTop: 0 });

    // Dragging down reveals older content above (scrollTop becomes negative): allowed.
    dispatchTouch(reversedItem, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const reversedDown = dispatchTouch(reversedItem, 'touchmove', [{ clientX: 50, clientY: 120 }]);
    dispatchTouch(reversedItem, 'touchend', [{ clientX: 50, clientY: 120 }]);
    expect(reversedDown.defaultPrevented).toBe(false);

    // Dragging up at scrollTop 0 (bottom edge) is prevented.
    dispatchTouch(reversedItem, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const reversedUpAtOrigin = dispatchTouch(reversedItem, 'touchmove', [
      { clientX: 50, clientY: 80 },
    ]);
    dispatchTouch(reversedItem, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(reversedUpAtOrigin.defaultPrevented).toBe(true);
  });

  it('attaches and cleans up touch listeners on the reference element iframe document', async () => {
    const iframe = document.body.appendChild(document.createElement('iframe'));
    const iframeDoc = iframe.contentDocument!;
    const iframeTarget = iframeDoc.body.appendChild(iframeDoc.createElement('div'));

    try {
      const { setProps } = await render(<ScrollLock enabled referenceElement={iframeTarget} />);
      clock.tick(1);

      dispatchTouch(iframeTarget, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const iframeMove = dispatchTouch(iframeTarget, 'touchmove', [{ clientX: 50, clientY: 80 }]);
      dispatchTouch(iframeTarget, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(iframeMove.defaultPrevented).toBe(true);

      // Outer document is untouched.
      dispatchTouch(document.body, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const outerMove = dispatchTouch(document.body, 'touchmove', [{ clientX: 50, clientY: 80 }]);
      dispatchTouch(document.body, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(outerMove.defaultPrevented).toBe(false);

      await setProps({ enabled: false });
      clock.tick(1);

      dispatchTouch(iframeTarget, 'touchstart', [{ clientX: 50, clientY: 100 }]);
      const unlockedIframeMove = dispatchTouch(iframeTarget, 'touchmove', [
        { clientX: 50, clientY: 80 },
      ]);
      dispatchTouch(iframeTarget, 'touchend', [{ clientX: 50, clientY: 80 }]);
      expect(unlockedIframeMove.defaultPrevented).toBe(false);
    } finally {
      iframe.remove();
    }
  });

  it('cleans up touchmove listeners when unlocked and respects nested lock counts', async () => {
    function NestedLocks(props: { first: boolean; second: boolean }) {
      return (
        <React.Fragment>
          <ScrollLock enabled={props.first} />
          <ScrollLock enabled={props.second} />
          <div data-testid="content">Content</div>
        </React.Fragment>
      );
    }

    const { setProps } = await render(<NestedLocks first second />);
    clock.tick(1);

    const content = screen.getByTestId('content');

    // Releasing the inner lock keeps the outer lock active.
    await setProps({ first: true, second: false });
    clock.tick(1);

    dispatchTouch(content, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const stillLockedMove = dispatchTouch(content, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(content, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(stillLockedMove.defaultPrevented).toBe(true);

    // Releasing the last lock removes touchmove prevention.
    await setProps({ first: false, second: false });
    clock.tick(1);

    dispatchTouch(content, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const unlockedMove = dispatchTouch(content, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(content, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(unlockedMove.defaultPrevented).toBe(false);
  });

  it('does not attach a non-passive touchmove listener on non-iOS platforms', async () => {
    vi.spyOn(mockedPlatform.os, 'ios', 'get').mockReturnValue(false);

    const addSpy = vi.spyOn(document, 'addEventListener');
    await render(
      <ScrollLock enabled>
        <div data-testid="content">Content</div>
      </ScrollLock>,
    );
    clock.tick(1);

    const nonPassiveTouchMoveCalls = addSpy.mock.calls.filter(
      ([type, , options]) =>
        type === 'touchmove' && typeof options === 'object' && options?.passive === false,
    );
    expect(nonPassiveTouchMoveCalls).toHaveLength(0);

    const content = screen.getByTestId('content');
    dispatchTouch(content, 'touchstart', [{ clientX: 50, clientY: 100 }]);
    const move = dispatchTouch(content, 'touchmove', [{ clientX: 50, clientY: 80 }]);
    dispatchTouch(content, 'touchend', [{ clientX: 50, clientY: 80 }]);
    expect(move.defaultPrevented).toBe(false);
  });
});
