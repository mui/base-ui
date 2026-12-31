import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { expect, vi, describe, it, beforeEach, afterEach, onTestFinished } from 'vitest';
import type { CDPSession } from '@vitest/browser-playwright';
import { platform } from '@base-ui/utils/platform';
import { ownerDocument } from '@base-ui/utils/owner';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  createRenderer,
  isJSDOM,
  describeConformance,
  resetBrowserPointer,
  waitSingleFrame,
} from '#test-utils';
import {
  act,
  fireEvent,
  flushMicrotasks,
  reactMajor,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { SCROLL_TIMEOUT } from '../constants';

describe('<ScrollArea.Viewport />', () => {
  const { render } = createRenderer();

  describeConformance(<ScrollArea.Viewport />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<ScrollArea.Root>{node}</ScrollArea.Root>);
    },
  }));

  it('tolerates a custom render that drops the viewport ref when the content resizes', async () => {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });

    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport render={({ ref, ...props }) => <div {...props} />}>
          <ScrollArea.Content />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );

    expect(callbacks.length).toBeGreaterThan(0);
    expect(() => callbacks.forEach((callback) => callback())).not.toThrow();
  });

  // Properties register once per module instance. Only jsdom can load a fresh instance:
  // `vi.resetModules` doesn't reload modules in browser mode. React 17 has no insertion effects.
  it.skipIf(!isJSDOM || reactMajor < 18)(
    'registers its CSS properties before layout effects in the same commit run',
    async () => {
      const registerProperty = vi.fn();
      vi.stubGlobal('CSS', { registerProperty });
      onTestFinished(() => {
        vi.unstubAllGlobals();
      });

      vi.resetModules();
      const { ScrollArea: FreshScrollArea } = await import('@base-ui/react/scroll-area');

      let registeredBeforeLayoutEffects: number | undefined;
      function LayoutEffectReader() {
        React.useLayoutEffect(() => {
          // Strict Mode replays layout effects after the whole tree has mounted.
          registeredBeforeLayoutEffects ??= registerProperty.mock.calls.length;
        }, []);
        return null;
      }

      await render(
        <React.Fragment>
          <LayoutEffectReader />
          <FreshScrollArea.Root>
            <FreshScrollArea.Viewport />
          </FreshScrollArea.Root>
        </React.Fragment>,
      );

      expect(registeredBeforeLayoutEffects).toBe(4);
    },
  );

  it('only hides scrollbars with ::-webkit-scrollbar where scrollbar-width is unsupported', async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport data-testid="viewport" />
      </ScrollArea.Root>,
    );

    const gatedRule =
      '@supports not (scrollbar-width:none){.base-ui-disable-scrollbar::-webkit-scrollbar{display:none}}';
    const styles = Array.from(
      document.querySelectorAll('style'),
      (element) => element.textContent,
    ).join('');

    expect(screen.getByTestId('viewport')).toHaveClass('base-ui-disable-scrollbar');
    expect(styles).toContain(`.base-ui-disable-scrollbar{scrollbar-width:none}${gatedRule}`);
    expect(styles.split(gatedRule).join('')).not.toContain('::-webkit-scrollbar');
  });

  it('does not use a presentational role on the focusable viewport', async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport tabIndex={0} data-testid="viewport" />
      </ScrollArea.Root>,
    );

    const viewport = screen.getByTestId('viewport');

    expect(viewport).not.toHaveAttribute('role', 'presentation');
    expect(viewport).toHaveAttribute('tabindex', '0');
  });

  it('handles a user scroll callback unmounting the viewport', async () => {
    function App() {
      const [mounted, setMounted] = React.useState(true);

      return (
        <ScrollArea.Root>
          {mounted && (
            <ScrollArea.Viewport
              data-testid="viewport"
              onScroll={() => {
                ReactDOM.flushSync(() => setMounted(false));
              }}
            />
          )}
        </ScrollArea.Root>
      );
    }

    await render(<App />);

    expect(() => fireEvent.scroll(screen.getByTestId('viewport'))).not.toThrow();
    expect(screen.queryByTestId('viewport')).toBe(null);
  });

  describe.skipIf(isJSDOM)('without the Web Animations API', () => {
    const { render: renderWithClock, clock } = createRenderer();

    clock.withFakeTimers();

    it('does not throw after mount', async () => {
      await renderWithClock(
        <ScrollArea.Root>
          <ScrollArea.Viewport
            ref={(node) => {
              if (node) {
                Object.defineProperties(node, {
                  getAnimations: { configurable: true, value: undefined },
                });
              }
            }}
          />
        </ScrollArea.Root>,
      );

      expect(() => clock.runToLast()).not.toThrow();
    });
  });

  describe.skipIf(isJSDOM)('subtree animations', () => {
    afterEach(() => vi.restoreAllMocks());

    it.skipIf(!platform.engine.blink)(
      'releases a completed animation target while another animation is paused',
      async () => {
        const { cdp } = await import('vitest/browser');
        const session = cdp() as CDPSession;
        let targetRef: WeakRef<HTMLDivElement> | undefined;
        let animationsRead = false;

        await render(
          <ScrollArea.Root>
            <ScrollArea.Viewport
              data-testid="viewport"
              ref={(node) => {
                if (!node || node.firstElementChild) {
                  return;
                }

                const target = ownerDocument(node).createElement('div');
                const pausedTarget = ownerDocument(node).createElement('div');
                node.append(target, pausedTarget);
                targetRef = new WeakRef(target);

                for (const element of [target, pausedTarget]) {
                  element
                    .animate({ opacity: [0, 1] }, { duration: 1000, fill: 'forwards' })
                    .pause();
                }

                // A spy would retain the Animation objects in its recorded results.
                const getAnimations = node.getAnimations.bind(node);
                node.getAnimations = (options) => {
                  animationsRead = true;
                  return getAnimations(options);
                };
              }}
            />
          </ScrollArea.Root>,
        );

        await waitFor(() => expect(animationsRead).toBe(true));

        const viewport = screen.getByTestId('viewport');
        viewport.firstElementChild!.getAnimations()[0].finish();
        await act(async () => {
          await flushMicrotasks();
        });
        viewport.firstElementChild!.remove();
        await waitSingleFrame();

        await session.send('HeapProfiler.collectGarbage');

        expect(targetRef!.deref()).toBeUndefined();
        expect(viewport.firstElementChild!.getAnimations()[0].playState).toBe('paused');
      },
    );

    it.each([
      ['no infinite animation', undefined],
      ['infinite iterations', { iterations: Infinity }],
      ['infinite duration', { duration: Infinity, iterations: 1 }],
    ] as const)(
      'recomputes overflow after a subtree animation finishes with %s',
      async (_description, infiniteTiming) => {
        vi.spyOn(ResizeObserver.prototype, 'observe').mockImplementation(() => {});
        let scrollWidth = 100;
        let resolveAnimation: () => void = () => {};
        const finished = new Promise<void>((resolve) => {
          resolveAnimation = resolve;
        });
        const getAnimations = vi.fn(
          () =>
            [
              { finished },
              ...(infiniteTiming
                ? [
                    {
                      finished: new Promise<void>(() => {}),
                      effect: { getTiming: () => infiniteTiming },
                    },
                  ]
                : []),
            ] as unknown as Animation[],
        );

        await render(
          <ScrollArea.Root data-testid="root">
            <ScrollArea.Viewport
              ref={(node) => {
                if (node) {
                  Object.defineProperties(node, {
                    clientHeight: { configurable: true, value: 100 },
                    clientWidth: { configurable: true, value: 100 },
                    scrollHeight: { configurable: true, value: 100 },
                    scrollWidth: { configurable: true, get: () => scrollWidth },
                    getAnimations: { configurable: true, value: getAnimations },
                  });
                }
              }}
            />
            <ScrollArea.Scrollbar orientation="horizontal" keepMounted>
              <ScrollArea.Thumb />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>,
        );

        const root = screen.getByTestId('root');
        await waitFor(() => expect(getAnimations).toHaveBeenCalled());
        expect(root).not.toHaveAttribute('data-has-overflow-x');

        scrollWidth = 1000;
        await act(async () => {
          resolveAnimation();
          await finished;
        });

        await waitFor(() => expect(root).toHaveAttribute('data-has-overflow-x'));
      },
    );

    it('ignores an animation finishing after its viewport unmounts', async () => {
      let resolveAnimation: () => void = () => {};
      const finished = new Promise<void>((resolve) => {
        resolveAnimation = resolve;
      });
      const getAnimations = vi.fn(() => [{ finished }] as unknown as Animation[]);

      function App() {
        const [mounted, setMounted] = React.useState(true);

        return (
          <React.Fragment>
            <button type="button" onClick={() => setMounted(false)}>
              unmount
            </button>
            <ScrollArea.Root>
              {mounted && (
                <ScrollArea.Viewport
                  data-testid="viewport"
                  ref={(node) => {
                    if (node) {
                      Object.defineProperty(node, 'getAnimations', {
                        configurable: true,
                        value: getAnimations,
                      });
                    }
                  }}
                />
              )}
            </ScrollArea.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      await waitFor(() => expect(getAnimations).toHaveBeenCalled());

      await user.click(screen.getByRole('button', { name: 'unmount' }));
      expect(screen.queryByTestId('viewport')).toBe(null);

      await act(async () => {
        resolveAnimation();
        await finished;
      });
    });
  });

  describe('data-scrolling attribute', () => {
    const { render: renderWithClock, clock } = createRenderer();

    // A pointer resting over the viewport counts as user interaction.
    beforeEach(resetBrowserPointer);

    clock.withFakeTimers();

    it('adds [data-scrolling] attribute when viewport is scrolled', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      expect(viewport).not.toHaveAttribute('data-scrolling');

      fireEvent.pointerEnter(viewport);
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).toHaveAttribute('data-scrolling', '');

      await clock.tickAsync(SCROLL_TIMEOUT);

      expect(viewport).not.toHaveAttribute('data-scrolling');

      // Test horizontal scrolling
      fireEvent.pointerEnter(viewport);
      fireEvent.scroll(viewport, { target: { scrollLeft: 1 } });

      expect(viewport).toHaveAttribute('data-scrolling', '');

      await clock.tickAsync(SCROLL_TIMEOUT);

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });

    it('ignores data-scrolling during programmatic scroll', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport
            data-testid="viewport"
            style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
          >
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      // No user interaction before the scroll event, as with `scrollTo()`.
      // `pointer-events: none` isolates this from the browser's real pointer.
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });

    it('adds [data-scrolling] in touch modality even when the gesture delivers no events', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      // The initial touch is delivered normally and establishes touch modality.
      fireEvent.pointerDown(viewport, { pointerType: 'touch' });

      // A touch that catches an in-flight momentum scroll or rubber-band
      // bounce is consumed natively by WebKit: no touch/pointer events fire
      // for the whole gesture, only scroll events after an arbitrary pause.
      await clock.tickAsync(200);
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).toHaveAttribute('data-scrolling', '');

      await clock.tickAsync(SCROLL_TIMEOUT);

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });

    it('keeps ignoring programmatic scrolls in mouse modality', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport
            data-testid="viewport"
            style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
          >
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      fireEvent.pointerDown(viewport, { pointerType: 'mouse' });

      await clock.tickAsync(200);
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });

    it('restores programmatic scroll suppression after modality flips back to mouse', async () => {
      await renderWithClock(
        <ScrollArea.Root data-testid="root" style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const root = screen.getByTestId('root');
      const viewport = screen.getByTestId('viewport');

      fireEvent.pointerDown(viewport, { pointerType: 'touch' });
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).toHaveAttribute('data-scrolling', '');

      await clock.tickAsync(SCROLL_TIMEOUT);

      expect(viewport).not.toHaveAttribute('data-scrolling');

      // A mouse pointermove on the root (not the viewport, whose own
      // handlers mark user interaction) switches back to mouse modality.
      fireEvent.pointerMove(root, { pointerType: 'mouse' });
      fireEvent.scroll(viewport, { target: { scrollTop: 2 } });

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });

    it('removes [data-scrolling] after timeout', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      // Start scrolling
      fireEvent.pointerEnter(viewport);
      fireEvent.scroll(viewport, { target: { scrollTop: 1 } });

      expect(viewport).toHaveAttribute('data-scrolling', '');

      // Wait less than timeout - should still be scrolling
      await clock.tickAsync(SCROLL_TIMEOUT - 1);

      expect(viewport).toHaveAttribute('data-scrolling', '');

      // Wait for remaining timeout
      await clock.tickAsync(1);

      expect(viewport).not.toHaveAttribute('data-scrolling');
    });
  });

  describe.skipIf(isJSDOM)('overflow data attributes (viewport)', () => {
    const VIEWPORT_SIZE = 200;
    const SCROLLABLE_CONTENT_SIZE = 1000;

    it('applies data attributes on viewport', async () => {
      await render(
        <ScrollArea.Root style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: SCROLLABLE_CONTENT_SIZE, height: SCROLLABLE_CONTENT_SIZE }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      await waitFor(() => {
        expect({
          hasOverflowX: viewport.hasAttribute('data-has-overflow-x'),
          hasOverflowY: viewport.hasAttribute('data-has-overflow-y'),
          overflowXStart: viewport.hasAttribute('data-overflow-x-start'),
          overflowXEnd: viewport.hasAttribute('data-overflow-x-end'),
          overflowYStart: viewport.hasAttribute('data-overflow-y-start'),
          overflowYEnd: viewport.hasAttribute('data-overflow-y-end'),
        }).toEqual({
          hasOverflowX: true,
          hasOverflowY: true,
          overflowXStart: false,
          overflowXEnd: true,
          overflowYStart: false,
          overflowYEnd: true,
        });
      });
    });
  });

  describe.skipIf(isJSDOM)('viewport hidden at mount', () => {
    it('reads no viewport layout inside a content-visibility: hidden parent and measures once it is revealed', async () => {
      // Reading layout inside a skipped subtree forces the browser to lay it out.
      const scrollHeightGetter = vi.spyOn(Element.prototype, 'scrollHeight', 'get');
      const clientHeightGetter = vi.spyOn(Element.prototype, 'clientHeight', 'get');

      await render(
        <div data-testid="container" style={{ contentVisibility: 'hidden' }}>
          <ScrollArea.Root style={{ width: 200, height: 200 }}>
            <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
              <ScrollArea.Content>
                <div style={{ height: 1000 }} />
              </ScrollArea.Content>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar data-testid="scrollbar">
              <ScrollArea.Thumb />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </div>,
      );
      await waitSingleFrame();

      const viewport = screen.getByTestId('viewport');
      const viewportReads = () =>
        [...scrollHeightGetter.mock.contexts, ...clientHeightGetter.mock.contexts].filter(
          (element) => element === viewport,
        ).length;

      expect(viewportReads()).toBe(0);
      expect(viewport).not.toHaveAttribute('data-has-overflow-y');
      expect(screen.queryByTestId('scrollbar')).toBe(null);

      screen.getByTestId('container').style.contentVisibility = 'visible';

      await waitFor(() => {
        expect(viewport).toHaveAttribute('data-has-overflow-y');
      });
      expect(viewportReads()).toBeGreaterThan(0);
      expect(screen.getByTestId('scrollbar')).toBeVisible();
    });
  });

  // Only Safari reports an out-of-range `scrollTop`/`scrollLeft` while rubber-banding, and the
  // browser clamps the property on assignment, so the getter is mocked to emulate it against
  // real layout.
  describe.skipIf(isJSDOM)('overscroll feedback', () => {
    const VIEWPORT_SIZE = 200;
    const CONTENT_SIZE = 1000;
    const MAX_SCROLL = CONTENT_SIZE - VIEWPORT_SIZE;

    async function renderScrollArea(
      orientation: 'vertical' | 'horizontal',
      textDirection: 'ltr' | 'rtl' = 'ltr',
    ) {
      await render(
        <DirectionProvider direction={textDirection}>
          <ScrollArea.Root
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE, direction: textDirection }}
          >
            <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
              <div
                style={{
                  width: orientation === 'horizontal' ? CONTENT_SIZE : '100%',
                  height: orientation === 'vertical' ? CONTENT_SIZE : '100%',
                }}
              />
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar orientation={orientation} data-testid="scrollbar" keepMounted>
              <ScrollArea.Thumb data-testid="thumb" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </DirectionProvider>,
      );

      const viewport = screen.getByTestId('viewport') as HTMLDivElement;
      const scrollbar = screen.getByTestId('scrollbar');
      const thumb = screen.getByTestId('thumb');
      const axis = orientation === 'vertical' ? 'height' : 'width';
      await waitFor(() => expect(thumb.getBoundingClientRect()[axis]).toBeGreaterThan(0));

      return { viewport, scrollbar, thumb };
    }

    function overscroll(viewport: HTMLDivElement, prop: 'scrollTop' | 'scrollLeft', value: number) {
      Object.defineProperty(viewport, prop, { configurable: true, get: () => value });
      fireEvent.scroll(viewport);
    }

    it('shrinks and pins the thumb to the start edge while overscrolling past the top', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('vertical');

      const restingHeight = thumb.getBoundingClientRect().height;

      overscroll(viewport, 'scrollTop', -50);

      // Shrinks, but damped by the content length rather than subtracting the raw pixels
      // (a 1:1 subtraction of 50px would collapse this thumb to its minimum size).
      await waitFor(() => expect(thumb.getBoundingClientRect().height).toBeLessThan(restingHeight));
      expect(thumb.getBoundingClientRect().height).toBeGreaterThan(restingHeight * 0.9);
      // Pinned to the top edge of the track.
      expect(thumb.getBoundingClientRect().top).toBeCloseTo(
        scrollbar.getBoundingClientRect().top,
        0,
      );
    });

    it('shrinks and pins the thumb to the end edge while overscrolling past the bottom', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('vertical');

      const restingHeight = thumb.getBoundingClientRect().height;

      overscroll(viewport, 'scrollTop', MAX_SCROLL + 50);

      await waitFor(() => expect(thumb.getBoundingClientRect().height).toBeLessThan(restingHeight));
      expect(thumb.getBoundingClientRect().height).toBeGreaterThan(restingHeight * 0.9);
      // Pinned to the bottom edge of the track.
      expect(thumb.getBoundingClientRect().bottom).toBeCloseTo(
        scrollbar.getBoundingClientRect().bottom,
        0,
      );
    });

    it('restores the resting thumb size once the viewport settles back into range', async () => {
      const { viewport, thumb } = await renderScrollArea('vertical');

      const restingHeight = thumb.getBoundingClientRect().height;

      overscroll(viewport, 'scrollTop', -50);
      await waitFor(() => expect(thumb.getBoundingClientRect().height).toBeLessThan(restingHeight));

      overscroll(viewport, 'scrollTop', 100);
      await waitFor(() =>
        expect(thumb.getBoundingClientRect().height).toBeCloseTo(restingHeight, 0),
      );
    });

    it('shrinks and pins the horizontal thumb to the inline start while overscrolling (LTR)', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('horizontal');

      const restingWidth = thumb.getBoundingClientRect().width;

      overscroll(viewport, 'scrollLeft', -50);

      await waitFor(() => expect(thumb.getBoundingClientRect().width).toBeLessThan(restingWidth));
      expect(thumb.getBoundingClientRect().width).toBeGreaterThan(restingWidth * 0.9);
      // Inline start is the left edge in LTR.
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        scrollbar.getBoundingClientRect().left,
        0,
      );
    });

    it('shrinks and pins the horizontal thumb to the inline end while overscrolling (LTR)', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('horizontal');

      const restingWidth = thumb.getBoundingClientRect().width;

      overscroll(viewport, 'scrollLeft', MAX_SCROLL + 50);

      await waitFor(() => expect(thumb.getBoundingClientRect().width).toBeLessThan(restingWidth));
      expect(thumb.getBoundingClientRect().width).toBeGreaterThan(restingWidth * 0.9);
      // Inline end is the right edge in LTR.
      expect(thumb.getBoundingClientRect().right).toBeCloseTo(
        scrollbar.getBoundingClientRect().right,
        0,
      );
    });

    it('shrinks and pins the horizontal thumb to the inline start while overscrolling (RTL)', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('horizontal', 'rtl');

      const restingWidth = thumb.getBoundingClientRect().width;

      // RTL scrolls from 0 toward `-MAX_SCROLL`; overscrolling the inline start goes positive.
      overscroll(viewport, 'scrollLeft', 50);

      await waitFor(() => expect(thumb.getBoundingClientRect().width).toBeLessThan(restingWidth));
      expect(thumb.getBoundingClientRect().width).toBeGreaterThan(restingWidth * 0.9);
      // Inline start is the right edge in RTL.
      expect(thumb.getBoundingClientRect().right).toBeCloseTo(
        scrollbar.getBoundingClientRect().right,
        0,
      );
    });

    it('shrinks and pins the horizontal thumb to the inline end while overscrolling (RTL)', async () => {
      const { viewport, scrollbar, thumb } = await renderScrollArea('horizontal', 'rtl');

      const restingWidth = thumb.getBoundingClientRect().width;

      // RTL overscroll past the inline end goes beyond `-MAX_SCROLL`.
      overscroll(viewport, 'scrollLeft', -(MAX_SCROLL + 50));

      await waitFor(() => expect(thumb.getBoundingClientRect().width).toBeLessThan(restingWidth));
      expect(thumb.getBoundingClientRect().width).toBeGreaterThan(restingWidth * 0.9);
      // Inline end is the left edge in RTL.
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        scrollbar.getBoundingClientRect().left,
        0,
      );
    });
  });

  it('throws a descriptive error when rendered outside <ScrollArea.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<ScrollArea.Viewport />)).rejects.toThrow(
        'ScrollAreaRootContext is missing. ScrollArea parts must be placed within <ScrollArea.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
