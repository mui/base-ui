import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { expect, vi, describe, it } from 'vitest';
import type { CDPSession } from '@vitest/browser-playwright';
import { platform } from '@base-ui/utils/platform';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { DirectionProvider } from '../../direction-provider/DirectionProvider';
import { SCROLL_TIMEOUT } from '../constants';

describe('<ScrollArea.Thumb />', () => {
  const { render } = createRenderer();

  describeConformance(<ScrollArea.Thumb />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <ScrollArea.Root>
          <ScrollArea.Scrollbar keepMounted>{node}</ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <ScrollArea.Scrollbar>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <ScrollArea.Root>
            <ScrollArea.Thumb />
          </ScrollArea.Root>,
        ),
      ).rejects.toThrow(
        'Base UI: ScrollAreaScrollbarContext is missing. ScrollAreaScrollbar parts must be placed within <ScrollArea.Scrollbar>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('handles a thumb gesture when no viewport is mounted', async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Scrollbar keepMounted>
          <ScrollArea.Thumb data-testid="thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>,
    );

    const thumb = screen.getByTestId('thumb');
    Object.defineProperties(thumb, {
      setPointerCapture: {
        configurable: true,
        value: () => {},
      },
      hasPointerCapture: {
        configurable: true,
        value: () => false,
      },
    });

    fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(thumb, { clientY: 20, pointerId: 1, buttons: 1 });

    // Without a viewport there is nothing to scroll, so the drag never consumes the move.
    expect(thumb).not.toHaveAttribute('data-scrolling');
    expect(thumb.style.transform).toBe('');

    fireEvent.pointerUp(thumb, { pointerId: 1 });
    expect(thumb).not.toHaveAttribute('data-scrolling');
  });

  it('handles the scrollbar unmounting from a user pointer-move callback', async () => {
    function App() {
      const [mounted, setMounted] = React.useState(true);

      return (
        <ScrollArea.Root>
          <ScrollArea.Viewport data-testid="viewport" />
          {mounted && (
            <ScrollArea.Scrollbar keepMounted data-testid="scrollbar">
              <ScrollArea.Thumb
                data-testid="thumb"
                onPointerMove={() => {
                  ReactDOM.flushSync(() => setMounted(false));
                }}
              />
            </ScrollArea.Scrollbar>
          )}
        </ScrollArea.Root>
      );
    }

    await render(<App />);

    const viewport = screen.getByTestId('viewport');
    const thumb = screen.getByTestId('thumb');
    Object.defineProperty(thumb, 'setPointerCapture', {
      configurable: true,
      value: () => {},
    });

    fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
    expect(() =>
      fireEvent.pointerMove(thumb, { clientY: 20, pointerId: 1, buttons: 1 }),
    ).not.toThrow();

    expect(screen.queryByTestId('scrollbar')).toBe(null);
    expect(viewport.scrollTop).toBe(0);
  });

  it('handles the viewport unmounting from a user pointer-up callback', async () => {
    function App() {
      const [mounted, setMounted] = React.useState(true);

      return (
        <ScrollArea.Root>
          {mounted && (
            <ScrollArea.Viewport data-testid="viewport" style={{ scrollSnapType: 'y mandatory' }} />
          )}
          <ScrollArea.Scrollbar keepMounted>
            <ScrollArea.Thumb
              data-testid="thumb"
              onPointerUp={() => {
                ReactDOM.flushSync(() => setMounted(false));
              }}
            />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      );
    }

    await render(<App />);

    const viewport = screen.getByTestId('viewport');
    const thumb = screen.getByTestId('thumb');
    Object.defineProperties(thumb, {
      setPointerCapture: {
        configurable: true,
        value: () => {},
      },
      hasPointerCapture: {
        configurable: true,
        value: () => false,
      },
    });

    fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
    expect(viewport.style.scrollSnapType).toBe('none');

    expect(() => fireEvent.pointerUp(thumb, { pointerId: 1 })).not.toThrow();
    expect(screen.queryByTestId('viewport')).toBe(null);
  });

  describe.skipIf(isJSDOM)('horizontal dragging', () => {
    async function renderHorizontal(direction: 'ltr' | 'rtl') {
      const { user } = await render(
        <DirectionProvider direction={direction}>
          <ScrollArea.Root style={{ width: 200, height: 200, direction }}>
            <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
              <div style={{ width: 1000, height: 200 }} />
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar
              orientation="horizontal"
              data-testid="scrollbar"
              keepMounted
              style={{ display: 'flex', width: 200, height: 10 }}
            >
              <ScrollArea.Thumb data-testid="thumb" />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </DirectionProvider>,
      );

      const viewport = screen.getByTestId('viewport');
      const scrollbar = screen.getByTestId('scrollbar');
      const thumb = screen.getByTestId('thumb');
      await waitFor(() => expect(thumb.offsetWidth).toBeGreaterThan(0));

      return { scrollbar, thumb, user, viewport };
    }

    it('updates LTR scroll position and pointer capture state', async () => {
      const { scrollbar, thumb, user, viewport } = await renderHorizontal('ltr');
      const setPointerCapture = vi.spyOn(thumb, 'setPointerCapture').mockImplementation(() => {});
      vi.spyOn(thumb, 'hasPointerCapture').mockReturnValue(true);
      const releasePointerCapture = vi
        .spyOn(thumb, 'releasePointerCapture')
        .mockImplementation(() => {});
      const rect = thumb.getBoundingClientRect();

      await user.pointer({
        target: thumb,
        coords: { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 },
        keys: '[MouseLeft>]',
      });
      await user.pointer({
        target: thumb,
        coords: { clientX: rect.left + rect.width / 2 + 20, clientY: rect.top + rect.height / 2 },
      });

      expect(setPointerCapture).toHaveBeenCalledTimes(1);
      expect(viewport.scrollLeft).toBeGreaterThan(0);
      expect(scrollbar).toHaveAttribute('data-scrolling');

      await user.pointer({ keys: '[/MouseLeft]' });

      expect(releasePointerCapture).toHaveBeenCalled();
    });

    it('uses the negative RTL range and clears scrolling on pointer cancel', async () => {
      const { scrollbar, thumb, user, viewport } = await renderHorizontal('rtl');
      const rect = thumb.getBoundingClientRect();

      await user.pointer({
        target: thumb,
        coords: { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 },
        keys: '[MouseLeft>]',
      });
      await user.pointer({
        target: thumb,
        coords: { clientX: rect.left + rect.width / 2 - 20, clientY: rect.top + rect.height / 2 },
      });

      expect(viewport.scrollLeft).toBeLessThan(0);
      expect(scrollbar).toHaveAttribute('data-scrolling');
      expect(() => fireEvent.pointerCancel(thumb, { pointerId: 1 })).not.toThrow();
      await waitFor(() => expect(scrollbar).not.toHaveAttribute('data-scrolling'));

      await user.pointer({ keys: '[/MouseLeft]' });
    });
  });

  it('clears scrolling state on pointer cancel without releasing stale capture', async () => {
    await render(
      <ScrollArea.Root style={{ width: 200, height: 200 }}>
        <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
          <div style={{ width: 200, height: 1000 }} />
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation="vertical" data-testid="scrollbar" keepMounted>
          <ScrollArea.Thumb data-testid="thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>,
    );

    const viewport = screen.getByTestId('viewport');
    const scrollbar = screen.getByTestId('scrollbar');
    const thumb = screen.getByTestId('thumb');

    Object.defineProperties(viewport, {
      clientHeight: {
        configurable: true,
        value: 200,
      },
      scrollHeight: {
        configurable: true,
        value: 1000,
      },
      scrollTop: {
        configurable: true,
        writable: true,
        value: 0,
      },
    });

    Object.defineProperties(scrollbar, {
      offsetHeight: {
        configurable: true,
        value: 200,
      },
    });

    Object.defineProperties(thumb, {
      offsetHeight: {
        configurable: true,
        value: 40,
      },
      setPointerCapture: {
        configurable: true,
        value: () => {},
      },
      hasPointerCapture: {
        configurable: true,
        value: () => false,
      },
      releasePointerCapture: {
        configurable: true,
        value: () => {
          throw new Error('releasePointerCapture should not be called');
        },
      },
    });

    fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(thumb, { clientY: 20, pointerId: 1, buttons: 1 });

    await waitFor(() => expect(scrollbar).toHaveAttribute('data-scrolling'));

    expect(() => fireEvent.pointerCancel(thumb, { pointerId: 1 })).not.toThrow();

    await waitFor(() => expect(scrollbar).not.toHaveAttribute('data-scrolling'));
  });

  it.skipIf(isJSDOM)(
    'ends a drag whose release was missed instead of scrolling on hover',
    async () => {
      await render(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport
            data-testid="viewport"
            style={{ width: '100%', height: '100%', scrollSnapType: 'y mandatory' }}
          >
            <div style={{ width: 200, height: 1000 }} />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="vertical"
            keepMounted
            style={{ width: 10, height: 200 }}
          >
            <ScrollArea.Thumb data-testid="thumb" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      await waitFor(() => expect(thumb.offsetHeight).toBeGreaterThan(0));

      // The missed-release scenario means no capture is ever in effect.
      Object.defineProperties(thumb, {
        setPointerCapture: {
          configurable: true,
          value: () => {},
        },
        hasPointerCapture: {
          configurable: true,
          value: () => false,
        },
      });

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerMove(thumb, { clientY: 20, pointerId: 1, buttons: 1 });
      expect(viewport.scrollTop).toBeGreaterThan(0);
      const scrolled = viewport.scrollTop;

      // A different pointer hovering over the thumb must not end the active drag.
      fireEvent.pointerMove(thumb, { clientY: 60, pointerId: 2, buttons: 0 });
      expect(viewport.scrollTop).toBe(scrolled);
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerMove(thumb, { clientY: 60, pointerId: 1, buttons: 1 });
      expect(viewport.scrollTop).toBeGreaterThan(scrolled);
      const continuedScroll = viewport.scrollTop;
      expect(thumb).toHaveAttribute('data-scrolling');

      // The release never arrived (e.g. pointer capture was lost mid-drag), so
      // the first buttonless move must end the drag rather than scroll. It must
      // clear the scrolling state immediately like a real release, not leave it
      // lingering until the scroll timeout fires.
      fireEvent.pointerMove(thumb, { clientY: 100, pointerId: 1, buttons: 0 });
      expect(viewport.scrollTop).toBe(continuedScroll);
      expect(viewport.style.scrollSnapType).toBe('y mandatory');
      expect(thumb).not.toHaveAttribute('data-scrolling');

      fireEvent.pointerMove(thumb, { clientY: 140, pointerId: 1, buttons: 0 });
      expect(viewport.scrollTop).toBe(continuedScroll);
    },
  );

  it('clears horizontal scrolling state on pointer cancel', async () => {
    await render(
      <ScrollArea.Root style={{ width: 200, height: 200 }}>
        <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
          <div style={{ width: 1000, height: 200 }} />
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar orientation="horizontal" data-testid="scrollbar" keepMounted>
          <ScrollArea.Thumb data-testid="thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>,
    );

    const viewport = screen.getByTestId('viewport');
    const scrollbar = screen.getByTestId('scrollbar');
    const thumb = screen.getByTestId('thumb');

    Object.defineProperties(viewport, {
      clientWidth: {
        configurable: true,
        value: 200,
      },
      scrollWidth: {
        configurable: true,
        value: 1000,
      },
      scrollLeft: {
        configurable: true,
        writable: true,
        value: 0,
      },
    });

    Object.defineProperties(scrollbar, {
      offsetWidth: {
        configurable: true,
        value: 200,
      },
    });

    Object.defineProperties(thumb, {
      offsetWidth: {
        configurable: true,
        value: 40,
      },
      setPointerCapture: {
        configurable: true,
        value: () => {},
      },
      hasPointerCapture: {
        configurable: true,
        value: () => false,
      },
      releasePointerCapture: {
        configurable: true,
        value: () => {
          throw new Error('releasePointerCapture should not be called');
        },
      },
    });

    fireEvent.pointerDown(thumb, { button: 0, clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(thumb, { clientX: 20, pointerId: 1, buttons: 1 });

    await waitFor(() => expect(scrollbar).toHaveAttribute('data-scrolling'));

    expect(() => fireEvent.pointerCancel(thumb, { pointerId: 1 })).not.toThrow();

    await waitFor(() => expect(scrollbar).not.toHaveAttribute('data-scrolling'));
  });

  describe('scroll snap', () => {
    function defineThumbPointerCapture(thumb: HTMLElement) {
      let capturedId: number | null = null;
      Object.defineProperties(thumb, {
        setPointerCapture: {
          configurable: true,
          value: (pointerId: number) => {
            capturedId = pointerId;
          },
        },
        hasPointerCapture: {
          configurable: true,
          value: (pointerId: number) => pointerId === capturedId,
        },
        releasePointerCapture: {
          configurable: true,
          value: (pointerId: number) => {
            if (pointerId === capturedId) {
              capturedId = null;
            }
          },
        },
      });
      return {
        dropCapture() {
          capturedId = null;
        },
      };
    }

    function renderWithSnap() {
      return render(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport
            data-testid="viewport"
            style={{ width: '100%', height: '100%', scrollSnapType: 'y mandatory' }}
          >
            <div style={{ width: 200, height: 1000 }} />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="vertical" keepMounted>
            <ScrollArea.Thumb data-testid="thumb" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );
    }

    it('disables viewport scroll snap while dragging and restores it on release', async () => {
      await renderWithSnap();

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      defineThumbPointerCapture(thumb);

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerUp(thumb, { pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('y mandatory');
    });

    it('restores viewport scroll snap on pointer cancel', async () => {
      await renderWithSnap();

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      defineThumbPointerCapture(thumb);

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerCancel(thumb, { pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('y mandatory');
    });

    it('ignores a second pointer while a drag is active', async () => {
      await renderWithSnap();

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      defineThumbPointerCapture(thumb);

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 2 });
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerUp(thumb, { pointerId: 2 });
      expect(viewport.style.scrollSnapType).toBe('none');

      fireEvent.pointerUp(thumb, { pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('y mandatory');
    });

    it('lets a new pointer take over when capture was silently dropped', async () => {
      await renderWithSnap();

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      const capture = defineThumbPointerCapture(thumb);

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      expect(viewport.style.scrollSnapType).toBe('none');

      // The browser dropped capture without delivering `pointerup` or
      // `pointercancel`, and the contact's id never reappears (e.g. a lost
      // touch), so a new pointer must be able to take over the latched drag.
      capture.dropCapture();

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 2 });
      fireEvent.pointerUp(thumb, { pointerId: 2 });
      expect(viewport.style.scrollSnapType).toBe('y mandatory');
    });

    it('ignores non-primary pointer presses', async () => {
      await renderWithSnap();

      const viewport = screen.getByTestId('viewport');
      const thumb = screen.getByTestId('thumb');
      const setPointerCapture = vi.fn();
      Object.defineProperty(thumb, 'setPointerCapture', {
        configurable: true,
        value: setPointerCapture,
      });

      fireEvent.pointerDown(thumb, { button: 2, clientY: 0, pointerId: 1 });

      expect(viewport.style.scrollSnapType).toBe('y mandatory');
      expect(setPointerCapture).not.toHaveBeenCalled();
    });
  });

  describe.skipIf(isJSDOM)('dragging', () => {
    async function renderVerticalScrollArea() {
      await render(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 200, height: 1000 }} />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="vertical"
            data-testid="scrollbar"
            keepMounted
            style={{ width: 10, height: 200 }}
          >
            <ScrollArea.Thumb data-testid="thumb" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const scrollbar = screen.getByTestId('scrollbar');
      const thumb = screen.getByTestId('thumb');
      await waitFor(() => expect(thumb.offsetHeight).toBeGreaterThan(0));

      return { viewport, scrollbar, thumb };
    }

    it('scrolls while the thumb is dragged and stops once it is released', async () => {
      const { viewport, thumb } = await renderVerticalScrollArea();
      Object.defineProperties(thumb, {
        setPointerCapture: { configurable: true, value: () => {} },
        hasPointerCapture: { configurable: true, value: () => false },
      });

      fireEvent.pointerDown(thumb, { button: 0, clientY: 0, pointerId: 1 });
      fireEvent.pointerMove(thumb, { clientY: 20, pointerId: 1, buttons: 1 });
      expect(viewport.scrollTop).toBeGreaterThan(0);
      const scrolled = viewport.scrollTop;

      fireEvent.pointerUp(thumb, { pointerId: 1 });
      fireEvent.pointerMove(thumb, { clientY: 80, pointerId: 1, buttons: 1 });

      expect(viewport.scrollTop).toBe(scrolled);
    });

    // Real mouse input, so the browser routes the captured moves and release itself.
    it.skipIf(!platform.engine.blink)(
      'keeps scrolling while a captured drag leaves the scrollbar and stops after release',
      async () => {
        const { cdp } = await import('vitest/browser');
        const session = cdp() as CDPSession;
        const reactGlobals = globalThis as typeof globalThis & {
          IS_REACT_ACT_ENVIRONMENT?: boolean;
        };
        const { viewport, scrollbar, thumb } = await renderVerticalScrollArea();
        const maxScroll = viewport.scrollHeight - viewport.clientHeight;

        // The tester renders inside a scaled iframe, and CDP takes top-level page coordinates.
        const frameRect = window.frameElement?.getBoundingClientRect() ?? new DOMRect();
        const scale = frameRect.width / window.innerWidth || 1;
        const toPage = (x: number, y: number) => ({
          x: frameRect.left + x * scale,
          y: frameRect.top + y * scale,
        });
        const thumbRect = thumb.getBoundingClientRect();
        const press = toPage(thumbRect.left + thumbRect.width / 2, thumbRect.top + 5);
        // Beside the scrollbar and past the end of the track.
        const scrollbarRect = scrollbar.getBoundingClientRect();
        const outside = toPage(scrollbarRect.left - 150, scrollbarRect.bottom + 50);

        reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...press });
          await session.send('Input.dispatchMouseEvent', {
            type: 'mousePressed',
            ...press,
            button: 'left',
            buttons: 1,
            clickCount: 1,
          });
          expect(thumb.hasPointerCapture(1)).toBe(true);

          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            ...outside,
            button: 'left',
            buttons: 1,
          });
          await waitFor(() => expect(viewport.scrollTop).toBe(maxScroll));

          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            ...outside,
            button: 'left',
            buttons: 0,
            clickCount: 1,
          });
          expect(thumb.hasPointerCapture(1)).toBe(false);

          // Moving back over the track after the release must not scroll.
          await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...press });
          expect(viewport.scrollTop).toBe(maxScroll);
        } finally {
          reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
        }
      },
    );
  });

  describe('data-scrolling attribute', () => {
    const { render: renderWithClock, clock } = createRenderer();

    clock.withFakeTimers();

    it('adds [data-scrolling] attribute when viewport is scrolled in the correct direction', async () => {
      await renderWithClock(
        <ScrollArea.Root style={{ width: 200, height: 200 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div style={{ width: 1000, height: 1000 }} />
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar orientation="vertical" keepMounted>
            <ScrollArea.Thumb data-testid="vertical" />
          </ScrollArea.Scrollbar>
          <ScrollArea.Scrollbar orientation="horizontal" keepMounted>
            <ScrollArea.Thumb data-testid="horizontal" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>,
      );

      const verticalThumb = screen.getByTestId('vertical');
      const horizontalThumb = screen.getByTestId('horizontal');
      const viewport = screen.getByTestId('viewport');

      expect(verticalThumb).not.toHaveAttribute('data-scrolling');
      expect(horizontalThumb).not.toHaveAttribute('data-scrolling');

      fireEvent.pointerEnter(viewport);
      fireEvent.scroll(viewport, {
        target: {
          scrollTop: 1,
        },
      });

      expect(verticalThumb).toHaveAttribute('data-scrolling', '');
      expect(horizontalThumb).not.toHaveAttribute('data-scrolling');

      await clock.tickAsync(SCROLL_TIMEOUT - 1);

      expect(verticalThumb).toHaveAttribute('data-scrolling', '');
      expect(horizontalThumb).not.toHaveAttribute('data-scrolling');

      fireEvent.pointerEnter(viewport);
      fireEvent.scroll(viewport, {
        target: {
          scrollLeft: 1,
        },
      });

      await clock.tickAsync(1);

      expect(verticalThumb).not.toHaveAttribute('data-scrolling');
      expect(horizontalThumb).toHaveAttribute('data-scrolling');

      await clock.tickAsync(SCROLL_TIMEOUT - 2);

      expect(verticalThumb).not.toHaveAttribute('data-scrolling');
      expect(horizontalThumb).toHaveAttribute('data-scrolling');

      await clock.tickAsync(1);

      expect(verticalThumb).not.toHaveAttribute('data-scrolling');
      expect(horizontalThumb).not.toHaveAttribute('data-scrolling');
    });
  });
});
