import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { platform } from '@base-ui/utils/platform';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, firePointer, fireTouch, isJSDOM, waitSingleFrame } from '#test-utils';
import { useDrawerVirtualKeyboardContext } from './DrawerVirtualKeyboardContext';

const platformMock = vi.hoisted(() => ({ android: false }));

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return {
    ...actual,
    platform: {
      ...actual.platform,
      os: {
        ...actual.platform.os,
        get android() {
          return platformMock.android;
        },
      },
    },
  };
});

describe('<Drawer.VirtualKeyboardProvider />', () => {
  const { render } = createRenderer();

  function createNativeTouchEnd(target: EventTarget, point: { clientX: number; clientY: number }) {
    const touchEnd = new Event('touchend', { bubbles: true, cancelable: true });
    Object.defineProperty(touchEnd, 'changedTouches', {
      value: [{ identifier: 1, target, ...point }],
      configurable: true,
    });
    Object.defineProperty(touchEnd, 'touches', {
      value: [],
      configurable: true,
    });
    return touchEnd;
  }

  function createNativeTouchCancel(
    target: EventTarget,
    point: { clientX: number; clientY: number },
  ) {
    const touchCancel = new Event('touchcancel', { bubbles: true, cancelable: true });
    Object.defineProperty(touchCancel, 'changedTouches', {
      value: [{ identifier: 1, target, ...point }],
      configurable: true,
    });
    Object.defineProperty(touchCancel, 'touches', {
      value: [],
      configurable: true,
    });
    return touchCancel;
  }

  function DirectVirtualKeyboardTouchTarget() {
    const virtualKeyboard = useDrawerVirtualKeyboardContext();

    return (
      <input
        data-testid="input"
        type="text"
        onTouchStart={virtualKeyboard?.onTouchStart}
        onTouchEnd={virtualKeyboard?.onTouchEnd}
      />
    );
  }

  function mockVisualViewport(height: number) {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const listeners = new Map<string, Set<EventListener>>();

    const visualViewport: Pick<VisualViewport, 'addEventListener' | 'removeEventListener'> & {
      height: number;
      scale: number;
      offsetTop: number;
    } = {
      height,
      offsetTop: 0,
      scale: 1,
      addEventListener(type: string, listener: EventListener) {
        if (!listeners.has(type)) {
          listeners.set(type, new Set());
        }

        listeners.get(type)?.add(listener);
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener);
      },
    };

    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: visualViewport as VisualViewport,
    });

    function emit(type: string) {
      listeners.get(type)?.forEach((listener) => listener(new Event(type)));
    }

    return {
      restore() {
        if (originalDescriptor) {
          Object.defineProperty(window, 'visualViewport', originalDescriptor);
        } else {
          Object.defineProperty(window, 'visualViewport', {
            configurable: true,
            value: undefined,
          });
        }
      },
      resize(nextHeight: number) {
        visualViewport.height = nextHeight;
        emit('resize');
      },
      setScale(nextScale: number) {
        visualViewport.scale = nextScale;
        emit('resize');
      },
      scroll(nextOffsetTop: number, nextHeight?: number) {
        visualViewport.offsetTop = nextOffsetTop;
        if (nextHeight !== undefined) {
          visualViewport.height = nextHeight;
        }
        emit('scroll');
      },
    };
  }

  // The provider reads the layout viewport from both `innerHeight` and the document element's
  // client height, so the mocks keep the two in step as they are in a real browser.
  function mockDocumentClientHeight(getHeight: () => number) {
    const root = document.documentElement;

    Object.defineProperty(root, 'clientHeight', {
      configurable: true,
      get: getHeight,
    });

    return () => {
      delete (root as { clientHeight?: number }).clientHeight;
    };
  }

  function mockWindowInnerHeight(innerHeight: number) {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'innerHeight');

    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: innerHeight,
    });
    const restoreClientHeight = mockDocumentClientHeight(() => innerHeight);

    return () => {
      restoreClientHeight();
      if (originalDescriptor) {
        Object.defineProperty(window, 'innerHeight', originalDescriptor);
      }
    };
  }

  function mockResizableInnerHeight(initialHeight: number) {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    let innerHeight = initialHeight;

    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      get: () => innerHeight,
    });
    const restoreClientHeight = mockDocumentClientHeight(() => innerHeight);

    return {
      resize(nextHeight: number) {
        innerHeight = nextHeight;
        window.dispatchEvent(new Event('resize'));
      },
      restore() {
        restoreClientHeight();
        if (originalDescriptor) {
          Object.defineProperty(window, 'innerHeight', originalDescriptor);
        }
      },
    };
  }

  async function flushAnimationFrames(count: number) {
    for (let i = 0; i < count; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    }
  }

  it.skipIf(isJSDOM)(
    'compensates for keyboard overlap without adding extra spacing and centers the focused input',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{
                        height: 420,
                        overflowY: 'auto',
                        overflowAnchor: 'auto',
                        paddingBottom: 20,
                      }}
                    >
                      <div style={{ height: 900 }} />
                      <input data-testid="input" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const input = screen.getByTestId('input');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        input.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };

        // Apply the provider's scroll synchronously so the centering assertion below is fast
        // and deterministic instead of waiting on an animated (smooth) scroll.
        scroll.scrollTo = ((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        }) as typeof scroll.scrollTo;

        const keyboardViewportHeight = 500;
        await act(async () => {
          input.focus();
          scroll.scrollTop = 0;
          visualViewport.resize(keyboardViewportHeight);
        });

        await waitFor(() => {
          expect(scroll.style.paddingBottom).toBe('240px');
        });
        await waitFor(() => {
          expect(scroll.style.scrollPaddingBottom).not.toBe('');
        });
        await waitFor(() => {
          expect(scroll.style.overflowAnchor).toBe('none');
        });
        await waitFor(() => {
          const scrollRect = scroll.getBoundingClientRect();
          const inputRect = input.getBoundingClientRect();
          const inputCenter = (inputRect.top + inputRect.bottom) / 2;
          const visibleCenter = (scrollRect.top + keyboardViewportHeight) / 2;
          expect(inputCenter).toBeCloseTo(visibleCenter, 0);
        });

        await act(async () => {
          input.blur();
        });

        await waitFor(() => {
          expect(scroll.style.paddingBottom).toBe('20px');
        });
        await waitFor(() => {
          expect(scroll.style.scrollPaddingBottom).toBe('');
        });
        await waitFor(() => {
          expect(scroll.style.overflowAnchor).toBe('auto');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'tops the scroll container padding up to the visibility margin below the overlap',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 0 }}
                    >
                      <div style={{ height: 900 }} />
                      <input data-testid="input" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const input = screen.getByTestId('input');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;

        await act(async () => {
          input.focus();
          visualViewport.resize(500);
        });

        // 220px of overlap plus the 16px margin the container's own padding does not cover.
        await waitFor(() => {
          expect(scroll.style.paddingBottom).toBe('236px');
        });

        await act(async () => {
          input.blur();
        });

        await waitFor(() => {
          expect(scroll.style.paddingBottom).toBe('0px');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'adds scroll slack to a light-DOM scroller for an input inside a shadow root',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{
                        height: 420,
                        overflowY: 'auto',
                        overflowAnchor: 'auto',
                        paddingBottom: 20,
                      }}
                    >
                      <div style={{ height: 900 }} />
                      <div data-testid="host" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const host = screen.getByTestId('host');
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const input = document.createElement('input');
        input.type = 'text';
        shadowRoot.append(input);

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        input.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        scroll.scrollTo = ((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        }) as typeof scroll.scrollTo;

        const keyboardViewportHeight = 500;
        await act(async () => {
          input.focus();
          scroll.scrollTop = 0;
          visualViewport.resize(keyboardViewportHeight);
        });

        // Slack reaches the light-DOM scroller even though the input lives in a shadow root.
        await waitFor(() => {
          expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(20);
        });
        await waitFor(() => {
          expect(scroll.style.overflowAnchor).toBe('none');
        });
        await waitFor(() => {
          const scrollRect = scroll.getBoundingClientRect();
          const inputRect = input.getBoundingClientRect();
          const inputCenter = (inputRect.top + inputRect.bottom) / 2;
          const visibleCenter = (scrollRect.top + keyboardViewportHeight) / 2;
          expect(inputCenter).toBeCloseTo(visibleCenter, 0);
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'adds keyboard scroll slack to a potential scroll ancestor for textareas',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <div
                      data-testid="scroll"
                      style={{
                        height: 420,
                        overflowY: 'auto',
                        paddingBottom: 20,
                      }}
                    >
                      <div style={{ height: 300 }} />
                      <textarea data-testid="textarea" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const textarea = screen.getByTestId('textarea');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 420 },
        });
        Object.defineProperties(textarea, {
          clientHeight: { configurable: true, value: 88 },
          scrollHeight: { configurable: true, value: 88 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        textarea.getBoundingClientRect = () =>
          ({
            top: 650,
            bottom: 690,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 650,
            toJSON: () => {},
          }) as DOMRect;

        await act(async () => {
          textarea.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(20);
        });
        await waitFor(() => {
          expect(textarea.style.paddingBottom).toBe('');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'adds keyboard scroll slack to the scroll container, not an overflowing textarea',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <div
                      data-testid="scroll"
                      style={{
                        height: 420,
                        overflowY: 'auto',
                        paddingBottom: 20,
                      }}
                    >
                      <div style={{ height: 300 }} />
                      <textarea data-testid="textarea" defaultValue={'line\n'.repeat(40)} />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const textarea = screen.getByTestId('textarea');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 800 },
        });
        // The textarea's own content overflows, making it scrollable itself. Scrolling
        // it cannot move its box above the keyboard, so slack must go to the ancestor.
        Object.defineProperties(textarea, {
          clientHeight: { configurable: true, value: 88 },
          scrollHeight: { configurable: true, value: 600 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        textarea.getBoundingClientRect = () =>
          ({
            top: 650,
            bottom: 690,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 650,
            toJSON: () => {},
          }) as DOMRect;

        await act(async () => {
          textarea.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(20);
        });
        expect(textarea.style.paddingBottom).toBe('');
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'sets the keyboard inset CSS variable for a focused input without a scroll target',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup data-testid="popup">
                    <div>
                      <input data-testid="input" type="text" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const viewport = screen.getByTestId('viewport');
        const popup = screen.getByTestId('popup');
        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
        });
        await waitFor(() => {
          expect(getComputedStyle(popup).getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
        });

        await act(async () => {
          input.blur();
        });

        await waitFor(() => {
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)('captures focusin targets through a shadow root', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup>
                  <div data-testid="host" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const host = screen.getByTestId('host');
      const shadowRoot = host.attachShadow({ mode: 'open' });
      const input = document.createElement('input');
      input.type = 'text';
      shadowRoot.append(input);

      await act(async () => {
        input.focus();
        visualViewport.resize(500);
      });

      await waitFor(() => {
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
      });
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'keeps the keyboard inset when focus moves directly to another keyboard input',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup>
                    <div>
                      <input data-testid="input-a" type="text" />
                      <input data-testid="input-b" type="text" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const viewport = screen.getByTestId('viewport');
        const inputA = screen.getByTestId('input-a');
        const inputB = screen.getByTestId('input-b');

        await act(async () => {
          inputA.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
        });

        // Focus moving straight to another keyboard input must re-align to the new
        // target, not clear the inset — otherwise it flickers to 0px between fields.
        // Dispatch the focusout in isolation (no following focusin) so a regression
        // that cleared on every focusout would leave nothing to restore the inset.
        await act(async () => {
          inputA.dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: inputB }),
          );
        });

        await waitFor(() => {
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)('does not add keyboard scroll slack by default', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <Drawer.Content
                  data-testid="scroll"
                  style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                >
                  <div style={{ height: 900 }} />
                  <input data-testid="input" type="text" />
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      await act(async () => {
        input.focus({ preventScroll: true });
        scroll.scrollTop = 0;
        visualViewport.resize(500);
      });

      await waitFor(() => {
        expect(scroll.style.paddingBottom).toBe('20px');
      });
      await waitFor(() => {
        expect(scroll.style.scrollPaddingBottom).toBe('');
      });
      await waitFor(() => {
        expect(scroll.scrollTop).toBe(0);
      });
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)('restores keyboard scroll slack when the drawer closes', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);

    function TestCase(props: { open: boolean }) {
      return (
        <Drawer.Root open={props.open} modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <Drawer.Content
                    data-testid="scroll"
                    style={{
                      height: 420,
                      overflowY: 'auto',
                      overflowAnchor: 'auto',
                      paddingBottom: 20,
                    }}
                  >
                    <div style={{ height: 900 }} />
                    <input data-testid="input" type="text" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>
      );
    }

    try {
      const { setProps } = await render(<TestCase open />);

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 420 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      scroll.getBoundingClientRect = () =>
        ({
          top: 300,
          bottom: 720,
          height: 420,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 300,
          toJSON: () => {},
        }) as DOMRect;
      input.getBoundingClientRect = () =>
        ({
          top: 650,
          bottom: 690,
          height: 40,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 650,
          toJSON: () => {},
        }) as DOMRect;

      await act(async () => {
        input.focus();
        visualViewport.resize(500);
      });

      await waitFor(() => {
        expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(20);
      });
      await waitFor(() => {
        expect(scroll.style.overflowAnchor).toBe('none');
      });

      await setProps({ open: false });

      await waitFor(() => {
        expect(scroll.style.paddingBottom).toBe('20px');
      });
      await waitFor(() => {
        expect(scroll.style.scrollPaddingBottom).toBe('');
      });
      await waitFor(() => {
        expect(scroll.style.overflowAnchor).toBe('auto');
      });
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM).each([false, true])(
    'releases keyboard inset and scroll slack after focus leaves the field (pointerdown: %s)',
    async (pointerDown) => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <input data-testid="input" type="text" />
                      <div style={{ height: 900 }} />
                      <button data-testid="item" type="button" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const viewport = screen.getByTestId('viewport');
        const scroll = screen.getByTestId('scroll');
        const input = screen.getByTestId('input');
        const item = screen.getByTestId('item');

        scroll.getBoundingClientRect = () => new DOMRect(0, 300, 320, 420);

        await act(async () => {
          input.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(20);
        });

        // Scroll into the slack, where removing it would clamp the scroll position.
        scroll.scrollTop = scroll.scrollHeight;
        const scrollTop = scroll.scrollTop;
        const paddingBottom = scroll.style.paddingBottom;
        const inset = viewport.style.getPropertyValue('--drawer-keyboard-inset');

        // A tap's `mousedown` moves focus, and its `mouseup` and `click` are hit-tested at the
        // same point in the same task, so nothing under the finger may move synchronously.
        if (pointerDown) {
          // A consumer can move focus before pointerdown reaches the provider.
          window.addEventListener('pointerdown', () => item.focus(), { capture: true, once: true });
          firePointer.down(item, { timeStamp: 1 });
        } else {
          item.focus();
        }

        expect(scroll.style.paddingBottom).toBe(paddingBottom);
        expect(scroll.scrollTop).toBe(scrollTop);
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe(inset);

        await act(async () => {
          await flushAnimationFrames(1);
        });

        expect(scroll.style.paddingBottom).toBe('20px');
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)('activates an item on the first tap while the keyboard is open', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);
    const onClick = vi.fn();

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup
                  style={{
                    position: 'fixed',
                    left: 0,
                    top: 'calc(360px - var(--drawer-keyboard-inset, 0px))',
                  }}
                >
                  <input data-testid="input" type="text" />
                  <button
                    data-testid="item"
                    type="button"
                    onClick={onClick}
                    style={{ display: 'block', width: 200, height: 40 }}
                  >
                    Select item
                  </button>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      await act(async () => {
        screen.getByTestId('input').focus();
        visualViewport.resize(500);
      });
      await waitFor(() => {
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
      });

      const item = screen.getByTestId('item');
      const itemRect = item.getBoundingClientRect();
      const x = itemRect.left + itemRect.width / 2;
      const y = itemRect.top + itemRect.height / 2;

      // A tap's compatibility mousedown moves focus, then mouseup and click are hit-tested at
      // the tap point in the same task. A synchronous inset reset on focus loss would move
      // the item away before they land.
      fireEvent.mouseDown(item);
      item.focus();
      const target = document.elementFromPoint(x, y)!;
      fireEvent.mouseUp(target);
      fireEvent.click(target);

      expect(onClick).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
      });
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)('does not add keyboard scroll slack while pinch-zoomed', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <Drawer.Content
                    data-testid="scroll"
                    style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                  >
                    <div style={{ height: 900 }} />
                    <input data-testid="input" type="text" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      await act(() => input.focus({ preventScroll: true }));
      expect(input).toHaveFocus();
      expect(scroll.scrollTop).toBe(0);

      await act(async () => {
        visualViewport.setScale(1.5);
        visualViewport.resize(300);
        await waitSingleFrame();
      });

      expect(scroll.style.paddingBottom).toBe('20px');
      expect(scroll.style.scrollPaddingBottom).toBe('');
      expect(scroll.scrollTop).toBe(0);
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'focuses an unfocused keyboard input on touchend without page scroll',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Backdrop data-testid="backdrop" />
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input
                    data-testid="input"
                    style={{
                      opacity: 0.5,
                      transform: 'scale(1)',
                      transition: 'opacity 1s',
                    }}
                    type="text"
                  />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const backdrop = screen.getByTestId('backdrop');
      const input = screen.getByTestId('input');
      const focusSpy = vi.spyOn(input, 'focus');
      const clickEvents: MouseEvent[] = [];
      input.addEventListener('click', (clickEvent) => {
        clickEvents.push(clickEvent);
      });
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 12, clientY: 34 });

        await waitFor(() => {
          expect(backdrop).toHaveAttribute('data-swiping', '');
        });

        const touchEnd = createNativeTouchEnd(input, {
          clientX: 12,
          clientY: 34,
        });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        // Preventing the touchend default suppresses the native compatibility
        // click, so the provider redispatches it.
        expect(clickEvents).toHaveLength(1);
        expect(clickEvents[0].clientX).toBe(12);
        expect(clickEvents[0].clientY).toBe(34);
        expect(clickEvents[0].detail).toBe(1);
        expect(input.style.opacity).toBe('0.5');
        expect(input.style.transform).toBe('scale(1)');
        expect(input.style.transition).toBe('opacity 1s');

        await waitFor(() => {
          expect(backdrop).not.toHaveAttribute('data-swiping');
        });
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)('preserves native taps on picker inputs', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <input data-testid="input" type="date" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchEnd = createNativeTouchEnd(input, {
        clientX: 0,
        clientY: 0,
      });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)(
    'preserves native taps that lift over a neighboring interactive element',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                  <button data-testid="button" type="button">
                    Action
                  </button>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');
      const button = screen.getByTestId('button');
      const focusSpy = vi.spyOn(input, 'focus');
      const inputClickEvents: MouseEvent[] = [];
      input.addEventListener('click', (clickEvent) => {
        inputClickEvents.push(clickEvent as MouseEvent);
      });
      const originalElementFromPoint = document.elementFromPoint;
      // The finger lifts over the button, but `touchend.target` stays on the
      // touchstart input on mobile, so the lift point must win over the fallback.
      document.elementFromPoint = () => button;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        // The native touchend is still dispatched on the touchstart input.
        const touchEnd = createNativeTouchEnd(input, { clientX: 5, clientY: 5 });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();
        expect(inputClickEvents).toHaveLength(0);
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'resolves the lift point through the shadow root when the drawer renders in one',
    async () => {
      const host = document.body.appendChild(document.createElement('div'));
      const shadowRoot = host.attachShadow({ mode: 'open' });
      const originalDocumentElementFromPoint = document.elementFromPoint;
      const originalShadowElementFromPoint = shadowRoot.elementFromPoint;
      let focusSpy: ReturnType<typeof vi.spyOn> | undefined;

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal container={shadowRoot}>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                    <button data-testid="button" type="button">
                      Action
                    </button>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = shadowRoot.querySelector<HTMLInputElement>('[data-testid="input"]');
        const button = shadowRoot.querySelector<HTMLButtonElement>('[data-testid="button"]');
        expect(input).not.toBeNull();
        expect(button).not.toBeNull();
        if (!input || !button) {
          return;
        }

        focusSpy = vi.spyOn(input, 'focus');
        // A real document hit test retargets shadow content to the host, so only the shadow
        // root sees the button under the lift point. Resolving against the document would miss
        // it and fall back to focusing the touchstart input.
        document.elementFromPoint = () => host;
        shadowRoot.elementFromPoint = () => button;

        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(input, { clientX: 5, clientY: 5 });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();
      } finally {
        document.elementFromPoint = originalDocumentElementFromPoint;
        shadowRoot.elementFromPoint = originalShadowElementFromPoint;
        host.remove();
        focusSpy?.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)('preserves native taps on disabled inputs', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <input data-testid="input" type="text" disabled />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const clickEvents: MouseEvent[] = [];
    input.addEventListener('click', (clickEvent) => {
      clickEvents.push(clickEvent);
    });
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 0 });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(clickEvents).toHaveLength(0);
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('preserves native taps on disabled textareas', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <textarea data-testid="input" disabled />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const clickEvents: MouseEvent[] = [];
    input.addEventListener('click', (clickEvent) => {
      clickEvents.push(clickEvent);
    });
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 0 });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(clickEvents).toHaveLength(0);
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('preserves native taps on a disabled labelled control', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <label data-testid="label" htmlFor="note">
                  Note
                </label>
                <input data-testid="input" id="note" type="text" disabled />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const label = screen.getByTestId('label');
    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const labelClickEvents: MouseEvent[] = [];
    label.addEventListener('click', (clickEvent) => {
      labelClickEvents.push(clickEvent);
    });
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => label;

    try {
      fireTouch(label, 'touchstart', { identifier: 1, clientX: 24, clientY: 48 });

      const touchEnd = createNativeTouchEnd(label, { clientX: 24, clientY: 48 });

      await act(async () => {
        label.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(labelClickEvents).toHaveLength(0);
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)(
    'focuses a keyboard input with data-base-ui-swipe-ignore without starting drawer swipe',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Backdrop data-testid="backdrop" />
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" data-base-ui-swipe-ignore type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const backdrop = screen.getByTestId('backdrop');
      const input = screen.getByTestId('input');
      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        await flushMicrotasks();

        expect(backdrop).not.toHaveAttribute('data-swiping');

        const touchEnd = createNativeTouchEnd(input, {
          clientX: 0,
          clientY: 0,
        });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        expect(backdrop).not.toHaveAttribute('data-swiping');
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)('does not focus a keyboard input on touchend without touchstart', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <input data-testid="input" type="text" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      const touchEnd = createNativeTouchEnd(input, {
        clientX: 0,
        clientY: 0,
      });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('does not focus a keyboard input after touchcancel', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <input data-testid="input" type="text" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const focusSpy = vi.spyOn(input, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchCancel = createNativeTouchCancel(input, {
        clientX: 0,
        clientY: 0,
      });

      await act(async () => {
        input.dispatchEvent(touchCancel);
        await flushMicrotasks();
      });

      const touchEnd = createNativeTouchEnd(input, {
        clientX: 0,
        clientY: 0,
      });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('does not focus a keyboard input while a nested drawer is open', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup data-testid="parent-popup">
                <input data-testid="input" type="text" />
                <Drawer.Root open modal={false}>
                  <Drawer.Portal>
                    <Drawer.Viewport>
                      <Drawer.Popup>
                        <button type="button">Nested action</button>
                      </Drawer.Popup>
                    </Drawer.Viewport>
                  </Drawer.Portal>
                </Drawer.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const parentPopup = screen.getByTestId('parent-popup');
    const focusSpy = vi.spyOn(input, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => input;

    try {
      await waitFor(() => {
        expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
      });

      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchEnd = createNativeTouchEnd(input, {
        clientX: 0,
        clientY: 0,
      });

      await act(async () => {
        input.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('preserves native taps on an already-focused keyboard input', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(500);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');

      await act(async () => {
        input.focus();
      });

      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(input, {
          clientX: 0,
          clientY: 0,
        });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'refocuses an already-focused keyboard input when the keyboard viewport is closed',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
        });

        const focusSpy = vi.spyOn(input, 'focus');
        const blurSpy = vi.spyOn(input, 'blur');
        const originalElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => input;

        try {
          fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

          const touchEnd = createNativeTouchEnd(input, {
            clientX: 0,
            clientY: 0,
          });

          await act(async () => {
            input.dispatchEvent(touchEnd);
            await flushMicrotasks();
          });

          expect(touchEnd.defaultPrevented).toBe(true);
          expect(blurSpy).toHaveBeenCalledTimes(1);
          // iOS 27 only re-presents a natively dismissed keyboard for a refocus of the
          // already-focused input, so the blur/focus transition is followed by one.
          expect(focusSpy).toHaveBeenCalledTimes(2);
          expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true });
          expect(input).toHaveFocus();
        } finally {
          document.elementFromPoint = originalElementFromPoint;
          blurSpy.mockRestore();
          focusSpy.mockRestore();
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'preserves native taps on an already-focused keyboard input on Android when no keyboard is detected',
    async () => {
      // A keyboard that resizes the layout viewport (`interactive-widget=resizes-content`)
      // shrinks `innerHeight` with the visual viewport, so it is never detected.
      platformMock.android = true;
      const restoreInnerHeight = mockWindowInnerHeight(500);
      const visualViewport = mockVisualViewport(500);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
        });

        const focusSpy = vi.spyOn(input, 'focus');
        const blurSpy = vi.spyOn(input, 'blur');
        const originalElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => input;

        try {
          fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

          const touchEnd = createNativeTouchEnd(input, {
            clientX: 0,
            clientY: 0,
          });

          await act(async () => {
            input.dispatchEvent(touchEnd);
            await flushMicrotasks();
          });

          expect(touchEnd.defaultPrevented).toBe(false);
          expect(blurSpy).not.toHaveBeenCalled();
          expect(focusSpy).not.toHaveBeenCalled();
          expect(input).toHaveFocus();
        } finally {
          document.elementFromPoint = originalElementFromPoint;
          blurSpy.mockRestore();
          focusSpy.mockRestore();
        }
      } finally {
        platformMock.android = false;
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'refocuses a tapped input after focus moves from another input while the keyboard is closed',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="first" type="text" />
                    <input data-testid="second" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        // The keyboard was dismissed natively, leaving the first field focused.
        await act(async () => {
          first.focus();
        });

        const focusSpy = vi.spyOn(second, 'focus');
        const onFocus = vi.fn();
        second.addEventListener('focus', onFocus);
        const focusedDuringCall: boolean[] = [];
        focusSpy.mockImplementation(function focus(this: HTMLElement, options?: FocusOptions) {
          focusedDuringCall.push(document.activeElement === second);
          HTMLElement.prototype.focus.call(this, options);
        });
        const originalElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => second;

        try {
          fireTouch(second, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

          const touchEnd = createNativeTouchEnd(second, { clientX: 0, clientY: 0 });

          await act(async () => {
            second.dispatchEvent(touchEnd);
            await flushMicrotasks();
          });

          expect(touchEnd.defaultPrevented).toBe(true);
          expect(focusedDuringCall).toEqual([false, true]);
          expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true });
          expect(onFocus).toHaveBeenCalledTimes(1);
          expect(second).toHaveFocus();
        } finally {
          document.elementFromPoint = originalElementFromPoint;
          focusSpy.mockRestore();
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'overrides the incoming field geometry when focus moves without a tap while the keyboard is open',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="first" type="text" />
                    <input data-testid="second" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        await act(async () => {
          first.focus();
          visualViewport.resize(500);
        });

        // The provider's capture-phase focusout listener runs before this bubble-phase one,
        // so the geometry override must already be applied when it fires.
        let transformDuringFocusChange: string | null = null;
        const onFocusOut = () => {
          transformDuringFocusChange = second.style.transform;
        };
        document.addEventListener('focusout', onFocusOut);
        const blurSpy = vi.spyOn(second, 'blur');
        const focusSpy = vi.spyOn(second, 'focus');
        const onFocus = vi.fn();
        second.addEventListener('focus', onFocus);
        let optionsDuringFocusIn: FocusOptions | undefined;
        second.addEventListener('focusin', () => {
          optionsDuringFocusIn = focusSpy.mock.lastCall?.[0];
        });

        try {
          // Simulates the iOS keyboard's next-field arrow: focus moves with no touch events.
          await act(async () => {
            second.focus();
          });

          expect(transformDuringFocusChange).toContain('translateY');
          expect(second.style.transform).toBe('');
          expect(second.style.opacity).toBe('');
          expect(blurSpy).not.toHaveBeenCalled();
          // The iOS 27 native focus request is recorded between focus and focusin.
          // Protect it during focus without emitting another focus/blur cycle.
          expect(optionsDuringFocusIn).toEqual({ preventScroll: true });
          expect(focusSpy).toHaveBeenCalledTimes(2);
          expect(onFocus).toHaveBeenCalledTimes(1);
          expect(second).toHaveFocus();
        } finally {
          document.removeEventListener('focusout', onFocusOut);
          blurSpy.mockRestore();
          focusSpy.mockRestore();
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'centers a field focused without a tap inside the scrollable body',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <input data-testid="first" type="text" />
                      <div style={{ height: 900 }} />
                      <input data-testid="second" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        // `first` sits at the center of the visible band above the keyboard, so the
        // initial alignment leaves the scroll position at 0.
        first.getBoundingClientRect = () => {
          const top = 380 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        second.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        scroll.scrollTo = ((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        }) as typeof scroll.scrollTo;

        const keyboardViewportHeight = 500;
        await act(async () => {
          first.focus();
          scroll.scrollTop = 0;
          visualViewport.resize(keyboardViewportHeight);
        });

        // Simulates the iOS keyboard's next-field arrow: focus moves with no touch events.
        await act(async () => {
          second.focus();
        });

        await waitFor(() => {
          const scrollRect = scroll.getBoundingClientRect();
          const secondRect = second.getBoundingClientRect();
          const secondCenter = (secondRect.top + secondRect.bottom) / 2;
          const visibleCenter = (scrollRect.top + keyboardViewportHeight) / 2;
          expect(secondCenter).toBeCloseTo(visibleCenter, 0);
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not restart a progressing or settled reduced-motion alignment scroll',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query === '(prefers-reduced-motion: reduce)',
          }) as MediaQueryList,
      );
      vi.useFakeTimers();

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <input data-testid="first" type="text" />
                      <div style={{ height: 900 }} />
                      <input data-testid="second" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        first.getBoundingClientRect = () => {
          const top = 380 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        second.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        const scrollToSpy = vi.fn();
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

        await act(async () => {
          first.focus({ preventScroll: true });
          visualViewport.resize(500);
        });

        scrollToSpy.mockClear();

        await act(async () => {
          second.focus({ preventScroll: true });
          vi.advanceTimersToNextFrame();
          vi.advanceTimersToNextFrame();
        });

        expect(scrollToSpy).toHaveBeenCalledWith({ top: 270, behavior: 'auto' });

        scroll.scrollTop = 100;
        await act(async () => {
          await vi.advanceTimersByTimeAsync(150);
        });
        expect(scrollToSpy).toHaveBeenCalledTimes(1);

        scroll.scrollTop = 270;
        await act(async () => {
          await vi.runAllTimersAsync();
        });

        expect(scroll.scrollTop).toBe(270);
        expect(scrollToSpy).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
        matchMediaSpy.mockRestore();
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    're-issues the alignment scroll when a delayed realign pass finds it stalled',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <input data-testid="first" type="text" />
                      <div style={{ height: 900 }} />
                      <input data-testid="second" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: 720,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        first.getBoundingClientRect = () => {
          const top = 380 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        second.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        // The mock never moves, standing in for a smooth scroll canceled by WebKit's
        // native reveal resolution: a later realign pass must re-issue it.
        const scrollToSpy = vi.fn();
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

        await act(async () => {
          first.focus();
          visualViewport.resize(500);
        });

        scrollToSpy.mockClear();

        await act(async () => {
          second.focus();
        });

        await waitFor(() => {
          expect(scrollToSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
        });
        expect(scrollToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ top: 270 }));
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'stops pending realignment once the user starts scrolling while geometry is changing',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      vi.useFakeTimers();

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <input data-testid="first" type="text" />
                      <div style={{ height: 900 }} />
                      <input data-testid="second" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        let scrollBottom = 380;
        scroll.getBoundingClientRect = () =>
          ({
            top: 300,
            bottom: scrollBottom,
            height: scrollBottom - 300,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 300,
            toJSON: () => {},
          }) as DOMRect;
        first.getBoundingClientRect = () => {
          const top = 380 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        second.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        // The mock never moves, standing in for a smooth scroll canceled by WebKit's native
        // reveal resolution — the exact stall a delayed pass would re-issue. A user scroll
        // stops at a stationary position the same way, so a pointer going down must cancel the
        // passes rather than let one mistake the manual scroll for a canceled reveal and yank
        // the drawer back to center.
        const scrollToSpy = vi.fn();
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

        await act(async () => {
          first.focus();
          visualViewport.resize(500);
        });

        scrollToSpy.mockClear();

        await act(async () => {
          second.focus();
          // Let the first settle check observe the squeezed body before the user takes over.
          vi.advanceTimersToNextFrame();
          scroll.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

          // The body continues expanding after pointer-down, then the destination settles.
          // A live frame loop would eventually center the field against the final geometry.
          for (const bottom of [400, 440, 480, 480]) {
            scrollBottom = bottom;
            vi.advanceTimersToNextFrame();
          }

          await vi.runAllTimersAsync();
        });

        // Pointer-down cancels both the pending frame alignment and delayed passes.
        expect(scrollToSpy).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)('clears keyboard state when a tapped input redirects focus away', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(500);
    vi.useFakeTimers();

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                  <button data-testid="other" type="button" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const input = screen.getByTestId('input');
      const other = screen.getByTestId('other');

      // A consumer redirects focus off the field the moment it focuses (validation,
      // auto-advance, composite focus). Listening on `focusin` at the target matches React's
      // `onFocus`: it runs after the provider's capture-phase `focusin` has already recorded
      // the input, so the provider must reconcile when focus lands on a non-keyboard element.
      input.addEventListener('focusin', () => {
        other.focus();
      });

      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 12, clientY: 34 });

        const touchEnd = createNativeTouchEnd(input, { clientX: 12, clientY: 34 });
        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
          await vi.runAllTimersAsync();
        });

        // Focus stays on the redirected element and the drawer left no keyboard inset
        // behind for the abandoned input.
        expect(other).toHaveFocus();
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
      } finally {
        document.elementFromPoint = originalElementFromPoint;
      }
    } finally {
      vi.useRealTimers();
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)('clears keyboard state when a tapped input blurs itself', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(500);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup>
                  <Drawer.Content
                    data-testid="scroll"
                    style={{
                      height: 420,
                      overflowY: 'auto',
                      overflowAnchor: 'auto',
                      paddingBottom: 20,
                    }}
                  >
                    <div style={{ height: 900 }} />
                    <input data-testid="input" type="text" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 420 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      scroll.getBoundingClientRect = () =>
        ({
          top: 300,
          bottom: 720,
          height: 420,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 300,
          toJSON: () => {},
        }) as DOMRect;
      input.getBoundingClientRect = () =>
        ({
          top: 650,
          bottom: 690,
          height: 40,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 650,
          toJSON: () => {},
        }) as DOMRect;

      // A consumer that opens its own picker instead of the software keyboard blurs the field
      // from `onFocus`. The `focusout` arrives before `.focus()` returns, and focus ends on the
      // body, so no `focusin` follows to reconcile from: that `focusout` is the provider's only
      // chance to drop the field. Focus does eventually return to the popup, but only on a
      // later task, so a retained target keeps aligning against the blurred field until then.
      input.addEventListener('focusin', () => {
        input.blur();
      });

      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 12, clientY: 34 });

        const touchEnd = createNativeTouchEnd(input, { clientX: 12, clientY: 34 });
        await act(async () => {
          input.dispatchEvent(touchEnd);
          // Let the frame-scheduled alignment run: it is what applies the inset and slack to a
          // target the `focusout` failed to clear.
          await flushAnimationFrames(3);
        });

        expect(input).not.toHaveFocus();
        expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
        expect(scroll.style.paddingBottom).toBe('20px');
        expect(scroll.style.scrollPaddingBottom).toBe('');
      } finally {
        document.elementFromPoint = originalElementFromPoint;
      }
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)('defers the alignment scroll until the destination stops moving', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);
    vi.useFakeTimers();

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <Drawer.Content data-testid="scroll" style={{ height: 420, overflowY: 'auto' }}>
                    <div style={{ height: 900 }} />
                    <input data-testid="input" type="text" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 420 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      // The scroller's bottom edge moves after focus (like a footer resizing over a
      // CSS transition): squeezed at first, settled a frame later.
      let scrollBottom = 380;
      scroll.getBoundingClientRect = () =>
        ({
          top: 300,
          bottom: scrollBottom,
          height: scrollBottom - 300,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 300,
          toJSON: () => {},
        }) as DOMRect;
      input.getBoundingClientRect = () => {
        const top = 650 - scroll.scrollTop;
        return {
          top,
          bottom: top + 40,
          height: 40,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: top,
          toJSON: () => {},
        } as DOMRect;
      };
      const scrollToSpy = vi.fn((options?: ScrollToOptions | number) => {
        if (typeof options === 'object' && options !== null && options.top !== undefined) {
          scroll.scrollTop = options.top;
        }
      });
      scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

      await act(async () => {
        visualViewport.resize(500);
      });

      // The geometry is mocked, so keep the browser's own focus scroll out of it.
      await act(async () => {
        input.focus({ preventScroll: true });
      });

      // Let the first alignment check measure the squeezed geometry, then settle it.
      await act(async () => {
        vi.advanceTimersToNextFrame();
        scrollBottom = 480;
        await vi.runAllTimersAsync();
      });

      // Squeezed destination: visible band [316, 364] → center 340, input center 670
      // → scrollTop 330. Settled: band [316, 464] → center 390 → scrollTop 280. The
      // squeezed destination must never be scrolled to.
      expect(scroll.scrollTop).toBe(280);
      expect(scrollToSpy).toHaveBeenCalledTimes(1);
      expect(scrollToSpy).not.toHaveBeenCalledWith(expect.objectContaining({ top: 330 }));
    } finally {
      vi.useRealTimers();
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)('eventually aligns when geometry never settles', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(500);
    vi.useFakeTimers();

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <div data-testid="scroll" style={{ height: 420, overflowY: 'auto' }}>
                    <input data-testid="input" type="text" />
                  </div>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');
      let geometryTick = 0;
      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 420 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      scroll.getBoundingClientRect = () => {
        geometryTick += 1;
        const top = geometryTick % 2 === 0 ? 100 : 200;
        return {
          top,
          bottom: top + 300,
          height: 300,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: top,
          toJSON: () => {},
        } as DOMRect;
      };
      input.getBoundingClientRect = () =>
        ({
          top: 650,
          bottom: 690,
          height: 40,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 650,
          toJSON: () => {},
        }) as DOMRect;
      const scrollToSpy = vi.fn();
      scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

      await act(async () => {
        input.focus();
        for (let index = 0; index < 65; index += 1) {
          vi.advanceTimersToNextFrame();
        }
      });

      expect(scrollToSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'realigns a tapped field in the scrollable body when the keyboard is already open for a field outside it',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <Drawer.Content data-testid="scroll" style={{ height: 420, overflowY: 'auto' }}>
                      <div style={{ height: 900 }} />
                      <textarea data-testid="textarea" />
                    </Drawer.Content>
                    <div>
                      <input data-testid="footer-input" type="text" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll = screen.getByTestId('scroll');
        const textarea = screen.getByTestId('textarea');
        const footerInput = screen.getByTestId('footer-input');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });
        // The scroller is squeezed while the footer field holds focus (the demo footer
        // grows by the keyboard inset via `:focus-within`); it expands back over a CSS
        // transition once focus moves into the body.
        let scrollBottom = 380;
        scroll.getBoundingClientRect = () =>
          ({
            top: 100,
            bottom: scrollBottom,
            height: scrollBottom - 100,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: 100,
            toJSON: () => {},
          }) as DOMRect;
        textarea.getBoundingClientRect = () => {
          const top = 650 - scroll.scrollTop;
          return {
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          } as DOMRect;
        };
        scroll.scrollTo = ((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        }) as typeof scroll.scrollTo;

        const keyboardViewportHeight = 500;
        await act(async () => {
          footerInput.focus();
          visualViewport.resize(keyboardViewportHeight);
        });

        const originalElementFromPoint = document.elementFromPoint;
        document.elementFromPoint = () => textarea;

        try {
          fireTouch(textarea, 'touchstart', { identifier: 1, clientX: 24, clientY: 300 });

          await act(async () => {
            textarea.dispatchEvent(createNativeTouchEnd(textarea, { clientX: 24, clientY: 300 }));
            await flushMicrotasks();
          });

          expect(textarea).toHaveFocus();

          // The frame-scheduled pass centers against the squeezed geometry:
          // visible band [116, 364] → center 240, textarea center 670 → scrollTop 430.
          await waitFor(() => {
            expect(scroll.scrollTop).toBe(430);
          });

          // The footer's shrink transition settles; only the delayed realign passes see
          // the expanded scroller (the keyboard stays open, so no viewport events fire).
          scrollBottom = 480;

          await waitFor(() => {
            const scrollRect = scroll.getBoundingClientRect();
            const textareaRect = textarea.getBoundingClientRect();
            const textareaCenter = (textareaRect.top + textareaRect.bottom) / 2;
            const visibleCenter =
              (scrollRect.top + Math.min(scrollRect.bottom, keyboardViewportHeight)) / 2;
            expect(textareaCenter).toBeCloseTo(visibleCenter, 0);
          });
        } finally {
          document.elementFromPoint = originalElementFromPoint;
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not blur and re-focus for focus changes while the keyboard is closed',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="first" type="text" />
                    <input data-testid="second" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');

        await act(async () => {
          first.focus();
        });

        const blurSpy = vi.spyOn(second, 'blur');
        const focusSpy = vi.spyOn(second, 'focus');

        try {
          await act(async () => {
            second.focus();
          });

          expect(blurSpy).not.toHaveBeenCalled();
          expect(focusSpy).toHaveBeenCalledTimes(1);
          expect(second).toHaveFocus();
        } finally {
          blurSpy.mockRestore();
          focusSpy.mockRestore();
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'restores the page scroll position when a modal drawer page scrolls while the keyboard is open',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      const originalScrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');

      try {
        await render(
          <Drawer.Root open>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
          visualViewport.resize(500);
        });

        const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

        try {
          // Simulates WebKit's native reveal scroll escaping the scroll lock.
          Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 });
          window.dispatchEvent(new Event('scroll'));

          // Must restore instantly so the following measurements read the resting page; the
          // two-argument form would obey a global `scroll-behavior: smooth` and animate.
          expect(scrollToSpy).toHaveBeenCalledWith({ left: 0, top: 0, behavior: 'instant' });
        } finally {
          scrollToSpy.mockRestore();
          if (originalScrollYDescriptor) {
            Object.defineProperty(window, 'scrollY', originalScrollYDescriptor);
          }
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not restore the page scroll position for a non-modal drawer',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      const originalScrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
          visualViewport.resize(500);
        });

        const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

        try {
          Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 });
          window.dispatchEvent(new Event('scroll'));

          expect(scrollToSpy).not.toHaveBeenCalled();
        } finally {
          scrollToSpy.mockRestore();
          if (originalScrollYDescriptor) {
            Object.defineProperty(window, 'scrollY', originalScrollYDescriptor);
          }
        }
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not treat a small visual viewport reduction as the software keyboard',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup>
                    <Drawer.Content
                      data-testid="scroll"
                      style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                    >
                      <div style={{ height: 900 }} />
                      <input data-testid="input" type="text" />
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const viewport = screen.getByTestId('viewport');
        const scroll = screen.getByTestId('scroll');
        const input = screen.getByTestId('input');

        Object.defineProperties(scroll, {
          clientHeight: { configurable: true, value: 420 },
          scrollHeight: { configurable: true, value: 1200 },
        });

        // A reduction of 50px is below KEYBOARD_RESIZE_THRESHOLD (60px), so it is treated as
        // browser chrome movement rather than the software keyboard: no inset, no scroll slack.
        await act(async () => {
          input.focus();
          visualViewport.resize(750);
        });

        await waitFor(() => {
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
        });
        expect(scroll.style.paddingBottom).toBe('20px');
        expect(scroll.style.overflowAnchor).toBe('');
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'computes the keyboard inset from a non-zero visual viewport offset',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup>
                    <input data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const viewport = screen.getByTestId('viewport');
        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
          // The visual viewport shrinks to 500 and is offset 40px down within the layout viewport.
          visualViewport.scroll(40, 500);
        });

        await waitFor(() => {
          // inset = innerHeight - min(innerHeight, offsetTop + height) = 800 - (40 + 500) = 260.
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('260px');
        });
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  describe.skipIf(isJSDOM)('keyboard alignment with a fixed drawer viewport', () => {
    // When a script focuses a covered field, Safari pans the page by the keyboard height. The pan
    // counts as page scroll and as a visual viewport offset, and is subtracted from `innerHeight`
    // but not from the document element's client height.
    function mockPannablePage() {
      const layoutHeight = 800;
      const keyboardHeight = 300;
      const descriptors = (['innerHeight', 'scrollY'] as const).map(
        (key) => [key, Object.getOwnPropertyDescriptor(window, key)] as const,
      );
      const visualViewport = mockVisualViewport(layoutHeight);
      const restoreClientHeight = mockDocumentClientHeight(() => layoutHeight);
      let pan = 0;
      let innerHeight = layoutHeight;

      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        // Safari can keep reporting the reduced height after scrollTo has reset the pan.
        get: () => innerHeight,
      });
      Object.defineProperty(window, 'scrollY', { configurable: true, get: () => pan });

      const setPan = (nextPan: number) => {
        pan = nextPan;
        // Move the actual layout with the page so restoring scroll also moves the field.
        screen.getByTestId('viewport').style.transform = `translateY(${-pan}px)`;
        visualViewport.scroll(pan, layoutHeight - keyboardHeight);
      };
      const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(((
        options: ScrollToOptions,
      ) => {
        setPan(options.top ?? 0);
      }) as typeof window.scrollTo);

      return {
        resizeForKeyboard() {
          visualViewport.resize(layoutHeight - keyboardHeight);
        },
        panToKeyboard() {
          innerHeight = layoutHeight - keyboardHeight;
          setPan(keyboardHeight);
          window.dispatchEvent(new Event('scroll'));
        },
        restore() {
          scrollToSpy.mockRestore();
          restoreClientHeight();
          visualViewport.restore();
          descriptors.forEach(([key, descriptor]) => {
            if (descriptor) {
              Object.defineProperty(window, key, descriptor);
            }
          });
        },
      };
    }

    function TestDrawer(props: { modal?: boolean; height?: number; children: React.ReactNode }) {
      return (
        <Drawer.Root open modal={props.modal}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport
                data-testid="viewport"
                style={{ position: 'fixed', top: 0, left: 0, width: 320, height: 800 }}
              >
                <Drawer.Popup
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    width: '100%',
                    height: props.height ?? 780,
                  }}
                >
                  <div data-testid="header" style={{ height: 60 }}>
                    Header
                  </div>
                  {props.children}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>
      );
    }

    function Footer({
      overflowY,
      transition,
      bleed = 0,
      lift = 'padding-bottom',
    }: {
      overflowY: 'auto' | 'visible';
      transition?: string;
      bleed?: number;
      lift?: 'padding-bottom' | 'bottom' | 'transform';
    }) {
      const inset = 'var(--drawer-keyboard-inset, 0px)';
      const padding = 20 + bleed;
      return (
        <div
          data-testid="footer"
          style={{
            position: 'absolute',
            bottom: lift === 'bottom' ? `calc(${-bleed}px + ${inset})` : -bleed,
            overflowY,
            paddingBottom: lift === 'padding-bottom' ? `calc(${padding}px + ${inset})` : padding,
            transform: lift === 'transform' ? `translateY(calc(-1 * ${inset}))` : undefined,
            transition,
          }}
        >
          <div style={{ height: 24 }}>Note</div>
          <input style={{ display: 'block', boxSizing: 'border-box', height: 40 }} />
        </div>
      );
    }

    it.each([
      { name: 'a plain footer', overflowY: 'visible', resizeFirst: false },
      { name: 'a footer with overflow auto', overflowY: 'auto', resizeFirst: false },
      { name: 'a footer after an earlier viewport resize', overflowY: 'auto', resizeFirst: true },
    ] as const)(
      'restores the header and lifts $name before innerHeight recovers',
      async ({ overflowY, resizeFirst }) => {
        const page = mockPannablePage();
        try {
          await render(
            <TestDrawer>
              <Footer overflowY={overflowY} />
            </TestDrawer>,
          );
          const field = screen.getByRole('textbox');
          const header = screen.getByTestId('header');
          expect(header.getBoundingClientRect().top).toBe(20);
          expect(field.getBoundingClientRect().bottom).toBe(780);

          await act(async () => {
            field.focus();
            if (resizeFirst) {
              page.resizeForKeyboard();
              await flushAnimationFrames(1);
            }
            page.panToKeyboard();
            await flushAnimationFrames(2);
          });

          expect(header.getBoundingClientRect().top).toBe(20);
          expect(field.getBoundingClientRect().bottom).toBe(480);
          expect(field).toHaveFocus();
          expect(window.innerHeight).toBe(500);
          expect(
            screen.getByTestId('viewport').style.getPropertyValue('--drawer-keyboard-inset'),
          ).toBe('300px');
        } finally {
          page.restore();
        }
      },
    );

    it('lets the user scroll to later fields when the first field is already visible', async () => {
      const page = mockPannablePage();
      try {
        await render(
          <TestDrawer height={480}>
            <Drawer.Content
              data-testid="scroll"
              style={{ height: 420, overflowY: 'auto', boxSizing: 'border-box' }}
            >
              <input style={{ display: 'block', height: 40 }} />
              <div style={{ height: 300 }} />
              <input style={{ display: 'block', height: 40 }} />
            </Drawer.Content>
          </TestDrawer>,
        );
        const scroll = screen.getByTestId('scroll');
        const [first, last] = screen.getAllByRole('textbox');
        expect(scroll.scrollHeight).toBe(scroll.clientHeight);

        await act(async () => {
          first.focus();
          page.resizeForKeyboard();
          await flushAnimationFrames(2);
        });

        const bottom = window.visualViewport!.height;
        expect(first).toHaveFocus();
        expect(first.getBoundingClientRect().bottom).toBeLessThan(bottom);
        expect(last.getBoundingClientRect().bottom).toBeGreaterThan(bottom);
        scroll.scrollTop = scroll.scrollHeight;
        expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom);
      } finally {
        page.restore();
      }
    });

    it('reveals the field when the page gets too short to return to its opening scroll', async () => {
      const layoutHeight = window.innerHeight;
      const keyboardTop = layoutHeight - 300;
      const visualViewport = mockVisualViewport(layoutHeight);
      const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY')!;
      const originalScrollTo: (options: ScrollToOptions) => void = window.scrollTo.bind(window);
      const scrollToSpy = vi.spyOn(window, 'scrollTo');

      function TestPage(props: { open: boolean; pageHeight: number }) {
        return (
          <React.Fragment>
            <div style={{ height: props.pageHeight }} />
            <Drawer.Root open={props.open}>
              <Drawer.VirtualKeyboardProvider>
                <Drawer.Portal>
                  <Drawer.Viewport style={{ position: 'fixed', inset: 0 }}>
                    <Drawer.Popup style={{ height: '100%' }}>
                      <Drawer.Content style={{ height: '100%', overflowY: 'auto' }}>
                        <div style={{ height: layoutHeight - 60 }} />
                        <input style={{ display: 'block', height: 40 }} />
                        <div style={{ height: 400 }} />
                      </Drawer.Content>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.VirtualKeyboardProvider>
            </Drawer.Root>
          </React.Fragment>
        );
      }

      try {
        const { setProps } = await render(<TestPage open={false} pageHeight={4000} />);
        window.scrollTo(0, 2000);
        await setProps({ open: true, pageHeight: 4000 });
        expect(window.scrollY).toBe(2000);
        await setProps({ open: true, pageHeight: layoutHeight + 300 });
        expect(window.scrollY).toBeLessThan(2000);

        // Safari reports the requested position until it clamps the scroll on the next frame.
        let requestedScrollY: number | undefined;
        Object.defineProperty(window, 'scrollY', {
          configurable: true,
          get: () => requestedScrollY ?? scrollYDescriptor.get!.call(window),
        });
        scrollToSpy.mockImplementation(((options: ScrollToOptions) => {
          originalScrollTo(options);
          requestedScrollY = options.top;
          requestAnimationFrame(() => {
            requestedScrollY = undefined;
          });
        }) as typeof window.scrollTo);

        const field = screen.getByRole('textbox');
        await act(async () => {
          field.focus({ preventScroll: true });
          visualViewport.resize(keyboardTop);
        });
        expect(field.getBoundingClientRect().bottom).toBeGreaterThan(keyboardTop);

        await waitFor(() => {
          expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(keyboardTop);
        });
        // The page can't be restored, so it must not be retried on every frame.
        scrollToSpy.mockClear();
        await flushAnimationFrames(5);
        expect(scrollToSpy).not.toHaveBeenCalled();
      } finally {
        scrollToSpy.mockRestore();
        Object.defineProperty(window, 'scrollY', scrollYDescriptor);
        visualViewport.restore();
      }
    });

    it('keeps the scroll padding while the body transitions into overflow', async () => {
      const page = mockPannablePage();
      vi.useFakeTimers();
      try {
        await render(
          <TestDrawer height={480}>
            <Drawer.Content
              data-testid="scroll"
              style={{
                height: 420,
                overflowY: 'auto',
                boxSizing: 'border-box',
                transition: 'padding-bottom 1s linear 1s',
              }}
            >
              <div style={{ height: 200 }} />
              <input style={{ display: 'block', height: 40 }} />
            </Drawer.Content>
          </TestDrawer>,
        );
        const scroll = screen.getByTestId('scroll');
        const field = screen.getByRole('textbox');
        await act(async () => {
          page.resizeForKeyboard();
          field.focus();
          vi.advanceTimersToNextFrame();
        });

        const [transition] = scroll.getAnimations();
        transition.currentTime = 1250;
        expect(scroll.scrollHeight).toBe(scroll.clientHeight);
        expect(field.getBoundingClientRect().bottom).toBeGreaterThan(500);
        // Realign before the padding is large enough to make the body scrollable.
        await act(async () => {
          page.resizeForKeyboard();
          vi.advanceTimersToNextFrame();
        });
        expect(scroll.getAnimations()).toContain(transition);
        transition.finish();
        await act(async () => {
          vi.advanceTimersByTime(300);
        });
        vi.useRealTimers();
        await waitFor(() => {
          expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(500);
        });
      } finally {
        vi.useRealTimers();
        page.restore();
      }
    });

    it.each([
      { name: 'a flush footer', overflowY: 'auto', lift: 'padding-bottom', bleed: 0 },
      {
        name: 'a footer extending below the viewport',
        overflowY: 'auto',
        lift: 'padding-bottom',
        bleed: 48,
      },
      { name: 'a footer moved with bottom', overflowY: 'visible', lift: 'bottom', bleed: 0 },
      { name: 'a footer moved with transform', overflowY: 'visible', lift: 'transform', bleed: 0 },
    ] as const)('undoes the pan as $name starts lifting the field', async (testCase) => {
      const { overflowY, lift, bleed } = testCase;
      const page = mockPannablePage();
      vi.useFakeTimers();
      try {
        await render(
          <TestDrawer>
            <Footer
              overflowY={overflowY}
              transition={`${lift} 1s linear 1s`}
              bleed={bleed}
              lift={lift}
            />
          </TestDrawer>,
        );
        const field = screen.getByRole('textbox');
        const footer = screen.getByTestId('footer');
        const padding = footer.style.paddingBottom;
        expect(field.getBoundingClientRect().bottom).toBe(780);

        await act(async () => {
          field.focus();
          page.panToKeyboard();
          vi.advanceTimersToNextFrame();
          vi.advanceTimersToNextFrame();
        });

        // Safari can leave the footer stationary for several frames. Drive its actual
        // transition to a known point without relying on the runner's frame rate.
        const [transition] = footer.getAnimations();
        expect(window.scrollY).toBe(300);
        expect(field.getBoundingClientRect().bottom).toBe(480);
        await act(async () => {
          // Most of the footer is visible, but the field still overlaps the keyboard.
          transition.currentTime = 1900;
          vi.advanceTimersToNextFrame();
        });

        expect(window.scrollY).toBe(0);
        expect(footer.style.paddingBottom).toBe(padding);
        transition.finish();
        expect(field.getBoundingClientRect().bottom).toBe(480);
      } finally {
        vi.useRealTimers();
        page.restore();
      }
    });

    it.each([
      { name: 'transform', property: 'transform', value: 'translateY(-12px)' },
      { name: 'padding', property: 'paddingBottom', value: '12px' },
    ] as const)(
      'keeps the native pan when a $name transition only lifts the field a few pixels',
      async ({ property, value }) => {
        const page = mockPannablePage();
        vi.useFakeTimers();
        try {
          await render(
            <TestDrawer height={240}>
              <div
                data-testid="form"
                style={{ position: 'absolute', bottom: 0, transition: 'all 1s linear 1s' }}
              >
                <input />
              </div>
            </TestDrawer>,
          );
          const field = screen.getByRole('textbox');
          const form = screen.getByTestId('form');
          const top = field.getBoundingClientRect().top;
          expect(top).toBeGreaterThan(500);
          await act(async () => {
            field.focus();
            form.style[property] = value;
            page.panToKeyboard();
            vi.advanceTimersToNextFrame();
          });
          expect(window.scrollY).toBe(300);
          const [transition] = form.getAnimations();
          await act(async () => {
            transition.currentTime = 1500;
            vi.advanceTimersToNextFrame();
            transition.finish();
            vi.advanceTimersToNextFrame();
          });
          expect(field).toHaveFocus();
          expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(500);
          expect(window.scrollY).toBe(300);
          expect(field.getBoundingClientRect().top).toBe(top - 300 - 12);
        } finally {
          vi.useRealTimers();
          page.restore();
        }
      },
    );

    it.each([
      { name: 'a short popup', height: 240, plain: true },
      { name: 'a plain form with a visible header', height: 360, plain: true },
      { name: 'a body below the keyboard', height: 340 },
      { name: 'a body with less space than the field needs', height: 400, fieldHeight: 88 },
      { name: 'a content-box scroller at its limit', height: 480, contentBox: true, overflow: 360 },
      {
        name: 'a content-box scroller after an earlier resize',
        height: 480,
        contentBox: true,
        resizeFirst: true,
      },
      { name: 'a border-box scroller at its limit', height: 480, overflow: 360, expectedPan: 0 },
      { name: 'a body with no initial overflow', height: 480, expectedPan: 0 },
    ])(
      'keeps the focused field visible in $name',
      async ({
        height,
        plain,
        fieldHeight = 40,
        contentBox,
        resizeFirst,
        overflow = 0,
        expectedPan = 300,
      }) => {
        const page = mockPannablePage();
        try {
          const bodyHeight = height - 60;
          await render(
            <TestDrawer height={height}>
              <Drawer.Content
                data-testid="scroll"
                style={{
                  height: bodyHeight,
                  overflowY: plain ? 'visible' : 'auto',
                  boxSizing: contentBox ? 'content-box' : 'border-box',
                }}
              >
                <div style={{ height: bodyHeight + overflow - fieldHeight - 20 }} />
                <textarea
                  style={{ display: 'block', height: fieldHeight, boxSizing: 'border-box' }}
                />
                <div style={{ height: 20 }} />
              </Drawer.Content>
            </TestDrawer>,
          );
          const field = screen.getByRole('textbox');
          const scroll = screen.getByTestId('scroll');
          // Safari scrolls the body to the last field before panning the page.
          scroll.scrollTop = scroll.scrollHeight;
          expect(scroll.scrollTop).toBe(overflow);
          expect(field.getBoundingClientRect().bottom).toBe(780);
          await act(async () => {
            field.focus();
            if (resizeFirst) {
              page.resizeForKeyboard();
              await flushAnimationFrames(1);
            }
            page.panToKeyboard();
            await flushAnimationFrames(3);
          });

          expect(field).toHaveFocus();
          expect(window.scrollY).toBe(expectedPan);
          await waitFor(() => {
            expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(
              window.visualViewport!.height,
            );
          });
          expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(
            scroll.getBoundingClientRect().top,
          );
          expect(
            screen.getByTestId('viewport').style.getPropertyValue('--drawer-keyboard-inset'),
          ).toBe(`${300 - expectedPan}px`);
        } finally {
          page.restore();
        }
      },
    );

    it('allows native caret placement while a short drawer stays panned', async () => {
      const page = mockPannablePage();
      try {
        await render(
          <TestDrawer height={240}>
            <input defaultValue="Delivery note" />
          </TestDrawer>,
        );
        const field = screen.getByRole('textbox');
        await act(async () => {
          field.focus();
          page.panToKeyboard();
          await flushAnimationFrames(2);
        });
        expect(field).toHaveFocus();
        expect(window.scrollY).toBe(300);

        const rect = field.getBoundingClientRect();
        const point = { clientX: rect.left + 10, clientY: rect.top + 10 };
        const touchEnd = createNativeTouchEnd(field, point);
        fireTouch(field, 'touchstart', { identifier: 1, ...point });
        await act(async () => {
          field.dispatchEvent(touchEnd);
        });

        expect(touchEnd.defaultPrevented).toBe(false);
      } finally {
        page.restore();
      }
    });

    it.each([
      { name: 'a non-modal drawer', modal: false, height: 780 },
      { name: 'a short panned modal drawer', modal: true, height: 240 },
    ])(
      'keeps the native reveal when focus moves between fields in $name',
      async ({ modal, height }) => {
        const page = mockPannablePage();

        try {
          await render(
            <TestDrawer modal={modal} height={height}>
              <input data-testid="first" />
              <input data-testid="second" />
            </TestDrawer>,
          );

          const second = screen.getByTestId('second');

          await act(async () => {
            screen.getByTestId('first').focus();
            page.panToKeyboard();
            await flushAnimationFrames(2);
          });

          expect(window.scrollY).toBe(300);
          // The page already sits above the keyboard, so an inset would lift the footer twice.
          expect(
            screen.getByTestId('viewport').style.getPropertyValue('--drawer-keyboard-inset'),
          ).toBe('0px');

          // Overriding the geometry of the incoming field on `focusout` suppresses the reveal.
          let transformDuringFocusChange: string | null = null;
          const onFocusOut = () => {
            transformDuringFocusChange = second.style.transform;
          };
          document.addEventListener('focusout', onFocusOut);

          try {
            await act(async () => {
              second.focus();
            });
          } finally {
            document.removeEventListener('focusout', onFocusOut);
          }

          expect(second).toHaveFocus();
          expect(transformDuringFocusChange).toBe('');
        } finally {
          page.restore();
        }
      },
    );
  });

  it.skipIf(isJSDOM).each(['explicit', 'implicit'])(
    'preserves preventScroll after activating an %s label with no input focused',
    async (association) => {
      const field = <input data-testid="input" id="note" type="text" />;
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <label
                    data-testid="label"
                    htmlFor={association === 'explicit' ? 'note' : undefined}
                  >
                    <span data-testid="label-text">Note</span>
                    {association === 'implicit' && field}
                  </label>
                  {association === 'explicit' && field}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const label = screen.getByTestId('label');
      const input = screen.getByTestId('input');
      const labelText = screen.getByTestId('label-text');
      expect(input).not.toHaveFocus();
      const focusSpy = vi.spyOn(input, 'focus');
      const onFocus = vi.fn();
      const onBlur = vi.fn();
      input.addEventListener('focus', onFocus);
      input.addEventListener('blur', onBlur);
      const inputClickEvents: MouseEvent[] = [];
      let focusCallsDuringActivation = 0;
      input.addEventListener('click', (clickEvent) => {
        inputClickEvents.push(clickEvent);
        focusCallsDuringActivation = focusSpy.mock.calls.length;
      });
      const labelClickEvents: MouseEvent[] = [];
      label.addEventListener('click', (clickEvent) => {
        if (clickEvent.target === labelText) {
          labelClickEvents.push(clickEvent);
        }
      });
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => labelText;

      try {
        fireTouch(labelText, 'touchstart', { identifier: 1, clientX: 24, clientY: 48 });

        const touchEnd = createNativeTouchEnd(labelText, { clientX: 24, clientY: 48 });

        await act(async () => {
          labelText.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
        expect(labelClickEvents).toHaveLength(1);
        expect(labelClickEvents[0].clientX).toBe(24);
        expect(labelClickEvents[0].clientY).toBe(48);
        expect(labelClickEvents[0].detail).toBe(1);
        expect(labelClickEvents[0].defaultPrevented).toBe(false);
        expect(inputClickEvents).toHaveLength(1);
        // WebKit's label default action refocuses without preventScroll after forwarding
        // the click. Reapply it after activation without emitting a new focus/blur cycle.
        expect(focusCallsDuringActivation).toBe(1);
        expect(focusSpy).toHaveBeenCalledTimes(2);
        expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true });
        expect(onFocus).toHaveBeenCalledTimes(1);
        expect(onBlur).not.toHaveBeenCalled();
        expect(input).toHaveFocus();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)('preserves a focus change from a label click handler', async () => {
    const otherRef = React.createRef<HTMLButtonElement>();
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup initialFocus={false}>
                <label data-testid="label" htmlFor="note">
                  Note
                </label>
                <input data-testid="input" id="note" />
                <button ref={otherRef} type="button">
                  Other
                </button>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const label = screen.getByTestId('label');
    const input = screen.getByTestId('input');
    label.addEventListener('click', (event) => {
      event.preventDefault();
      otherRef.current?.focus();
    });
    const focusSpy = vi.spyOn(input, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => label;

    try {
      fireTouch(label, 'touchstart', { identifier: 1, clientX: 24, clientY: 48 });
      const touchEnd = createNativeTouchEnd(label, { clientX: 24, clientY: 48 });
      await act(async () => {
        label.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(otherRef.current).toHaveFocus();
      expect(focusSpy).toHaveBeenCalledTimes(1);
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)('focuses a contentEditable element on touchend', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <div data-testid="editor" contentEditable suppressContentEditableWarning>
                  Edit me
                </div>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const editor = screen.getByTestId('editor');
    const focusSpy = vi.spyOn(editor, 'focus');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => editor;

    try {
      fireTouch(editor, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

      const touchEnd = createNativeTouchEnd(editor, { clientX: 0, clientY: 0 });

      await act(async () => {
        editor.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(true);
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      focusSpy.mockRestore();
    }
  });

  it.skipIf(isJSDOM)(
    'focuses the editing host when tapping a nested element inside a contentEditable',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <div data-testid="editor" contentEditable suppressContentEditableWarning>
                    <span data-testid="inner">Edit me</span>
                  </div>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const editor = screen.getByTestId('editor');
      const inner = screen.getByTestId('inner');
      const originalElementFromPoint = document.elementFromPoint;
      // Taps on rich-text content land on inherited-editable descendants, which are
      // not focusable themselves; the editing host must receive focus instead.
      document.elementFromPoint = () => inner;

      try {
        fireTouch(inner, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(inner, { clientX: 0, clientY: 0 });

        await act(async () => {
          inner.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(editor).toHaveFocus();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
      }
    },
  );

  it.skipIf(isJSDOM)(
    'probes nearby points to resolve a keyboard input retargeted on touchend',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <div data-testid="wrapper" style={{ padding: 20 }}>
                    <input data-testid="input" type="text" />
                  </div>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const wrapper = screen.getByTestId('wrapper');
      const input = screen.getByTestId('input');
      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      // The tap point resolves to the wrapper; only a point 16px below resolves to the input,
      // so the input can only be found via the hit-slop probe (not the native event target).
      document.elementFromPoint = ((x: number, y: number) =>
        y === 16 ? input : wrapper) as typeof document.elementFromPoint;

      try {
        fireTouch(wrapper, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(wrapper, { clientX: 0, clientY: 0 });

        await act(async () => {
          wrapper.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not focus a keyboard input when the touch moves past the tap threshold',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');
      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        // Moving past INPUT_TAP_MOVE_THRESHOLD (10px) marks the gesture as a scroll, not a tap.
        fireTouch(input, 'touchmove', { identifier: 1, clientX: 0, clientY: 80 });

        const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 80 });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();

        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });
        fireTouch(input, 'touchmove', { identifier: 1, clientX: 0, clientY: 5 });
        const shortMoveTouchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 5 });
        await act(async () => {
          input.dispatchEvent(shortMoveTouchEnd);
          await flushMicrotasks();
        });

        expect(shortMoveTouchEnd.defaultPrevented).toBe(true);
        expect(input).toHaveFocus();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'restores the previous scroll slack when focus moves to a different scroll container',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup>
                    <div
                      data-testid="scroll1"
                      style={{ height: 200, overflowY: 'auto', paddingBottom: 10 }}
                    >
                      <div style={{ height: 600 }} />
                      <input data-testid="input1" type="text" />
                    </div>
                    <div
                      data-testid="scroll2"
                      style={{ height: 200, overflowY: 'auto', paddingBottom: 10 }}
                    >
                      <div style={{ height: 600 }} />
                      <input data-testid="input2" type="text" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll1 = screen.getByTestId('scroll1');
        const scroll2 = screen.getByTestId('scroll2');
        const input1 = screen.getByTestId('input1');
        const input2 = screen.getByTestId('input2');

        const rectFor = (top: number) => () =>
          ({
            top,
            bottom: top + 40,
            height: 40,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          }) as DOMRect;

        for (const scroll of [scroll1, scroll2]) {
          Object.defineProperties(scroll, {
            clientHeight: { configurable: true, value: 200 },
            scrollHeight: { configurable: true, value: 800 },
          });
        }
        // Both containers extend below the reduced viewport bottom (500), so each needs slack.
        scroll1.getBoundingClientRect = rectFor(520);
        scroll2.getBoundingClientRect = rectFor(560);
        input1.getBoundingClientRect = rectFor(540);
        input2.getBoundingClientRect = rectFor(580);

        await act(async () => {
          input1.focus();
          visualViewport.resize(500);
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll1.style.paddingBottom)).toBeGreaterThan(10);
        });

        await act(async () => {
          input2.focus();
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll2.style.paddingBottom)).toBeGreaterThan(10);
        });
        expect(scroll1.style.paddingBottom).toBe('10px');
        expect(scroll1.style.overflowAnchor).toBe('');
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'does not steal a tap that lands on an interactive element near a keyboard input',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                  <button data-testid="clear" type="button">
                    Clear
                  </button>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');
      const clear = screen.getByTestId('clear');
      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      // The tap lands exactly on the button; only the hit-slop probe points
      // resolve to the input. The probe must not steal the button's tap.
      document.elementFromPoint = ((x: number, y: number) =>
        x === 0 && y === 0 ? clear : input) as typeof document.elementFromPoint;

      try {
        fireTouch(clear, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(clear, { clientX: 0, clientY: 0 });

        await act(async () => {
          clear.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)('preserves native taps on keyboard inputs while pinch-zoomed', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(800);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <input data-testid="input" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');
      const focusSpy = vi.spyOn(input, 'focus');
      const originalElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => input;

      await act(async () => {
        visualViewport.setScale(1.5);
      });

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });

        const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 0 });

        await act(async () => {
          input.dispatchEvent(touchEnd);
          await flushMicrotasks();
        });

        expect(touchEnd.defaultPrevented).toBe(false);
        expect(focusSpy).not.toHaveBeenCalled();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        focusSpy.mockRestore();
      }
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'restores slack from a removed scroll container before adjusting a new one',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(500);

      try {
        await render(
          <Drawer.Root open modal={false}>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup initialFocus={false}>
                    <div data-testid="scroll1" style={{ overflowY: 'auto', paddingBottom: 10 }}>
                      <input data-testid="input1" type="text" />
                    </div>
                    <div data-testid="scroll2" style={{ overflowY: 'auto' }}>
                      <input data-testid="input2" type="text" />
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const scroll1 = screen.getByTestId('scroll1');
        const scroll2 = screen.getByTestId('scroll2');
        const input1 = screen.getByTestId('input1');
        const input2 = screen.getByTestId('input2');
        const rect = (top: number, bottom: number) =>
          ({
            top,
            bottom,
            height: bottom - top,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: top,
            toJSON: () => {},
          }) as DOMRect;

        for (const scroll of [scroll1, scroll2]) {
          Object.defineProperties(scroll, {
            clientHeight: { configurable: true, value: 200 },
            scrollHeight: { configurable: true, value: 800 },
          });
          scroll.getBoundingClientRect = () => rect(300, 700);
        }
        input1.getBoundingClientRect = () => rect(620, 660);
        input2.getBoundingClientRect = () => rect(620, 660);

        await act(async () => {
          input1.focus();
          visualViewport.resize(500);
        });
        await waitFor(() => {
          expect(Number.parseFloat(scroll1.style.paddingBottom)).toBeGreaterThan(10);
        });

        Object.defineProperty(scroll1, 'isConnected', { configurable: true, value: false });
        await act(async () => {
          input2.focus();
        });

        await waitFor(() => {
          expect(Number.parseFloat(scroll2.style.paddingBottom)).toBeGreaterThan(0);
        });
        expect(scroll1.style.paddingBottom).toBe('10px');
        expect(scroll1.style.overflowAnchor).toBe('');
      } finally {
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)('clears inset and slack when the focused field is removed', async () => {
    const restoreInnerHeight = mockWindowInnerHeight(800);
    const visualViewport = mockVisualViewport(500);

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup initialFocus={false}>
                  <div data-testid="scroll" style={{ overflowY: 'auto', paddingBottom: 10 }}>
                    <input data-testid="input" type="text" />
                  </div>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const viewport = screen.getByTestId('viewport');
      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');
      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 200 },
        scrollHeight: { configurable: true, value: 800 },
      });
      scroll.getBoundingClientRect = () =>
        ({ top: 300, bottom: 700, left: 0, right: 320, width: 320, height: 400 }) as DOMRect;
      input.getBoundingClientRect = () =>
        ({ top: 620, bottom: 660, left: 0, right: 320, width: 320, height: 40 }) as DOMRect;

      await act(async () => {
        input.focus();
        visualViewport.resize(500);
      });
      await waitFor(() => {
        expect(Number.parseFloat(scroll.style.paddingBottom)).toBeGreaterThan(10);
      });

      const nativeContains = viewport.contains.bind(viewport);
      viewport.contains = (candidate) => (candidate === input ? false : nativeContains(candidate));
      await act(async () => {
        visualViewport.resize(490);
        await flushAnimationFrames(2);
      });

      expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
      expect(scroll.style.paddingBottom).toBe('10px');
    } finally {
      visualViewport.restore();
      restoreInnerHeight();
    }
  });

  it.skipIf(isJSDOM)(
    'captures an initially focused input without attempting an unnecessary page restore',
    async () => {
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(500);
      const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

      try {
        await render(
          <Drawer.Root open>
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport data-testid="viewport">
                  <Drawer.Popup initialFocus={false}>
                    <input autoFocus data-testid="input" type="text" />
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        expect(screen.getByTestId('input')).toHaveFocus();
        await waitFor(() => {
          expect(
            screen.getByTestId('viewport').style.getPropertyValue('--drawer-keyboard-inset'),
          ).toBe('300px');
        });
        expect(scrollToSpy).not.toHaveBeenCalled();
      } finally {
        scrollToSpy.mockRestore();
        visualViewport.restore();
        restoreInnerHeight();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'ignores a directly captured touch target while a closed drawer remains mounted',
    async () => {
      const originalElementFromPoint = document.elementFromPoint;

      try {
        await render(
          <Drawer.Root
            defaultOpen
            modal={false}
            onOpenChange={(nextOpen, eventDetails) => {
              if (!nextOpen) {
                eventDetails.preventUnmountOnClose();
              }
            }}
          >
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup initialFocus={false} data-testid="popup">
                    <DirectVirtualKeyboardTouchTarget />
                    <Drawer.Close>Close</Drawer.Close>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>,
        );

        const input = screen.getByTestId('input');
        document.elementFromPoint = () => input;

        await act(async () => {
          screen.getByRole('button', { name: 'Close' }).click();
        });
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-closed', '');
        });

        fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });
        fireTouch(input, 'touchmove', { touches: [] });
        input.dispatchEvent(createNativeTouchEnd(input, { clientX: 0, clientY: 0 }));

        expect(input).not.toHaveFocus();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
      }
    },
  );

  it.skipIf(isJSDOM)('does not focus a lift-point target outside the drawer', async () => {
    await render(
      <div>
        <input data-testid="outside" type="text" />
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <input data-testid="inside" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>
      </div>,
    );

    const inside = screen.getByTestId('inside');
    const outside = screen.getByTestId('outside');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => outside;

    try {
      fireTouch(inside, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });
      inside.dispatchEvent(createNativeTouchEnd(inside, { clientX: 0, clientY: 0 }));

      expect(inside).not.toHaveFocus();
      expect(outside).not.toHaveFocus();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
    }
  });

  it.skipIf(isJSDOM)('falls back to the touch target when point lookup misses', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup initialFocus={false}>
                <input data-testid="input" type="text" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => null;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });
      const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 0 });
      input.dispatchEvent(touchEnd);

      expect(touchEnd.defaultPrevented).toBe(true);
      expect(input).toHaveFocus();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
    }
  });

  it.skipIf(isJSDOM)(
    'uses the remaining touch and MouseEvent fallback for keyboard taps',
    async () => {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <input data-testid="input" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const input = screen.getByTestId('input');
      const originalElementFromPoint = document.elementFromPoint;
      const pointerEventDescriptor = Object.getOwnPropertyDescriptor(window, 'PointerEvent');
      document.elementFromPoint = () => null;
      Object.defineProperty(window, 'PointerEvent', { configurable: true, value: undefined });

      try {
        fireTouch(input, 'touchstart', { identifier: 1, clientX: 10, clientY: 20 });
        const touchEnd = new Event('touchend', { bubbles: true, cancelable: true });
        Object.defineProperties(touchEnd, {
          changedTouches: { configurable: true, value: [] },
          touches: {
            configurable: true,
            value: [{ identifier: 1, target: input, clientX: 10, clientY: 20 }],
          },
        });
        input.dispatchEvent(touchEnd);

        expect(touchEnd.defaultPrevented).toBe(true);
        expect(input).toHaveFocus();
      } finally {
        document.elementFromPoint = originalElementFromPoint;
        if (pointerEventDescriptor) {
          Object.defineProperty(window, 'PointerEvent', pointerEventDescriptor);
        }
      }
    },
  );

  it.skipIf(isJSDOM)('ignores a keyboard tap whose native target is not an element', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup initialFocus={false}>
                <input data-testid="input" type="text" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => null;

    try {
      fireTouch(input, 'touchstart', { identifier: 1, clientX: 10, clientY: 20 });
      const touchEnd = createNativeTouchEnd(input, { clientX: 10, clientY: 20 });
      touchEnd.composedPath = () => [window];
      input.dispatchEvent(touchEnd);

      expect(touchEnd.defaultPrevented).toBe(false);
      expect(input).not.toHaveFocus();
    } finally {
      document.elementFromPoint = originalElementFromPoint;
    }
  });

  it.skipIf(isJSDOM)('ignores touchend without a lift coordinate', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.VirtualKeyboardProvider>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup initialFocus={false}>
                <input data-testid="input" type="text" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.VirtualKeyboardProvider>
      </Drawer.Root>,
    );

    const input = screen.getByTestId('input');
    fireTouch(input, 'touchstart', { identifier: 1, clientX: 10, clientY: 20 });
    await act(async () => {
      const touchEnd = new Event('touchend', { bubbles: true, cancelable: true });
      Object.defineProperties(touchEnd, {
        changedTouches: { configurable: true, value: [] },
        touches: { configurable: true, value: [] },
      });
      input.dispatchEvent(touchEnd);
      await flushMicrotasks();
    });

    expect(input).not.toHaveFocus();
  });

  it.skipIf(isJSDOM)('does not align inputs when visualViewport is unavailable', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });

    try {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup initialFocus={false}>
                  <input data-testid="input" type="text" />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      await act(async () => {
        screen.getByTestId('input').focus();
        await flushAnimationFrames(2);
      });

      expect(screen.getByTestId('viewport').style.getPropertyValue('--drawer-keyboard-inset')).toBe(
        '0px',
      );
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'visualViewport', originalDescriptor);
      }
    }
  });

  describe.skipIf(isJSDOM)('textarea caret', () => {
    const TEXT = 'Some existing text';

    async function renderTextarea(props: React.ComponentProps<'textarea'>, container?: ShadowRoot) {
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal container={container}>
              <Drawer.Viewport>
                <Drawer.Popup initialFocus={false}>
                  <label htmlFor="note" data-testid="label">
                    Note
                  </label>
                  <textarea
                    id="note"
                    data-testid="textarea"
                    style={{
                      display: 'block',
                      width: 300,
                      height: 100,
                      padding: 0,
                      border: 0,
                      font: '20px/25px monospace',
                    }}
                    {...props}
                  />
                  <span data-testid="five-characters" style={{ font: '20px/25px monospace' }}>
                    12345
                  </span>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );
    }

    async function tap(
      target: HTMLElement,
      offsetX: number,
      offsetY: number,
      duringTouch?: () => void,
    ) {
      const rect = target.getBoundingClientRect();
      const point = { clientX: rect.left + offsetX, clientY: rect.top + offsetY };
      const touchEnd = createNativeTouchEnd(target, point);

      fireTouch(target, 'touchstart', { identifier: 1, ...point });
      await act(async () => {
        duringTouch?.();
        target.dispatchEvent(touchEnd);
        await flushMicrotasks();
      });

      expect(touchEnd.defaultPrevented).toBe(true);
    }

    function getSelectionRange(textarea: HTMLTextAreaElement) {
      return [textarea.selectionStart, textarea.selectionEnd];
    }

    it('places the caret after the text when tapping to the right of it', async () => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');

      await tap(textarea, 280, 12);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([TEXT.length, TEXT.length]);
    });

    it('places the caret at the tapped position, replacing the previous one', async () => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      textarea.setSelectionRange(10, 12);
      // Without `caretPositionFromPoint` (Safari < 26.2) the selection is collapsed instead.
      const expected = 'caretPositionFromPoint' in document ? 5 : 12;

      await tap(textarea, screen.getByTestId('five-characters').getBoundingClientRect().width, 12);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([expected, expected]);
    });

    it.each([
      { name: 'unfocused', focused: false, start: 0, end: 0 },
      { name: 'unfocused with the word selected', focused: false, start: 5, end: 13 },
      { name: 'focused at the start of the word', focused: true, start: 5, end: 5 },
      { name: 'focused at the end of the word', focused: true, start: 13, end: 13 },
    ])('keeps a long-press selection when initially $name', async ({ focused, start, end }) => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      await act(async () => {
        textarea.focus();
        textarea.setSelectionRange(start, end);
        if (!focused) {
          textarea.blur();
        }
      });
      expect(document.activeElement === textarea).toBe(focused);
      expect(getSelectionRange(textarea)).toEqual([start, end]);

      // Safari selects the word before touchend, even when the keyboard is still closed.
      await tap(textarea, 100, 12, () => {
        textarea.focus();
        textarea.setSelectionRange(5, 13);
      });

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([5, 13]);
    });

    it('collapses an unchanged selection when reopening the keyboard', async () => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      await act(async () => {
        textarea.focus();
        textarea.setSelectionRange(5, 13);
      });
      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([5, 13]);

      await tap(textarea, 280, 12);

      const offset = 'caretPositionFromPoint' in document ? TEXT.length : 13;
      expect(getSelectionRange(textarea)).toEqual([offset, offset]);
    });

    it('does not place the caret in the wrong line of a multi-line text', async () => {
      const value = 'First line\nSecond line\nThird line';
      await renderTextarea({ defaultValue: value });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      // WebKit reports the offset within the tapped line, so the caret goes after the text.
      const expected = platform.engine.webkit ? value.length : 'First line\nSecond line'.length;

      await tap(textarea, 280, 37);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([expected, expected]);
    });

    it('keeps a selection made in an onFocus handler', async () => {
      await renderTextarea({
        defaultValue: TEXT,
        onFocus: (event) => event.currentTarget.select(),
      });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');

      await tap(textarea, 280, 12);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([0, TEXT.length]);
    });

    it.each([
      { name: 'appends to untouched text', start: 0, end: 0, expected: TEXT.length },
      { name: 'keeps the previous caret', start: 4, end: 4, expected: 4 },
      { name: 'collapses the previous selection', start: 1, end: 4, expected: 4 },
    ])('$name when the browser cannot look up the position', async ({ start, end, expected }) => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      textarea.setSelectionRange(start, end);
      Object.defineProperty(document, 'caretPositionFromPoint', {
        configurable: true,
        value: undefined,
      });

      try {
        await tap(textarea, 1, 12);
      } finally {
        Reflect.deleteProperty(document, 'caretPositionFromPoint');
      }

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([expected, expected]);
    });

    it.each([
      { name: 'into', within: false },
      { name: 'within', within: true },
    ])('places the caret at the tap when focus moves $name a shadow root', async ({ within }) => {
      const host = document.createElement('div');
      document.body.append(host);

      try {
        const shadowRoot = host.attachShadow({ mode: 'open' });
        await renderTextarea({ defaultValue: TEXT }, shadowRoot);
        const textarea = shadowRoot.querySelector('textarea')!;
        const previousInput = document.createElement('input');
        textarea.after(previousInput);
        if (within) {
          await act(async () => previousInput.focus());
        }
        expect(shadowRoot.activeElement).toBe(within ? previousInput : null);

        const fiveCharacters = shadowRoot.querySelector('[data-testid="five-characters"]')!;
        await tap(textarea, fiveCharacters.getBoundingClientRect().width, 12);

        const expected = 'caretPositionFromPoint' in document ? 5 : TEXT.length;
        expect(shadowRoot.activeElement).toBe(textarea);
        expect(getSelectionRange(textarea)).toEqual([expected, expected]);
      } finally {
        host.remove();
      }
    });

    it.each([{ name: 'parent' }, { name: 'document' }])(
      'keeps a selection made in a $name capture listener',
      async ({ name }) => {
        await renderTextarea({ defaultValue: TEXT });
        const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
        const target = name === 'document' ? document : textarea.parentElement!;
        const handleFocus = () => textarea.select();
        target.addEventListener('focus', handleFocus, true);

        try {
          await tap(textarea, 280, 12);
          expect(getSelectionRange(textarea)).toEqual([0, TEXT.length]);
        } finally {
          target.removeEventListener('focus', handleFocus, true);
        }
      },
    );

    it('does not move the caret when leaving the previous input changes the text', async () => {
      await renderTextarea({ defaultValue: '' });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      const previousInput = document.createElement('input');
      textarea.after(previousInput);
      previousInput.addEventListener('blur', () => {
        textarea.value = TEXT;
        textarea.setSelectionRange(TEXT.length, TEXT.length);
      });
      await act(async () => previousInput.focus());
      expect(previousInput).toHaveFocus();

      await tap(textarea, 280, 12);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([TEXT.length, TEXT.length]);
    });

    it('does not blur the textarea when setting the selection focuses it (iOS 18)', async () => {
      const onFocus = vi.fn();
      const onBlur = vi.fn();
      await renderTextarea({ defaultValue: TEXT, onFocus, onBlur });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      const setSelectionRange = textarea.setSelectionRange;
      textarea.setSelectionRange = (...args) => {
        textarea.focus();
        setSelectionRange.apply(textarea, args);
      };

      await tap(textarea, 280, 12);

      expect(getSelectionRange(textarea)).toEqual([TEXT.length, TEXT.length]);
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onBlur).not.toHaveBeenCalled();
    });

    it.each([
      { name: 'initial', offset: 0 },
      { name: 'previous', offset: 4 },
    ])('keeps the $name caret position when tapping the label', async ({ offset }) => {
      await renderTextarea({ defaultValue: TEXT });
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      textarea.setSelectionRange(offset, offset);

      await tap(screen.getByTestId('label'), 5, 5);

      expect(textarea).toHaveFocus();
      expect(getSelectionRange(textarea)).toEqual([offset, offset]);
    });
  });

  describe('layout viewport resized for the keyboard (Chrome on iOS)', () => {
    function renderKeyboardDrawer() {
      return render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport data-testid="viewport">
                <Drawer.Popup>
                  <Drawer.Content
                    data-testid="scroll"
                    style={{ height: 420, overflowY: 'auto', paddingBottom: 20 }}
                  >
                    <div style={{ height: 900 }} />
                    <input data-testid="input" type="text" />
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );
    }

    // New Chrome on iOS shrinks `svh` for the keyboard before resizing the layout viewport.
    function mockSmallViewportHeight(initialHeight: number) {
      const originalDescriptor = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        'offsetHeight',
      )!;
      let smallViewportHeight = initialHeight;

      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        configurable: true,
        get(this: HTMLElement) {
          return this.style.height === '100svh'
            ? smallViewportHeight
            : originalDescriptor.get!.call(this);
        },
      });

      return {
        set(nextHeight: number) {
          smallViewportHeight = nextHeight;
        },
        restore() {
          Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalDescriptor);
        },
      };
    }

    function mockScrollGeometry(scroll: HTMLElement, input: HTMLElement) {
      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 380 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      // The shrunken viewport keeps the scroller above the keyboard.
      scroll.getBoundingClientRect = () => new DOMRect(0, 100, 320, 380);
      input.getBoundingClientRect = () => new DOMRect(0, 650 - scroll.scrollTop, 320, 40);
    }

    it.skipIf(isJSDOM)(
      'applies no keyboard inset or slack when the small viewport follows the keyboard',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        const smallViewport = mockSmallViewportHeight(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const viewport = screen.getByTestId('viewport');
          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          // The scroller lays out inside the layout viewport; against the full-height one, the
          // keyboard would overlap its bottom 220px.
          scroll.getBoundingClientRect = () => new DOMRect(0, window.innerHeight - 500, 320, 420);

          await act(async () => {
            input.focus();
            smallViewport.set(500);
            visualViewport.resize(500);
            vi.advanceTimersToNextFrame();
          });
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
          expect(scroll.style.paddingBottom).toBe('20px');

          await act(async () => {
            innerHeight.resize(650);
            vi.advanceTimersToNextFrame();
          });
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
          expect(scroll.style.paddingBottom).toBe('20px');
        } finally {
          vi.useRealTimers();
          smallViewport.restore();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'aligns the focused field once the layout viewport has shrunk to the visual viewport',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const viewport = screen.getByTestId('viewport');
          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          mockScrollGeometry(scroll, input);
          scroll.scrollTo = (options?: ScrollToOptions | number) => {
            if (typeof options === 'object' && options !== null && options.top !== undefined) {
              scroll.scrollTop = options.top;
            }
          };

          // The visual viewport shrinks first; the layout viewport follows a frame later.
          await act(async () => {
            input.focus({ preventScroll: true });
            scroll.scrollTop = 0;
            visualViewport.resize(500);
            vi.advanceTimersToNextFrame();
          });
          await act(async () => {
            innerHeight.resize(500);
            await vi.advanceTimersByTimeAsync(200);
          });

          const inputRect = input.getBoundingClientRect();
          expect((inputRect.top + inputRect.bottom) / 2).toBeCloseTo((100 + 480) / 2, 0);
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
          expect(scroll.style.paddingBottom).toBe('20px');
        } finally {
          vi.useRealTimers();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'scrolls the focused field once the layout viewport reaches the visual viewport',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        const smallViewport = mockSmallViewportHeight(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          mockScrollGeometry(scroll, input);
          const scrollToSpy = vi.spyOn(scroll, 'scrollTo').mockImplementation(() => {});

          await act(async () => {
            input.focus();
            smallViewport.set(500);
            visualViewport.resize(500);
            vi.advanceTimersToNextFrame();
          });
          // The layout viewport can pause on its way down.
          await act(async () => {
            innerHeight.resize(700);
            vi.advanceTimersToNextFrame();
          });
          await act(async () => {
            innerHeight.resize(600);
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
          });
          expect(scrollToSpy).not.toHaveBeenCalled();

          await act(async () => {
            innerHeight.resize(500);
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
          });
          expect(scrollToSpy).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
          smallViewport.restore();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'waits for the layout viewport to grow to a shorter keyboard before scrolling',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        const smallViewport = mockSmallViewportHeight(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          mockScrollGeometry(scroll, input);
          const scrollToSpy = vi.spyOn(scroll, 'scrollTo').mockImplementation(() => {});

          await act(async () => {
            input.focus();
            smallViewport.set(500);
            visualViewport.resize(500);
            vi.advanceTimersToNextFrame();
          });
          await act(async () => {
            innerHeight.resize(500);
            await vi.advanceTimersByTimeAsync(2000);
          });
          expect(scrollToSpy).toHaveBeenCalledTimes(1);
          scrollToSpy.mockClear();

          // The keyboard gets shorter while staying open; the layout viewport follows later.
          await act(async () => {
            smallViewport.set(540);
            visualViewport.resize(540);
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
          });
          expect(scrollToSpy).not.toHaveBeenCalled();

          await act(async () => {
            innerHeight.resize(540);
            vi.advanceTimersToNextFrame();
            vi.advanceTimersToNextFrame();
          });
          expect(scrollToSpy).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
          smallViewport.restore();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'does not treat a plain resize of both viewports as the software keyboard',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const viewport = screen.getByTestId('viewport');
          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          mockScrollGeometry(scroll, input);
          const scrollToSpy = vi.spyOn(scroll, 'scrollTo').mockImplementation(() => {});

          await act(async () => {
            input.focus();
            await vi.advanceTimersByTimeAsync(100);
          });

          // A window resize (or rotation) moves both viewports together.
          await act(async () => {
            visualViewport.resize(500);
            innerHeight.resize(500);
            await vi.advanceTimersByTimeAsync(200);
          });

          expect(scrollToSpy).not.toHaveBeenCalled();
          expect(['', '0px']).toContain(viewport.style.getPropertyValue('--drawer-keyboard-inset'));
          expect(scroll.style.paddingBottom).toBe('20px');
        } finally {
          vi.useRealTimers();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'clears the keyboard inset and slack once the layout viewport catches up with the visual viewport',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const viewport = screen.getByTestId('viewport');
          const scroll = screen.getByTestId('scroll');
          const input = screen.getByTestId('input');

          // Place the scroller so the keyboard overlaps its bottom 220px.
          let scrollBottom = 720;
          scroll.getBoundingClientRect = () => new DOMRect(0, scrollBottom - 420, 320, 420);

          // Let the alignment passes finish so only the resize can re-measure.
          await act(async () => {
            input.focus();
            visualViewport.resize(500);
            await vi.advanceTimersByTimeAsync(2000);
          });
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('300px');
          expect(scroll.style.paddingBottom).toBe('240px');

          // The layout viewport catches up and the fixed drawer lays out inside it.
          scrollBottom = 480;
          await act(async () => {
            innerHeight.resize(500);
            vi.advanceTimersToNextFrame();
          });
          expect(viewport.style.getPropertyValue('--drawer-keyboard-inset')).toBe('0px');
          expect(scroll.style.paddingBottom).toBe('20px');
        } finally {
          vi.useRealTimers();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );

    it.skipIf(isJSDOM)(
      'preserves native taps while the keyboard is open and refocuses once it closes',
      async () => {
        const innerHeight = mockResizableInnerHeight(800);
        const visualViewport = mockVisualViewport(800);
        vi.useFakeTimers();

        try {
          await renderKeyboardDrawer();

          const input = screen.getByTestId('input');

          const tap = async () => {
            fireTouch(input, 'touchstart', { identifier: 1, clientX: 0, clientY: 0 });
            const touchEnd = createNativeTouchEnd(input, { clientX: 0, clientY: 0 });
            await act(async () => {
              input.dispatchEvent(touchEnd);
            });
            return touchEnd;
          };

          await act(async () => {
            input.focus();
            visualViewport.resize(500);
            vi.advanceTimersToNextFrame();
          });
          await act(async () => {
            innerHeight.resize(500);
            await vi.advanceTimersByTimeAsync(200);
          });

          const focusSpy = vi.spyOn(input, 'focus');
          const originalElementFromPoint = document.elementFromPoint;
          document.elementFromPoint = () => input;

          try {
            // The overlap is gone, but the keyboard is still open.
            expect((await tap()).defaultPrevented).toBe(false);
            expect(focusSpy).not.toHaveBeenCalled();

            await act(async () => {
              visualViewport.resize(800);
              innerHeight.resize(800);
              await vi.advanceTimersByTimeAsync(200);
            });

            expect((await tap()).defaultPrevented).toBe(true);
            expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
          } finally {
            document.elementFromPoint = originalElementFromPoint;
            focusSpy.mockRestore();
          }
        } finally {
          vi.useRealTimers();
          visualViewport.restore();
          innerHeight.restore();
        }
      },
    );
  });

  describe('alignment on Android', () => {
    // Visible band above a 500px keyboard: [300, 500].
    async function renderAlignmentDrawer(inputTop: number, textareaHeight?: number) {
      const inputHeight = textareaHeight ?? 40;
      await render(
        <Drawer.Root open modal={false}>
          <Drawer.VirtualKeyboardProvider>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <Drawer.Content data-testid="scroll" style={{ height: 420, overflowY: 'auto' }}>
                    <div style={{ height: 900 }} />
                    {textareaHeight === undefined ? (
                      <input data-testid="input" type="text" />
                    ) : (
                      <textarea data-testid="input" />
                    )}
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.VirtualKeyboardProvider>
        </Drawer.Root>,
      );

      const scroll = screen.getByTestId('scroll');
      const input = screen.getByTestId('input');

      Object.defineProperties(scroll, {
        clientHeight: { configurable: true, value: 420 },
        scrollHeight: { configurable: true, value: 1200 },
      });
      scroll.getBoundingClientRect = () =>
        ({
          top: 300,
          bottom: 720,
          height: 420,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: 300,
          toJSON: () => {},
        }) as DOMRect;
      input.getBoundingClientRect = () => {
        const top = inputTop - scroll.scrollTop;
        return {
          top,
          bottom: top + inputHeight,
          height: inputHeight,
          left: 0,
          right: 320,
          width: 320,
          x: 0,
          y: top,
          toJSON: () => {},
        } as DOMRect;
      };

      return { scroll, input };
    }

    it.skipIf(isJSDOM).each([
      { name: 'leaves a visible field in place on Android', android: true, expected: [] },
      { name: 'centers a visible field elsewhere', android: false, expected: [50] },
      {
        name: 'reveals a covered field by the minimum distance on Android',
        android: true,
        inputTop: 650,
        expected: [206],
      },
      { name: 'centers a covered field elsewhere', android: false, inputTop: 650, expected: [270] },
      {
        name: 'leaves a tall textarea that fits the visible band in place on Android',
        android: true,
        inputTop: 320,
        textareaHeight: 175,
        expected: [],
      },
      {
        name: 'reveals a covered tall textarea without hiding its bottom on Android',
        android: true,
        inputTop: 350,
        textareaHeight: 190,
        expected: [45],
      },
      {
        name: 'aligns the top of a textarea taller than the visible band on Android',
        android: true,
        inputTop: 350,
        textareaHeight: 300,
        expected: [50],
      },
    ])('$name', async ({ android, inputTop = 430, textareaHeight, expected }) => {
      platformMock.android = android;
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        const { scroll, input } = await renderAlignmentDrawer(inputTop, textareaHeight);
        const scrollToSpy = vi.fn((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        });
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;
        expect(scroll.scrollTop).toBe(0);

        await act(async () => {
          input.focus({ preventScroll: true });
          visualViewport.resize(500);
        });
        await act(async () => {
          await flushAnimationFrames(10);
        });

        expect(scrollToSpy.mock.calls.map(([options]) => (options as ScrollToOptions).top)).toEqual(
          expected,
        );
      } finally {
        platformMock.android = false;
        visualViewport.restore();
        restoreInnerHeight();
      }
    });

    it.skipIf(isJSDOM)('re-issues a canceled alignment scroll within a few frames', async () => {
      platformMock.android = true;
      const restoreInnerHeight = mockWindowInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      vi.useFakeTimers();

      try {
        const { scroll, input } = await renderAlignmentDrawer(650);
        // The mock never moves, standing in for a smooth scroll canceled by Chrome's
        // focused-editable reveal.
        const scrollToSpy = vi.fn();
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;
        expect(scroll.scrollTop).toBe(0);

        await act(async () => {
          input.focus({ preventScroll: true });
          visualViewport.resize(500);
          vi.advanceTimersToNextFrame();
          vi.advanceTimersToNextFrame();
        });
        expect(scrollToSpy).toHaveBeenCalledTimes(1);

        await act(async () => {
          for (let i = 0; i < 4; i += 1) {
            vi.advanceTimersToNextFrame();
          }
        });
        expect(scrollToSpy).toHaveBeenCalledTimes(2);
        expect(scrollToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ top: 206 }));
      } finally {
        vi.useRealTimers();
        platformMock.android = false;
        visualViewport.restore();
        restoreInnerHeight();
      }
    });

    it.skipIf(isJSDOM).each([
      {
        name: 'reveals a covered field when the keyboard shrinks the layout viewport on Android',
        android: true,
        expected: [206],
      },
      {
        name: 'does not treat a shrinking layout viewport as the keyboard elsewhere',
        android: false,
        expected: [],
      },
    ])('$name', async ({ android, expected }) => {
      platformMock.android = android;
      const innerHeight = mockResizableInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        const { scroll, input } = await renderAlignmentDrawer(650);
        const scrollToSpy = vi.fn((options?: ScrollToOptions | number) => {
          if (typeof options === 'object' && options !== null && options.top !== undefined) {
            scroll.scrollTop = options.top;
          }
        });
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;
        expect(scroll.scrollTop).toBe(0);

        await act(async () => {
          input.focus({ preventScroll: true });
          // `interactive-widget=resizes-content`: both viewports shrink together.
          innerHeight.resize(500);
          visualViewport.resize(500);
        });
        await act(async () => {
          await flushAnimationFrames(10);
        });

        expect(scrollToSpy.mock.calls.map(([options]) => (options as ScrollToOptions).top)).toEqual(
          expected,
        );
      } finally {
        platformMock.android = false;
        visualViewport.restore();
        innerHeight.restore();
      }
    });

    it.skipIf(isJSDOM).each([
      { name: 'adds no scroll slack for a sub-pixel overlap', bottom: 500.4, expected: '' },
      { name: 'adds scroll slack for an overlap above a pixel', bottom: 502, expected: '18px' },
    ])('$name', async ({ bottom, expected }) => {
      platformMock.android = true;
      const innerHeight = mockResizableInnerHeight(800);
      const visualViewport = mockVisualViewport(800);

      try {
        const { scroll, input } = await renderAlignmentDrawer(430);
        scroll.getBoundingClientRect = () =>
          ({
            top: bottom - 420,
            bottom,
            height: 420,
            left: 0,
            right: 320,
            width: 320,
            x: 0,
            y: bottom - 420,
            toJSON: () => {},
          }) as DOMRect;
        expect(scroll.style.paddingBottom).toBe('');

        await act(async () => {
          input.focus({ preventScroll: true });
          innerHeight.resize(500);
          visualViewport.resize(500);
        });
        await act(async () => {
          await flushAnimationFrames(10);
        });

        expect(scroll.style.paddingBottom).toBe(expected);
      } finally {
        platformMock.android = false;
        visualViewport.restore();
        innerHeight.restore();
      }
    });

    it.skipIf(isJSDOM)('does not treat a rotation as the keyboard on Android', async () => {
      platformMock.android = true;
      const innerHeight = mockResizableInnerHeight(800);
      const visualViewport = mockVisualViewport(800);
      const innerWidthDescriptor = Object.getOwnPropertyDescriptor(window, 'innerWidth');

      try {
        const { scroll, input } = await renderAlignmentDrawer(650);
        const scrollToSpy = vi.fn();
        scroll.scrollTo = scrollToSpy as unknown as typeof scroll.scrollTo;

        await act(async () => {
          input.focus({ preventScroll: true });
          Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            value: window.innerWidth + 400,
          });
          innerHeight.resize(500);
          visualViewport.resize(500);
        });
        await act(async () => {
          await flushAnimationFrames(10);
        });

        expect(scrollToSpy).not.toHaveBeenCalled();
      } finally {
        platformMock.android = false;
        if (innerWidthDescriptor) {
          Object.defineProperty(window, 'innerWidth', innerWidthDescriptor);
        }
        visualViewport.restore();
        innerHeight.restore();
      }
    });
  });
});
