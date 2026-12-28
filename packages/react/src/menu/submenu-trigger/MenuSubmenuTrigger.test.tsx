import { afterEach, beforeEach, vi, expect, describe, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, waitFor, screen } from '@mui/internal-test-utils';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  resetBrowserPointer,
  wait,
} from '#test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Menu } from '@base-ui/react/menu';
import { SafeReact } from '@base-ui/utils/safeReact';
import { useMenuRootContext } from '../root/MenuRootContext';
import type { MenuStore } from '../store/MenuStore';

type TextDirection = 'ltr' | 'rtl';
const hasCaptureOwnerStack = typeof SafeReact.captureOwnerStack === 'function';

describe('<Menu.SubmenuTrigger />', () => {
  const { render } = createRenderer();

  beforeEach(resetBrowserPointer);

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  async function waitForAnimationFrame() {
    await act(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        }),
    );
  }

  afterEach(waitForAnimationFrame);

  it.skipIf(isJSDOM).each(['Enter', 'Space'])(
    'keeps a hover-opened submenu open when pressing %s',
    async (key) => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup data-testid="parent-menu">
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu">
                        <Menu.Item>Alpha</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Actions' }));
      const trigger = await screen.findByRole('menuitem', { name: 'More' });
      await user.hover(trigger);
      await screen.findByTestId('submenu');
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });

      await user.keyboard(`[${key}]`);
      await waitForAnimationFrame();

      expect(screen.getByTestId('submenu')).not.toBe(null);
      expect(screen.getByTestId('parent-menu')).not.toBe(null);
    },
  );

  it.skipIf(isJSDOM)('closes a touch-opened submenu on a second tap', async () => {
    const { user } = await render(
      <Menu.Root defaultOpen>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="parent-menu">
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="submenu">
                      <Menu.Item>Alpha</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const trigger = screen.getByRole('menuitem', { name: 'More' });
    await user.pointer({ target: trigger, keys: '[TouchA]' });
    await screen.findByTestId('submenu');
    await waitForAnimationFrame();

    await user.pointer({ target: trigger, keys: '[TouchA]' });

    await waitFor(() => {
      expect(screen.queryByTestId('submenu')).toBe(null);
    });
    expect(screen.getByTestId('parent-menu')).not.toBe(null);
  });

  it('keeps a submenu open on direct trigger focus but closes it on guard return', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="parent-menu">
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="submenu">
                      <Menu.Item>Alpha</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Menu.Item>Play Next</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.keyboard('[Tab][Enter]');
    const trigger = screen.getByRole('menuitem', { name: 'More' });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
    await user.keyboard('[ArrowRight]');
    const item = screen.getByRole('menuitem', { name: 'Alpha' });
    await waitFor(() => {
      expect(item).toHaveFocus();
    });

    await act(async () => {
      trigger.focus();
    });
    await flushMicrotasks();
    expect(screen.getByTestId('submenu')).not.toBe(null);

    await act(async () => {
      item.focus();
    });

    const submenu = screen.getByTestId('submenu');
    const guard = submenu.parentElement?.querySelector<HTMLElement>(
      '[data-base-ui-focus-guard][data-type="inside"]',
    );
    expect(guard).toBeTruthy();

    await act(async () => {
      guard?.focus();
    });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    await waitFor(() => {
      expect(screen.queryByTestId('submenu')).toBe(null);
    });
    expect(screen.getByTestId('parent-menu')).not.toBe(null);

    await user.keyboard('[ArrowDown]');
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Play Next' })).toHaveFocus();
    });
  });

  it.skipIf(isJSDOM)(
    'closes a submenu when its focus guard is in a shadow-root portal',
    async () => {
      const host = document.createElement('div');
      document.body.append(host);
      const shadowRoot = host.attachShadow({ mode: 'open' });

      try {
        const { user } = await render(
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup data-testid="parent-menu">
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                    <Menu.Portal container={shadowRoot}>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="submenu">
                          <Menu.Item>Alpha</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                  <Menu.Item>Play Next</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        await user.keyboard('[Tab][Enter]');
        const trigger = screen.getByRole('menuitem', { name: 'More' });
        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
        await user.keyboard('[ArrowRight]');
        await waitFor(() => {
          expect(shadowRoot.activeElement?.textContent).toBe('Alpha');
        });

        const submenu = shadowRoot.querySelector<HTMLElement>('[data-testid="submenu"]');
        const guard = submenu?.parentElement?.querySelector<HTMLElement>(
          '[data-base-ui-focus-guard][data-type="inside"]',
        );
        expect(guard).toBeTruthy();

        const item = shadowRoot.querySelector<HTMLElement>('[role="menuitem"]');
        await act(async () => {
          trigger.focus();
        });
        await flushMicrotasks();
        expect(shadowRoot.querySelector('[data-testid="submenu"]')).not.toBe(null);

        await act(async () => {
          item?.focus();
        });
        await act(async () => {
          guard?.focus();
        });
        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
        await waitFor(() => {
          expect(shadowRoot.querySelector('[data-testid="submenu"]')).toBe(null);
        });
        expect(screen.getByTestId('parent-menu')).not.toBe(null);

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'Play Next' })).toHaveFocus();
        });
      } finally {
        host.remove();
      }
    },
  );

  describeConformance(<Menu.SubmenuTrigger />, () => ({
    refInstanceof: window.HTMLDivElement,
    button: true,
    render(node) {
      return render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot>{node}</Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
    },
  }));

  it.skipIf(isJSDOM).each([
    { name: 'nested portals', getContainer: () => undefined },
    { name: 'portals that share a container', getContainer: () => document.body },
  ])(
    'moves focus past the menus when tabbing from the trigger of a hover-opened submenu with $name',
    async ({ getContainer }) => {
      const { user } = await render(
        <div>
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Portal container={getContainer()}>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                    <Menu.Portal container={getContainer()}>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="submenu">
                          <Menu.Item>Nested</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <button>After</button>
        </div>,
      );
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      const submenuTrigger = await screen.findByRole('menuitem', { name: 'More' });
      await user.hover(submenuTrigger);
      await screen.findByTestId('submenu');
      expect(submenuTrigger).toHaveFocus();

      await user.tab();

      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      expect(screen.queryByRole('menu')).toBe(null);
    },
  );

  it('follows a submenu trigger id change', async () => {
    const storeRef: { current: MenuStore<unknown> | null } = { current: null };

    function StoreProbe() {
      storeRef.current = useMenuRootContext().store;
      return null;
    }

    function App({ id }: { id: string }) {
      return (
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot>
                  <StoreProbe />
                  <Menu.SubmenuTrigger id={id}>More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>Monthly</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { setProps } = await render(<App id="first" />);

    const submenuTrigger = screen.getByText('More');
    expect(storeRef.current!.context.triggerElements.getById('first')).toBe(submenuTrigger);

    await setProps({ id: 'second' });

    expect(storeRef.current!.context.triggerElements.getById('first')).toBeUndefined();
    expect(storeRef.current!.context.triggerElements.getById('second')).toBe(submenuTrigger);
    expect(storeRef.current!.context.triggerElements.size).toBe(1);
  });

  it('stays associated with its open submenu when its id changes', async () => {
    function App({ id }: { id: string }) {
      return (
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot open>
                  <Menu.SubmenuTrigger id={id}>More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu">
                        <Menu.Item>Item</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { setProps } = await render(<App id="first" />);
    const submenu = screen.getByTestId('submenu');
    expect(screen.getByText('More')).toHaveAttribute('aria-controls', submenu.id);
    expect(submenu).toHaveAttribute('aria-labelledby', 'first');

    await setProps({ id: 'second' });

    expect(screen.getByText('More')).toHaveAttribute('aria-controls', submenu.id);
    expect(submenu).toHaveAttribute('aria-labelledby', 'second');
  });

  it.skipIf(isJSDOM)('keeps an open submenu in place when its trigger is removed', async () => {
    function App(props: { showTrigger: boolean }) {
      return (
        <Menu.Root open>
          <Menu.Trigger style={{ position: 'fixed', top: 100, left: 100 }}>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot open>
                  {props.showTrigger && <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>}
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu">
                        <Menu.Item>Item</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item>Last</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { setProps } = await render(<App showTrigger />);
    const submenu = await screen.findByTestId('submenu');
    await waitFor(() => expect(submenu.getBoundingClientRect().left).toBeGreaterThan(100));
    await act(() => wait(50));
    const before = submenu.getBoundingClientRect();

    await setProps({ showTrigger: false });
    expect(screen.queryByRole('menuitem', { name: 'More' })).toBe(null);
    await act(() => wait(50));

    const after = submenu.getBoundingClientRect();
    expect(after.left).toBeCloseTo(before.left, 0);
    expect(after.top).toBeCloseTo(before.top, 0);
  });

  it.skipIf(isJSDOM)(
    'keeps an open submenu in place when its trigger renders nothing',
    async () => {
      const Host = React.forwardRef(function Host(
        { shown, ...props }: React.ComponentPropsWithoutRef<'div'> & { shown: boolean },
        ref: React.ForwardedRef<HTMLDivElement>,
      ) {
        return shown ? <div {...props} ref={ref} /> : null;
      });

      function App(props: { shown: boolean; sideOffset: number }) {
        return (
          <Menu.Root open>
            <Menu.Trigger style={{ position: 'fixed', top: 100, left: 100 }}>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot open>
                    <Menu.SubmenuTrigger render={<Host shown={props.shown} />}>
                      More
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner sideOffset={props.sideOffset}>
                        <Menu.Popup data-testid="submenu">
                          <Menu.Item>Item</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                  <Menu.Item>Last</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { setProps } = await render(<App shown sideOffset={0} />);
      const submenu = await screen.findByTestId('submenu');
      await waitFor(() => expect(submenu.getBoundingClientRect().left).toBeGreaterThan(100));
      await act(() => wait(50));
      const before = submenu.getBoundingClientRect();

      await setProps({ shown: false, sideOffset: 0 });
      expect(screen.queryByRole('menuitem', { name: 'More' })).toBe(null);
      await setProps({ shown: false, sideOffset: 4 });
      await act(() => wait(50));

      const after = submenu.getBoundingClientRect();
      expect(after.left).toBeCloseTo(before.left, 0);
      expect(after.top).toBeCloseTo(before.top, 0);
    },
  );

  it('throws when rendered outside Menu.SubmenuRoot', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Menu.SubmenuTrigger />)).rejects.toThrow(
        '<Menu.SubmenuTrigger> must be placed in <Menu.SubmenuRoot>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('throws when Menu.SubmenuRoot is rendered outside a menu', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Menu.SubmenuRoot>
            <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
          </Menu.SubmenuRoot>,
        ),
      ).rejects.toThrow('MenuRootContext is missing.');
    } finally {
      errorSpy.mockRestore();
    }
  });

  function TestComponent({ direction = 'ltr' }: { direction: TextDirection }) {
    return (
      <DirectionProvider direction={direction}>
        <Menu.Root open>
          <Menu.Trigger>Open menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>1</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>2</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>2.1</Menu.Item>
                        <Menu.Item>2.2</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </DirectionProvider>
    );
  }

  it.each([
    { direction: 'ltr', openKey: 'ArrowRight' },
    { direction: 'rtl', openKey: 'ArrowLeft' },
  ] as const)(
    'opens the submenu with $openKey and highlights a single item in $direction direction',
    async ({ direction, openKey }) => {
      await render(<TestComponent direction={direction} />);
      const submenuTrigger = screen.getByText('2');

      fireEvent.focus(submenuTrigger);
      fireEvent.keyDown(submenuTrigger, { key: openKey });

      const submenuItems = await screen.findAllByRole('menuitem');
      const submenuItem1 = submenuItems.find((item) => item.textContent === '2.1');

      await waitFor(() => {
        expect(submenuItem1).toHaveFocus();
      });

      // Only the first submenu item is highlighted; no other submenu or parent menu item is.
      const highlightedItems = screen
        .getAllByRole('menuitem')
        .filter((item) => item.hasAttribute('data-highlighted'));
      expect(highlightedItems).toEqual([submenuItem1]);
    },
  );

  it('sets tabIndex to 0 on the submenu trigger after opening the submenu with a keydown event', async () => {
    await render(<TestComponent direction="ltr" />);
    const submenuTrigger = screen.getByText('2');

    fireEvent.focus(submenuTrigger);
    fireEvent.keyDown(submenuTrigger, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(submenuTrigger).toHaveAttribute('tabIndex', '0');
    });
  });

  it('uses the label prop for text navigation', async () => {
    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Alpha</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger data-testid="submenu-trigger" label="Reports">
                  More
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Monthly</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    fireEvent.focus(screen.getByText('Alpha'));
    await user.keyboard('r');

    await waitFor(() => {
      expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
    });
  });

  it('does not open under a pointer resting over it after a keyboard open, until the pointer moves', async () => {
    await render(
      <Menu.Root>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger delay={10}>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="submenu">
                      <Menu.Item>Nested</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );
    const trigger = screen.getByRole('button', { name: 'Open' });
    await act(async () => trigger.focus());
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(trigger, { detail: 0 });
    const submenuTrigger = await screen.findByRole('menuitem', { name: 'More' });

    // The popup appears under the resting pointer, which enters without moving.
    fireEvent.mouseEnter(submenuTrigger);
    await act(() => wait(50));
    expect(screen.queryByTestId('submenu')).toBe(null);

    fireEvent.mouseMove(submenuTrigger);
    await waitFor(() => {
      expect(screen.queryByTestId('submenu')).not.toBe(null);
    });
  });

  it('opens when the pointer moves over a trigger that appeared under it', async () => {
    await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger delay={0}>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="submenu">
                      <Menu.Item>Nested</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );
    expect(screen.queryByTestId('submenu')).toBe(null);

    // No `mouseenter` fires for an element that appears under a still pointer.
    fireEvent.mouseMove(screen.getByRole('menuitem', { name: 'More' }));

    await waitFor(() => {
      expect(screen.queryByTestId('submenu')).not.toBe(null);
    });
  });

  describe('prop: disabled', () => {
    it('should render with disabled attributes when disabled prop is set', async () => {
      await render(
        <Menu.Root open>
          <Menu.Trigger>Open menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>1</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger disabled>Open submenu</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu-popup">
                        <Menu.Item>2.1</Menu.Item>
                        <Menu.Item>2.2</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const submenuTrigger = screen.getByRole('menuitem', { name: 'Open submenu' });

      expect(submenuTrigger).toHaveAttribute('data-disabled');
      expect(submenuTrigger).toHaveAttribute('aria-disabled', 'true');
    });

    it('does not open on hover when disabled', async () => {
      const { user } = await render(
        <Menu.Root open>
          <Menu.Trigger>Open menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>1</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger disabled delay={0}>
                    Open submenu
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu-popup">
                        <Menu.Item>2.1</Menu.Item>
                        <Menu.Item>2.2</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const submenuTrigger = screen.getByRole('menuitem', { name: 'Open submenu' });

      await user.hover(submenuTrigger);

      expect(screen.queryByTestId('submenu-popup')).toBe(null);
    });

    it('should warn when a disabled element is detected via render prop with JSX element', async () => {
      const warnSpy = vi
        .spyOn(console, 'warn')
        .mockName('console.warn')
        .mockImplementation(() => {});
      await render(
        <Menu.Root open>
          <Menu.Trigger>Open menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>1</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger
                    nativeButton
                    render={<button type="button" disabled={true} />}
                  >
                    Open submenu
                  </Menu.SubmenuTrigger>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Base UI: A disabled element was detected on <Menu.SubmenuTrigger>. To properly disable the trigger, use the `disabled` prop on the component instead of setting it on the rendered element.',
        ),
      );
      expect(warnSpy.mock.lastCall?.[0]).not.toContain('undefined');
    });

    it.skipIf(!hasCaptureOwnerStack)(
      'warns without an owner stack when React cannot provide one',
      async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const ownerStackSpy = vi.spyOn(SafeReact, 'captureOwnerStack').mockReturnValue(null);

        try {
          await render(
            <Menu.Root open>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger
                        nativeButton
                        render={<button type="button" disabled={true} />}
                      >
                        Open submenu
                      </Menu.SubmenuTrigger>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>,
          );

          expect(warnSpy).toHaveBeenCalledTimes(1);
          expect(warnSpy).toHaveBeenCalledWith(
            'Base UI: A disabled element was detected on <Menu.SubmenuTrigger>. To properly disable the trigger, use the `disabled` prop on the component instead of setting it on the rendered element.',
          );
        } finally {
          ownerStackSpy.mockRestore();
          warnSpy.mockRestore();
        }
      },
    );

    it.skipIf(!isJSDOM)('does not inspect rendered disabled elements in production', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      try {
        await render(
          <Menu.Root open>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger
                      nativeButton
                      render={<button type="button" disabled={true} />}
                    >
                      Open submenu
                    </Menu.SubmenuTrigger>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        expect(warnSpy).not.toHaveBeenCalled();
      } finally {
        process.env.NODE_ENV = originalNodeEnv;
      }
    });
  });

  describe.skipIf(isJSDOM)('trigger changes while its submenu closes', () => {
    it.each([
      { name: 'nothing', changesId: false, changesKey: false },
      { name: 'the id', changesId: true, changesKey: false },
      { name: 'the key', changesId: false, changesKey: true },
    ])(
      'returns focus to the trigger after the exit transition when $name changes',
      async ({ changesId, changesKey }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        function App() {
          const [closeCount, setCloseCount] = React.useState(0);

          return (
            <Menu.Root defaultOpen>
              <style>{`.popup { transition: opacity 200ms; } .popup[data-ending-style] { opacity: 0; }`}</style>
              <Menu.Trigger>Open</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>First</Menu.Item>
                    <Menu.SubmenuRoot
                      onOpenChange={(open) => {
                        if (!open) {
                          setCloseCount((count) => count + 1);
                        }
                      }}
                    >
                      <Menu.SubmenuTrigger
                        key={changesKey ? closeCount : undefined}
                        id={changesId ? `trigger-${closeCount}` : undefined}
                      >
                        More
                      </Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner>
                          <Menu.Popup data-testid="submenu" className="popup">
                            <Menu.Item>Alpha</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          );
        }

        const { user } = await render(<App />);
        await act(async () => screen.getByRole('menuitem', { name: 'More' }).focus());
        await user.keyboard('{ArrowRight}');
        await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Alpha' })).toHaveFocus());
        await act(() => wait(50));

        await user.keyboard('{Escape}');
        // The submenu is still mounted for its exit transition.
        expect(screen.queryByTestId('submenu')).not.toBe(null);
        await waitFor(() => expect(screen.queryByTestId('submenu')).toBe(null));

        await waitFor(() => expect(screen.getByRole('menuitem', { name: 'More' })).toHaveFocus());
      },
    );
  });
});
