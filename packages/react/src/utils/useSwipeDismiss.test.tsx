import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { fireEvent, flushMicrotasks, screen } from '@mui/internal-test-utils';
import { createRenderer, firePointer, isJSDOM } from '#test-utils';
import { useSwipeDismiss } from './useSwipeDismiss';

function SwipeBox() {
  const ref = React.useRef<HTMLDivElement>(null);
  const swipe = useSwipeDismiss({
    enabled: true,
    directions: ['down'],
    elementRef: ref,
    movementCssVars: { x: '--x', y: '--y' },
  });

  return <div data-testid="el" ref={ref} style={swipe.getDragStyles()} {...swipe.pointerProps} />;
}

function SwipeProgressBox({ onProgress }: { onProgress: (progress: number) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const swipe = useSwipeDismiss({
    enabled: true,
    directions: ['right'],
    elementRef: ref,
    movementCssVars: { x: '--x', y: '--y' },
    onProgress,
  });

  return (
    <div data-testid="progress" ref={ref} style={swipe.getDragStyles()} {...swipe.pointerProps} />
  );
}

function createTouch(target: EventTarget, point: { clientX: number; clientY: number }) {
  if (typeof Touch === 'function') {
    return new Touch({
      identifier: 1,
      target,
      ...point,
    });
  }

  return point;
}

describe('useSwipeDismiss', () => {
  const { render } = createRenderer();

  it('does not start swiping within a scrollable element when ignoreScrollableAncestors is true', async () => {
    const onSwipeStart = vi.fn();

    function SwipeBoxScrollable() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipeDismiss = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        ignoreScrollableAncestors: true,
        onSwipeStart,
      });

      return (
        <div
          data-testid="root"
          ref={ref}
          style={swipeDismiss.getDragStyles()}
          {...swipeDismiss.pointerProps}
        >
          <div data-testid="scroll" style={{ overflowY: 'auto', height: 100 }}>
            <div style={{ height: 200 }} />
          </div>
        </div>
      );
    }

    await render(<SwipeBoxScrollable />);

    const root = screen.getByTestId('root');
    const scroll = screen.getByTestId('scroll') as HTMLDivElement;

    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => scroll;

    if (scroll.scrollHeight <= scroll.clientHeight) {
      const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(scroll, 'scrollHeight');
      if (!scrollHeightDescriptor || scrollHeightDescriptor.configurable) {
        Object.defineProperty(scroll, 'scrollHeight', { value: 200, configurable: true });
      }

      const clientHeightDescriptor = Object.getOwnPropertyDescriptor(scroll, 'clientHeight');
      if (!clientHeightDescriptor || clientHeightDescriptor.configurable) {
        Object.defineProperty(scroll, 'clientHeight', { value: 100, configurable: true });
      }
    }

    try {
      fireEvent.pointerDown(scroll, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 100,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
      });

      await flushMicrotasks();

      fireEvent.pointerMove(scroll, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 150,
        bubbles: true,
        movementX: 0,
        movementY: 50,
      });

      await flushMicrotasks();

      expect(onSwipeStart).not.toHaveBeenCalled();
      expect(root.style.getPropertyValue('--y')).toBe('0px');
    } finally {
      document.elementFromPoint = originalElementFromPoint;
    }
  });

  it.skipIf(isJSDOM)('starts a touch swipe when the page scroller is `body`', async () => {
    const onSwipeStart = vi.fn();

    function SwipeBoxFixed() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onSwipeStart,
      });

      return (
        <div
          data-testid="el"
          ref={ref}
          style={{ ...swipe.getDragStyles(), position: 'fixed', inset: 0 }}
          {...swipe.touchProps}
        />
      );
    }

    const { body } = document;
    const html = document.documentElement;
    const previousBodyStyle = body.style.cssText;
    const previousHtmlStyle = html.style.cssText;
    // A reset that turns `body` into a real scroll container instead of letting its overflow
    // propagate to the viewport.
    html.style.cssText = 'height: 100%; overflow-y: auto';
    body.style.cssText = 'height: 100%; overflow-y: auto';

    try {
      await render(
        <React.Fragment>
          <div style={{ height: 5000 }} />
          <SwipeBoxFixed />
        </React.Fragment>,
      );

      // Being at the start edge is what made the upward move fail: it can only pass the
      // scroll-edge gate when the container is scrolled to the end.
      expect(body.scrollTop).toBe(0);
      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);

      const element = screen.getByTestId('el');
      fireEvent.touchStart(element, {
        touches: [createTouch(element, { clientX: 50, clientY: 300 })],
      });
      fireEvent.touchMove(element, {
        touches: [createTouch(element, { clientX: 50, clientY: 260 })],
      });

      expect(onSwipeStart).toHaveBeenCalledTimes(1);
    } finally {
      body.style.cssText = previousBodyStyle;
      html.style.cssText = previousHtmlStyle;
    }
  });

  it.skipIf(isJSDOM)(
    'keeps gating on a scrollable descendant of the other axis when `body` scrolls the page',
    async () => {
      const onSwipeStart = vi.fn();

      function SwipeBoxCrossAxis() {
        const ref = React.useRef<HTMLDivElement>(null);
        const swipe = useSwipeDismiss({
          enabled: true,
          directions: ['right'],
          elementRef: ref,
          movementCssVars: { x: '--x', y: '--y' },
          onSwipeStart,
        });

        return (
          <div
            data-testid="el"
            ref={ref}
            style={{ ...swipe.getDragStyles(), position: 'fixed', inset: 0 }}
            {...swipe.touchProps}
          >
            <div
              data-testid="scroll"
              style={{ overflowX: 'auto', overflowY: 'hidden', width: '100%', height: '100%' }}
            >
              <div style={{ width: 5000, height: 20 }} />
            </div>
          </div>
        );
      }

      const { body } = document;
      const html = document.documentElement;
      const previousBodyStyle = body.style.cssText;
      const previousHtmlStyle = html.style.cssText;
      html.style.cssText = 'height: 100%; overflow-y: auto';
      body.style.cssText = 'height: 100%; overflow-y: auto';

      try {
        await render(
          <React.Fragment>
            <div style={{ height: 5000 }} />
            <SwipeBoxCrossAxis />
          </React.Fragment>,
        );

        const scroll = screen.getByTestId('scroll');
        // Away from the start edge, so the horizontal scroller must refuse the rightward swipe.
        scroll.scrollLeft = 20;

        expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
        expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
        expect(scroll.scrollLeft).toBeGreaterThan(0);

        fireEvent.touchStart(scroll, {
          touches: [createTouch(scroll, { clientX: 50, clientY: 300 })],
        });
        fireEvent.touchMove(scroll, {
          touches: [createTouch(scroll, { clientX: 90, clientY: 300 })],
        });

        expect(onSwipeStart).not.toHaveBeenCalled();
      } finally {
        body.style.cssText = previousBodyStyle;
        html.style.cssText = previousHtmlStyle;
      }
    },
  );

  describe.skipIf(isJSDOM)('touch arbitration over scroll containers', () => {
    function TouchSwipeBox(props: {
      scrollAxis: 'x' | 'y';
      onSwipeStart: (event: PointerEvent | TouchEvent) => void;
    }) {
      const { scrollAxis, onSwipeStart } = props;
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onSwipeStart,
      });
      const isHorizontal = scrollAxis === 'x';

      return (
        <div
          ref={ref}
          style={{ ...swipe.getDragStyles(), position: 'fixed', top: 0, left: 0 }}
          {...swipe.touchProps}
        >
          <div
            data-testid="scroll"
            style={{
              width: 200,
              height: 200,
              overflowX: isHorizontal ? 'auto' : 'hidden',
              overflowY: isHorizontal ? 'hidden' : 'auto',
            }}
          >
            <div style={{ width: isHorizontal ? 1000 : 20, height: isHorizontal ? 20 : 1000 }} />
          </div>
        </div>
      );
    }

    function touchScroll(scroll: HTMLElement, points: Array<{ clientX: number; clientY: number }>) {
      const [startPoint, ...movePoints] = points;
      fireEvent.touchStart(scroll, { touches: [createTouch(scroll, startPoint)] });
      movePoints.forEach((point) => {
        fireEvent.touchMove(scroll, { touches: [createTouch(scroll, point)] });
      });
    }

    it('starts a vertical swipe over a horizontal scroller once the swipe axis passes the slop', async () => {
      const onSwipeStart = vi.fn();
      await render(<TouchSwipeBox scrollAxis="x" onSwipeStart={onSwipeStart} />);
      const scroll = screen.getByTestId('scroll');

      fireEvent.touchStart(scroll, {
        touches: [createTouch(scroll, { clientX: 100, clientY: 100 })],
      });
      fireEvent.touchMove(scroll, {
        touches: [createTouch(scroll, { clientX: 101, clientY: 103 })],
      });

      expect(onSwipeStart).not.toHaveBeenCalled();

      fireEvent.touchMove(scroll, {
        touches: [createTouch(scroll, { clientX: 101, clientY: 120 })],
      });

      expect(onSwipeStart).toHaveBeenCalledTimes(1);
    });

    it('does not start a vertical swipe when a horizontal drag over a horizontal scroller wins the gesture', async () => {
      const onSwipeStart = vi.fn();
      await render(<TouchSwipeBox scrollAxis="x" onSwipeStart={onSwipeStart} />);
      const scroll = screen.getByTestId('scroll');

      touchScroll(scroll, [
        { clientX: 100, clientY: 100 },
        { clientX: 120, clientY: 101 },
        { clientX: 140, clientY: 130 },
      ]);

      expect(onSwipeStart).not.toHaveBeenCalled();
    });

    it('starts the swipe from the start edge of a same-axis scroller on a move toward it', async () => {
      const onSwipeStart = vi.fn();
      await render(<TouchSwipeBox scrollAxis="y" onSwipeStart={onSwipeStart} />);
      const scroll = screen.getByTestId('scroll');

      expect(scroll.scrollTop).toBe(0);

      fireEvent.touchStart(scroll, {
        touches: [createTouch(scroll, { clientX: 100, clientY: 100 })],
      });

      expect(onSwipeStart).not.toHaveBeenCalled();

      fireEvent.touchMove(scroll, {
        touches: [createTouch(scroll, { clientX: 100, clientY: 130 })],
      });

      expect(onSwipeStart).toHaveBeenCalledTimes(1);
    });

    it('does not start the swipe over a same-axis scroller away from its start edge', async () => {
      const onSwipeStart = vi.fn();
      await render(<TouchSwipeBox scrollAxis="y" onSwipeStart={onSwipeStart} />);
      const scroll = screen.getByTestId('scroll');
      scroll.scrollTop = 50;

      expect(scroll.scrollTop).toBe(50);

      touchScroll(scroll, [
        { clientX: 100, clientY: 100 },
        { clientX: 100, clientY: 130 },
        { clientX: 100, clientY: 160 },
      ]);

      expect(onSwipeStart).not.toHaveBeenCalled();
    });
  });

  it('does not prevent touch scrolling during swipe interactions', async () => {
    await render(<SwipeBox />);
    const element = screen.getByTestId('el');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // First move establishes the baseline (iOS pointermove delay handling).
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // Move up (unsupported) should not block the default touch scroll behavior.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 50,
      bubbles: true,
      movementX: 0,
      movementY: -50,
    });

    await flushMicrotasks();

    const touchMoveBefore = new Event('touchmove', { bubbles: true, cancelable: true });
    element.dispatchEvent(touchMoveBefore);
    expect(touchMoveBefore.defaultPrevented).toBe(false);

    // Once a supported direction is detected, touchmove should still not be prevented.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 150,
      bubbles: true,
      movementX: 0,
      movementY: 100,
    });

    await flushMicrotasks();

    const touchMoveAfter = new Event('touchmove', { bubbles: true, cancelable: true });
    element.dispatchEvent(touchMoveAfter);
    expect(touchMoveAfter.defaultPrevented).toBe(false);
  });

  it('fires onProgress relative to the element size', async () => {
    const onProgress = vi.fn();
    await render(<SwipeProgressBox onProgress={onProgress} />);
    const element = screen.getByTestId('progress');

    const widthDescriptor = Object.getOwnPropertyDescriptor(element, 'offsetWidth');
    if (!widthDescriptor || widthDescriptor.configurable) {
      Object.defineProperty(element, 'offsetWidth', { value: 200, configurable: true });
    }

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 50,
      clientY: 0,
      bubbles: true,
      movementX: 50,
      movementY: 0,
    });

    await flushMicrotasks();

    const progress = onProgress.mock.calls.at(-1)?.[0];
    expect(progress).toBeCloseTo(0.25, 2);
  });

  it('reports the swipe direction without re-rendering on pointer move', async () => {
    const onRender = vi.fn();
    const onProgress = vi.fn();
    await render(
      <React.Profiler id="swipe" onRender={onRender}>
        <SwipeProgressBox onProgress={onProgress} />
      </React.Profiler>,
    );
    const element = screen.getByTestId('progress');
    const pointer = { pointerId: 1, pointerType: 'mouse', buttons: 1, clientY: 0 };

    firePointer.down(element, { ...pointer, clientX: 0, timeStamp: 10 });
    await flushMicrotasks();
    // The first move establishes the drag origin.
    firePointer.move(element, { ...pointer, clientX: 0, timeStamp: 20 });
    await flushMicrotasks();
    expect(element.style.transition).toBe('none');
    onRender.mockClear();

    firePointer.move(element, { ...pointer, clientX: 50, timeStamp: 30 });
    await flushMicrotasks();

    expect(onProgress).toHaveBeenLastCalledWith(expect.any(Number), {
      deltaX: 50,
      deltaY: 0,
      direction: 'right',
    });
    expect(onRender).not.toHaveBeenCalled();
  });

  it('continues firing onProgress when swipe progress is clamped', async () => {
    const onProgress = vi.fn();
    await render(<SwipeProgressBox onProgress={onProgress} />);
    const element = screen.getByTestId('progress');

    const widthDescriptor = Object.getOwnPropertyDescriptor(element, 'offsetWidth');
    if (!widthDescriptor || widthDescriptor.configurable) {
      Object.defineProperty(element, 'offsetWidth', { value: 200, configurable: true });
    }

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // Baseline move.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 50,
      clientY: 0,
      bubbles: true,
      movementX: 50,
      movementY: 0,
    });

    await flushMicrotasks();

    const callsAfterForward = onProgress.mock.calls.length;

    // Move past the starting point in the opposite direction; progress is clamped to 0.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: -10,
      clientY: 0,
      bubbles: true,
      movementX: -60,
      movementY: 0,
    });

    await flushMicrotasks();

    const callsAfterReverse = onProgress.mock.calls.length;
    expect(callsAfterReverse).toBeGreaterThan(callsAfterForward);

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: -20,
      clientY: 0,
      bubbles: true,
      movementX: -10,
      movementY: 0,
    });

    await flushMicrotasks();

    expect(onProgress.mock.calls.length).toBeGreaterThan(callsAfterReverse);
    expect(onProgress.mock.calls.at(-1)?.[0]).toBe(0);
  });

  it('applies exponential damping for opposite-direction movement', async () => {
    await render(<SwipeBox />);
    const element = screen.getByTestId('el');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();
    expect(element.style.transition).toBe('none');

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 50,
      bubbles: true,
      movementX: 0,
      movementY: -50,
    });

    await flushMicrotasks();

    expect(element.style.getPropertyValue('--y')).not.toBe('0px');
  });

  it('preserves inline transform and transition when resetting drag styles', async () => {
    function SwipeBoxWithInlineStyles() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
      });

      return (
        <React.Fragment>
          <button type="button" onClick={swipe.reset}>
            Reset
          </button>
          <div
            data-testid="styled"
            ref={ref}
            style={{
              ...swipe.getDragStyles(),
              transform: 'scale(0.9)',
              transition: 'opacity 200ms ease',
            }}
            {...swipe.pointerProps}
          />
        </React.Fragment>
      );
    }

    await render(<SwipeBoxWithInlineStyles />);
    const element = screen.getByTestId('styled');
    const initialTransform = element.style.transform;
    const initialTransition = element.style.transition;

    async function moveTo(clientY: number, movementY: number) {
      fireEvent.pointerMove(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY,
      });

      await flushMicrotasks();
    }

    expect(initialTransform).not.toBe('');
    expect(initialTransition).not.toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    await flushMicrotasks();

    expect(element.style.transform).toBe(initialTransform);
    expect(element.style.transition).toBe(initialTransition);

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    await moveTo(0, 0);
    await moveTo(12, 12);
    await moveTo(16, 4);

    fireEvent.pointerUp(element, {
      pointerId: 1,
      clientX: 0,
      clientY: 16,
      bubbles: true,
    });

    await flushMicrotasks();

    expect(element.style.transform).toBe(initialTransform);
    expect(element.style.transition).toBe(initialTransition);
  });

  it('applies the drag transform imperatively while swiping', async () => {
    await render(<SwipeBox />);
    const element = screen.getByTestId('el');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // The first move only establishes the drag baseline.
    fireEvent.pointerMove(element, {
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 40,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 40,
    });

    await flushMicrotasks();

    expect(element.style.transition).toBe('none');
    expect(element.style.transform).toMatch(/translate3d\(0px, ?40px, ?0(?:px)?\)/);
    expect(element.style.getPropertyValue('--y')).toBe('40px');
  });

  it.each([
    {
      name: 'frozen transform',
      positionFromMovementVars: false,
      transform: /^translate3d\(0px, ?20px, ?0(?:px)?\)/,
    },
    {
      name: 'CSS positioning from the movement variables',
      positionFromMovementVars: true,
      transform: /^$/,
    },
  ])(
    'reports the dampDragDelta offset with $name',
    async ({ positionFromMovementVars, transform }) => {
      const onRelease = vi.fn();

      function SwipeBoxDamped({ renderCount }: { renderCount: number }) {
        const ref = React.useRef<HTMLDivElement>(null);
        const swipe = useSwipeDismiss({
          enabled: true,
          directions: ['down'],
          elementRef: ref,
          movementCssVars: { x: '--x', y: '--y' },
          dampDragDelta: (delta) => ({ x: delta.x, y: delta.y / 2 }),
          positionFromMovementVars,
          onRelease,
        });

        return (
          <div
            data-testid="el"
            data-render-count={renderCount}
            ref={ref}
            style={swipe.getDragStyles()}
            {...swipe.pointerProps}
          />
        );
      }

      const { setProps } = await render(<SwipeBoxDamped renderCount={0} />);
      const element = screen.getByTestId('el');

      fireEvent.pointerDown(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        pointerType: 'mouse',
      });

      await flushMicrotasks();

      // The first move only establishes the drag baseline.
      fireEvent.pointerMove(element, {
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        pointerType: 'mouse',
      });

      fireEvent.pointerMove(element, {
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 40,
        pointerType: 'mouse',
      });

      await flushMicrotasks();

      expect(element.style.getPropertyValue('--y')).toBe('20px');
      expect(element.style.transform).toMatch(transform);

      // A render during the swipe shows the same styles as the imperative writes.
      await setProps({ renderCount: 1 });

      expect(element).toHaveAttribute('data-render-count', '1');
      expect(element.style.getPropertyValue('--y')).toBe('20px');
      expect(element.style.transform).toMatch(transform);

      fireEvent.pointerUp(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 40,
        pointerType: 'mouse',
      });

      await flushMicrotasks();

      expect(onRelease.mock.calls[0]?.[0]?.deltaY).toBe(20);
    },
  );

  it('keeps the drag transform on a render that lags behind the swiping state', async () => {
    let initialGetDragStyles: (() => React.CSSProperties) | undefined;

    function SwipeBoxCaptureStyles() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
      });

      // Capture the latest `getDragStyles` from a render where the `isSwiping` state is still
      // false. This stands in for a render that commits during a gesture before `setSwiping(true)`
      // has flushed: its output must still mirror `isSwipingRef` so reconciling it onto the DOM
      // does not strip the transform the imperative writer set. Gating on `!swipe.swiping` (rather
      // than capturing only the very first render) keeps the reference tied to the surviving hook
      // instance under StrictMode's mount/unmount/remount.
      if (!swipe.swiping) {
        initialGetDragStyles = swipe.getDragStyles;
      }

      return (
        <div data-testid="el" ref={ref} style={swipe.getDragStyles()} {...swipe.pointerProps} />
      );
    }

    await render(<SwipeBoxCaptureStyles />);
    const element = screen.getByTestId('el');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // The first move only establishes the drag baseline.
    fireEvent.pointerMove(element, {
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 40,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 40,
    });

    await flushMicrotasks();

    // The gesture is active: `isSwipingRef` is true and the transform was written imperatively.
    expect(element.style.transition).toBe('none');

    // The lagging render's `getDragStyles` (captured while the `isSwiping` state was false) must
    // still emit `transition: 'none'` and the current drag transform, otherwise React would drop
    // the popup to its resting transform for a frame mid-gesture.
    expect(initialGetDragStyles).toBeDefined();
    const laggingStyles = initialGetDragStyles?.() ?? {};
    expect(laggingStyles.transition).toBe('none');
    expect(laggingStyles.transform).toMatch(/translate3d\(0px, ?40px, ?0(?:px)?\)/);
  });

  it('respects custom swipeThreshold', async () => {
    const onDismiss = vi.fn();

    function SwipeBoxThreshold() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        swipeThreshold: 10,
        onDismiss,
      });

      return (
        <div data-testid="el" ref={ref} style={swipe.getDragStyles()} {...swipe.pointerProps} />
      );
    }

    await render(<SwipeBoxThreshold />);
    const element = screen.getByTestId('el');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // Baseline move.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    // Move beyond the custom 10px threshold.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 20,
      bubbles: true,
      movementX: 0,
      movementY: 20,
    });

    await flushMicrotasks();

    fireEvent.pointerUp(element, {
      pointerId: 1,
      clientX: 0,
      clientY: 20,
      bubbles: true,
    });

    await flushMicrotasks();

    expect(onDismiss).toHaveBeenCalled();
  });

  it.each([false, true])(
    'snapshots swipeThreshold for the active gesture (strict: %s)',
    async (strict) => {
      const onDismiss = vi.fn();

      function SwipeBoxThreshold({ swipeThreshold }: { swipeThreshold: number }) {
        const ref = React.useRef<HTMLDivElement>(null);
        const swipe = useSwipeDismiss({
          enabled: true,
          directions: ['down'],
          elementRef: ref,
          movementCssVars: { x: '--x', y: '--y' },
          swipeThreshold,
          onDismiss,
        });

        return (
          <div data-testid="el" ref={ref} style={swipe.getDragStyles()} {...swipe.pointerProps} />
        );
      }

      const { setProps } = await render(<SwipeBoxThreshold swipeThreshold={50} />, { strict });
      const element = screen.getByTestId('el');

      fireEvent.pointerDown(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
      });
      fireEvent.pointerMove(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
      });

      await setProps({ swipeThreshold: 10 });

      fireEvent.pointerMove(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
      });
      fireEvent.pointerUp(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
      });

      expect(onDismiss).not.toHaveBeenCalled();

      fireEvent.pointerDown(element, {
        button: 0,
        buttons: 1,
        pointerId: 2,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
      });
      fireEvent.pointerMove(element, {
        pointerId: 2,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
      });
      fireEvent.pointerMove(element, {
        pointerId: 2,
        buttons: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
      });
      fireEvent.pointerUp(element, {
        pointerId: 2,
        clientX: 0,
        clientY: 20,
        bubbles: true,
      });

      expect(onDismiss).toHaveBeenCalledTimes(1);
    },
  );

  it('fires onSwipingChange on start and end', async () => {
    const onSwipingChange = vi.fn();

    function SwipeBoxSwipingChange() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onSwipingChange,
      });

      return (
        <div
          data-testid="swiping"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxSwipingChange />);
    const element = screen.getByTestId('swiping');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerUp(element, {
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
    });

    await flushMicrotasks();

    expect(onSwipingChange).toHaveBeenCalledTimes(2);
    expect(onSwipingChange).toHaveBeenNthCalledWith(1, true);
    expect(onSwipingChange).toHaveBeenLastCalledWith(false);
  });

  it('cancels pointer swipe when the primary mouse button is released without pointerup', async () => {
    const onDismiss = vi.fn();
    const onSwipingChange = vi.fn();

    function SwipeBoxPointerCancel() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onDismiss,
        onSwipingChange,
      });

      return (
        <div
          data-testid="pointer-cancel"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxPointerCancel />);
    const element = screen.getByTestId('pointer-cancel');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 12,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 12,
    });

    await flushMicrotasks();

    expect(onSwipingChange).toHaveBeenCalledWith(true);
    expect(element.style.getPropertyValue('--y')).not.toBe('0px');

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 0,
      clientX: 0,
      clientY: 16,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 4,
    });

    await flushMicrotasks();

    expect(onSwipingChange).toHaveBeenLastCalledWith(false);
    expect(element.style.getPropertyValue('--y')).toBe('0px');
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 0,
      clientX: 0,
      clientY: 40,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 24,
    });

    await flushMicrotasks();

    expect(element.style.getPropertyValue('--y')).toBe('0px');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('commits the swipe when the primary button is released past the threshold without pointerup', async () => {
    const onDismiss = vi.fn();
    const onCancel = vi.fn();

    function SwipeBoxFlickRelease() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onDismiss,
        onCancel,
      });

      return (
        <div
          data-testid="flick-release"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxFlickRelease />);
    const element = screen.getByTestId('flick-release');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    // First move establishes the start position; the second provides the displacement.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    // On a fast trackpad flick the click releases just before pointerup, producing a trailing
    // `buttons: 0` pointermove. It must commit the gesture (past the threshold here), not cancel it.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 0,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('uses the final buttons:0 release move to decide dismissal when it crosses the threshold', async () => {
    const onDismiss = vi.fn();
    const onCancel = vi.fn();

    function SwipeBoxReleaseMove() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onDismiss,
        onCancel,
      });

      return (
        <div
          data-testid="release-move"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxReleaseMove />);
    const element = screen.getByTestId('release-move');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    // Last pressed move stays just BELOW the 40px threshold.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 35,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    // The trailing `buttons: 0` release move is the one that carries the threshold-crossing
    // displacement; it must be applied before the release is decided.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 0,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
    });
    await flushMicrotasks();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('resets swiping when touch ends over a scrollable descendant', async () => {
    const onSwipingChange = vi.fn();

    function SwipeBoxTouchScrollableEnd() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onSwipingChange,
      });

      return (
        <div data-testid="touch-root" ref={ref} style={swipe.getDragStyles()} {...swipe.touchProps}>
          <div data-testid="touch-scroll" style={{ overflowY: 'auto', maxHeight: 40 }}>
            <div style={{ height: 120 }} />
          </div>
        </div>
      );
    }

    await render(<SwipeBoxTouchScrollableEnd />);

    const root = screen.getByTestId('touch-root');
    const scroll = screen.getByTestId('touch-scroll');

    const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(scroll, 'scrollHeight');
    if (!scrollHeightDescriptor || scrollHeightDescriptor.configurable) {
      Object.defineProperty(scroll, 'scrollHeight', { value: 120, configurable: true });
    }

    const clientHeightDescriptor = Object.getOwnPropertyDescriptor(scroll, 'clientHeight');
    if (!clientHeightDescriptor || clientHeightDescriptor.configurable) {
      Object.defineProperty(scroll, 'clientHeight', { value: 40, configurable: true });
    }

    fireEvent.touchStart(root, {
      touches: [
        createTouch(root, {
          clientX: 0,
          clientY: 0,
        }),
      ],
    });

    await flushMicrotasks();

    fireEvent.touchMove(root, {
      touches: [
        createTouch(root, {
          clientX: 0,
          clientY: 20,
        }),
      ],
    });

    await flushMicrotasks();

    fireEvent.touchEnd(scroll, {
      changedTouches: [
        createTouch(scroll, {
          clientX: 0,
          clientY: 20,
        }),
      ],
    });

    await flushMicrotasks();

    expect(onSwipingChange).toHaveBeenCalledTimes(2);
    expect(onSwipingChange).toHaveBeenNthCalledWith(1, true);
    expect(onSwipingChange).toHaveBeenLastCalledWith(false);
    expect(root.style.getPropertyValue('--y')).toBe('0px');
  });

  it('allows onRelease to override dismissal', async () => {
    const onDismiss = vi.fn();
    const onRelease = vi.fn((): false => false);

    function SwipeBoxReleaseOverride() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        swipeThreshold: 10,
        onDismiss,
        onRelease,
      });

      return (
        <div
          data-testid="release"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxReleaseOverride />);
    const element = screen.getByTestId('release');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 20,
      bubbles: true,
      movementX: 0,
      movementY: 20,
    });

    await flushMicrotasks();

    fireEvent.pointerUp(element, {
      pointerId: 1,
      clientX: 0,
      clientY: 20,
      bubbles: true,
    });

    await flushMicrotasks();

    expect(onRelease).toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('dismisses in the direction onRelease returns when the gesture has no attributed direction', async () => {
    const onDismiss = vi.fn();
    const onRelease = vi.fn((): 'down' => 'down');

    function SwipeBoxReleaseDirection() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['up', 'down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onDismiss,
        onRelease,
      });

      return (
        <div
          data-testid="release"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    await render(<SwipeBoxReleaseDirection />);
    const element = screen.getByTestId('release');

    fireEvent.pointerDown(element, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
      pointerType: 'mouse',
    });
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 0,
      bubbles: true,
    });
    // Mostly horizontal, so neither `up` nor `down` is attributed.
    fireEvent.pointerMove(element, {
      pointerId: 1,
      buttons: 1,
      clientX: 60,
      clientY: 5,
      bubbles: true,
    });
    fireEvent.pointerUp(element, {
      pointerId: 1,
      clientX: 60,
      clientY: 5,
      bubbles: true,
    });

    expect(onRelease).toHaveBeenCalledTimes(1);
    expect(onRelease.mock.calls[0]).toEqual([expect.objectContaining({ direction: undefined })]);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith(expect.anything(), { direction: 'down' });
  });

  it('provides swipe velocity on release', async () => {
    const onRelease = vi.fn();

    function SwipeBoxReleaseVelocity() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['right'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxReleaseVelocity />);
      const element = screen.getByTestId('release-velocity');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        movementX: 0,
        movementY: 0,
        timeStamp: 1100,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 50,
        clientY: 0,
        bubbles: true,
        movementX: 50,
        movementY: 0,
        timeStamp: 1200,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 50,
        clientY: 0,
        bubbles: true,
        timeStamp: 1300,
      });

      await flushMicrotasks();

      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.velocityX).toBeCloseTo(0.25, 2);
      expect(details?.velocityY).toBeCloseTo(0, 2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('provides release velocity from the latest swipe movement', async () => {
    const onRelease = vi.fn();

    function SwipeBoxReleaseVelocity() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['right'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-latest"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxReleaseVelocity />);
      const element = screen.getByTestId('release-velocity-latest');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        movementX: 0,
        movementY: 0,
        timeStamp: 1100,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 50,
        clientY: 0,
        bubbles: true,
        movementX: 50,
        movementY: 0,
        timeStamp: 1200,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 70,
        clientY: 0,
        bubbles: true,
        movementX: 20,
        movementY: 0,
        timeStamp: 1216,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 70,
        clientY: 0,
        bubbles: true,
        timeStamp: 1224,
      });

      await flushMicrotasks();

      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.releaseVelocityX).toBeCloseTo(1.25, 2);
      expect(details?.releaseVelocityY).toBeCloseTo(0, 2);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { trailingTime: 1040, releaseTime: 1048, expectedVelocity: 2.5 },
    { trailingTime: 1040, releaseTime: 1113, expectedVelocity: 0 },
    { trailingTime: 1113, releaseTime: 1121, expectedVelocity: 0 },
  ])(
    'handles a stationary move at $trailingTime and release at $releaseTime',
    async ({ trailingTime, releaseTime, expectedVelocity }) => {
      const onRelease = vi.fn();

      function SwipeBoxTrailingSample() {
        const ref = React.useRef<HTMLDivElement>(null);
        const swipe = useSwipeDismiss({
          enabled: true,
          directions: ['down'],
          elementRef: ref,
          movementCssVars: { x: '--x', y: '--y' },
          onRelease,
        });

        return (
          <div
            data-testid="release-velocity-trailing-sample"
            ref={ref}
            style={swipe.getDragStyles()}
            {...swipe.pointerProps}
          />
        );
      }

      vi.useFakeTimers();
      try {
        await render(<SwipeBoxTrailingSample />);
        const element = screen.getByTestId('release-velocity-trailing-sample');

        firePointer.down(element, {
          button: 0,
          buttons: 1,
          pointerId: 1,
          clientX: 0,
          clientY: 0,
          bubbles: true,
          pointerType: 'mouse',
          movementX: 0,
          movementY: 0,
          timeStamp: 1000,
        });

        await flushMicrotasks();

        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 20,
          bubbles: true,
          movementX: 0,
          movementY: 20,
          timeStamp: 1008,
        });

        await flushMicrotasks();

        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 40,
          bubbles: true,
          movementX: 0,
          movementY: 20,
          timeStamp: 1016,
        });

        await flushMicrotasks();

        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 60,
          bubbles: true,
          movementX: 0,
          movementY: 20,
          timeStamp: 1024,
        });

        await flushMicrotasks();

        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 80,
          bubbles: true,
          movementX: 0,
          movementY: 20,
          timeStamp: 1032,
        });

        await flushMicrotasks();

        // Chrome on Android emits an effectively stationary sample right before `pointerup`.
        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 80.5,
          bubbles: true,
          movementX: 0,
          movementY: 0.5,
          timeStamp: trailingTime,
        });

        await flushMicrotasks();

        firePointer.up(element, {
          pointerId: 1,
          clientX: 0,
          clientY: 80.5,
          bubbles: true,
          timeStamp: releaseTime,
        });

        await flushMicrotasks();

        // Keep the last moving sample (20px / 8ms), unless it is older than 80ms.
        const details = onRelease.mock.calls[0]?.[0];
        expect(details?.releaseVelocityY).toBeCloseTo(expectedVelocity, 4);
        expect(details?.releaseVelocityX).toBeCloseTo(0, 2);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it.each([
    {
      name: '60 Hz input',
      moves: [
        [1016, 14.4],
        [1032, 28.8],
        [1048, 43.2],
        [1064, 57.6],
      ],
      release: [1080, 57.6],
      expected: 0.9,
    },
    {
      name: '120 Hz input',
      moves: [
        [1008, 7.2],
        [1016, 14.4],
        [1024, 21.6],
        [1032, 28.8],
      ],
      release: [1040, 28.8],
      expected: 0.9,
    },
    {
      name: 'a slower final step',
      moves: [
        [1008, 10],
        [1016, 20],
        [1024, 30],
        [1032, 31],
      ],
      release: [1040, 31],
      expected: 0.125,
    },
    {
      name: 'a flick after a pause',
      moves: [
        [1008, 10],
        [1016, 20],
        [1216, 30],
        [1224, 40],
      ],
      release: [1232, 40],
      expected: 1.25,
    },
    {
      // 8px over 2ms is floored to 4ms.
      name: 'near-simultaneous samples',
      moves: [
        [1008, 10],
        [1010, 18],
      ],
      release: [1018, 18],
      expected: 2,
    },
  ])(
    'measures release velocity from the latest movement ($name)',
    async ({ moves, release, expected }) => {
      const onRelease = vi.fn();

      function SwipeBoxLatestMovement() {
        const ref = React.useRef<HTMLDivElement>(null);
        const swipe = useSwipeDismiss({
          enabled: true,
          directions: ['down'],
          elementRef: ref,
          movementCssVars: { x: '--x', y: '--y' },
          onRelease,
        });

        return (
          <div
            data-testid="release-velocity-latest-movement"
            ref={ref}
            style={swipe.getDragStyles()}
            {...swipe.pointerProps}
          />
        );
      }

      vi.useFakeTimers();
      try {
        await render(<SwipeBoxLatestMovement />);
        const element = screen.getByTestId('release-velocity-latest-movement');

        firePointer.down(element, {
          button: 0,
          buttons: 1,
          pointerId: 1,
          clientX: 0,
          clientY: 0,
          bubbles: true,
          pointerType: 'mouse',
          movementX: 0,
          movementY: 0,
          timeStamp: 1000,
        });

        await flushMicrotasks();

        let lastY = 0;
        for (const [timeStamp, clientY] of moves) {
          firePointer.move(element, {
            pointerId: 1,
            buttons: 1,
            clientX: 0,
            clientY,
            bubbles: true,
            movementX: 0,
            movementY: clientY - lastY,
            timeStamp,
          });
          lastY = clientY;
          // eslint-disable-next-line no-await-in-loop
          await flushMicrotasks();
        }

        firePointer.up(element, {
          pointerId: 1,
          clientX: 0,
          clientY: release[1],
          bubbles: true,
          timeStamp: release[0],
        });

        await flushMicrotasks();

        const details = onRelease.mock.calls[0]?.[0];
        expect(details?.releaseVelocityY).toBeCloseTo(expected, 4);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('keeps release velocity when moves arrive sparsely', async () => {
    const onRelease = vi.fn();

    function SwipeBoxSparseSamples() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-sparse"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxSparseSamples />);
      const element = screen.getByTestId('release-velocity-sparse');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
        movementX: 0,
        movementY: 20,
        timeStamp: 1060,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 200,
        bubbles: true,
        movementX: 0,
        movementY: 180,
        timeStamp: 1120,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 200.5,
        bubbles: true,
        movementX: 0,
        movementY: 0.5,
        timeStamp: 1128,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 200.5,
        bubbles: true,
        timeStamp: 1136,
      });

      await flushMicrotasks();

      // Keep the last moving sample: 180px over 60ms.
      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.releaseVelocityY).toBeCloseTo(3, 4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('measures release velocity from the first move rather than the press', async () => {
    const onRelease = vi.fn();

    function SwipeBoxHeldPress() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-held-press"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxHeldPress />);
      const element = screen.getByTestId('release-velocity-held-press');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      // The first move arrives 200ms after the press and re-anchors the drag origin.
      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 5,
        bubbles: true,
        movementX: 0,
        movementY: 5,
        timeStamp: 1200,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 15,
        bubbles: true,
        movementX: 0,
        movementY: 10,
        timeStamp: 1208,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 15,
        bubbles: true,
        timeStamp: 1216,
      });

      await flushMicrotasks();

      // 10px over 8ms. Measuring from the press would report 0.05.
      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.releaseVelocityY).toBeCloseTo(1.25, 4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('decays release velocity while the pointer stays pinned', async () => {
    const onRelease = vi.fn();

    function SwipeBoxPinned() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-pinned"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxPinned />);
      const element = screen.getByTestId('release-velocity-pinned');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
        movementX: 0,
        movementY: 20,
        timeStamp: 1016,
      });

      await flushMicrotasks();

      // An off-screen mouse keeps emitting moves at the pinned coordinates.
      for (const timeStamp of [1032, 1048, 1064]) {
        firePointer.move(element, {
          pointerId: 1,
          buttons: 1,
          clientX: 0,
          clientY: 20,
          bubbles: true,
          movementX: 0,
          movementY: 0,
          timeStamp,
        });

        // eslint-disable-next-line no-await-in-loop
        await flushMicrotasks();
      }

      firePointer.up(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 20,
        bubbles: true,
        timeStamp: 1072,
      });

      await flushMicrotasks();

      // Repeated stationary samples clear the velocity from the last movement.
      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.releaseVelocityY).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not report a previous gesture velocity for a release without movement', async () => {
    const onRelease = vi.fn();

    function SwipeBoxStaleVelocity() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-stale"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxStaleVelocity />);
      const element = screen.getByTestId('release-velocity-stale');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 40,
        bubbles: true,
        movementX: 0,
        movementY: 40,
        timeStamp: 1008,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 120,
        bubbles: true,
        movementX: 0,
        movementY: 80,
        timeStamp: 1016,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 0,
        clientY: 120,
        bubbles: true,
        timeStamp: 1024,
      });

      await flushMicrotasks();

      expect(onRelease.mock.calls[0]?.[0]?.releaseVelocityY).toBeGreaterThan(1);

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 2,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 5000,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 2,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        timeStamp: 5016,
      });

      await flushMicrotasks();

      const secondRelease = onRelease.mock.calls[1]?.[0];
      expect(secondRelease?.releaseVelocityY).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clamps short swipe durations when computing velocity', async () => {
    const onRelease = vi.fn();

    function SwipeBoxReleaseVelocity() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipe = useSwipeDismiss({
        enabled: true,
        directions: ['right'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onRelease,
      });

      return (
        <div
          data-testid="release-velocity-short"
          ref={ref}
          style={swipe.getDragStyles()}
          {...swipe.pointerProps}
        />
      );
    }

    vi.useFakeTimers();
    try {
      await render(<SwipeBoxReleaseVelocity />);
      const element = screen.getByTestId('release-velocity-short');

      firePointer.down(element, {
        button: 0,
        buttons: 1,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        pointerType: 'mouse',
        movementX: 0,
        movementY: 0,
        timeStamp: 1000,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 0,
        clientY: 0,
        bubbles: true,
        movementX: 0,
        movementY: 0,
        timeStamp: 1005,
      });

      await flushMicrotasks();

      firePointer.move(element, {
        pointerId: 1,
        buttons: 1,
        clientX: 30,
        clientY: 0,
        bubbles: true,
        movementX: 30,
        movementY: 0,
        timeStamp: 1010,
      });

      await flushMicrotasks();

      firePointer.up(element, {
        pointerId: 1,
        clientX: 30,
        clientY: 0,
        bubbles: true,
        timeStamp: 1015,
      });

      await flushMicrotasks();

      const details = onRelease.mock.calls[0]?.[0];
      expect(details?.velocityX).toBeCloseTo(0.6, 2);
      expect(details?.velocityY).toBeCloseTo(0, 2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores pointer interactions that were default prevented', async () => {
    const onSwipeStart = vi.fn();

    function SwipeBoxWithPreventedChild() {
      const ref = React.useRef<HTMLDivElement>(null);
      const swipeDismiss = useSwipeDismiss({
        enabled: true,
        directions: ['down'],
        elementRef: ref,
        movementCssVars: { x: '--x', y: '--y' },
        onSwipeStart,
      });

      return (
        <div
          data-testid="root"
          ref={ref}
          style={swipeDismiss.getDragStyles()}
          {...swipeDismiss.pointerProps}
        >
          <div data-testid="child" onPointerDown={(event) => event.preventDefault()} />
        </div>
      );
    }

    await render(<SwipeBoxWithPreventedChild />);

    const root = screen.getByTestId('root');
    const child = screen.getByTestId('child');

    fireEvent.pointerDown(child, {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientX: 0,
      clientY: 100,
      bubbles: true,
      pointerType: 'mouse',
      movementX: 0,
      movementY: 0,
    });

    await flushMicrotasks();

    fireEvent.pointerMove(child, {
      pointerId: 1,
      buttons: 1,
      clientX: 0,
      clientY: 150,
      bubbles: true,
      movementX: 0,
      movementY: 50,
    });

    await flushMicrotasks();

    expect(onSwipeStart).not.toHaveBeenCalled();
    expect(root.style.getPropertyValue('--y')).toBe('0px');
  });
});
