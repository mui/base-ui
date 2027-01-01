import * as React from 'react';
import { beforeAll, expect, vi, describe, it } from 'vitest';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Popover } from '@base-ui/react/popover';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';
import {
  describeConformance,
  createRenderer,
  isJSDOM,
  waitSingleFrame,
  resetBrowserPointer,
  enterWithMouse,
} from '#test-utils';
import { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';

describe('<Menu.Trigger />', () => {
  beforeAll(resetBrowserPointer);

  const { render } = createRenderer();

  describeConformance(<Menu.Trigger />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render: (node) => {
      return render(<Menu.Root open>{node}</Menu.Root>);
    },
  }));

  it('throws without Menu.Root or a handle', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Menu.Trigger />)).rejects.toThrow(
        '<Menu.Trigger> must be either used within a <Menu.Root> component or provided with a handle.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('allows a composed menubar trigger to prevent a press without losing its tab stop', async () => {
    const onOpenChange = vi.fn();
    const ref = React.createRef<HTMLButtonElement>();
    const renderRef = React.createRef<HTMLButtonElement>();
    let prevent = true;
    const { user } = await render(
      <Menubar>
        <Menu.Root onOpenChange={onOpenChange}>
          <Menu.Trigger
            ref={ref}
            render={<button ref={renderRef} type="button" />}
            onMouseDown={(event) => {
              if (prevent) {
                event.preventBaseUIHandler();
              }
            }}
          >
            File
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>New</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menubar>,
    );

    const trigger = screen.getByRole('menuitem', { name: 'File' });
    expect(ref.current).toBe(trigger);
    expect(renderRef.current).toBe(trigger);
    expect(trigger).toHaveAttribute('tabindex', '0');

    await user.click(trigger);
    await act(async () => {
      await waitSingleFrame();
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(trigger).toHaveAttribute('tabindex', '0');

    prevent = false;
    await user.click(trigger);
    expect(await screen.findByRole('menu')).toBeVisible();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(ref.current).toBe(trigger);
  });

  describe.skipIf(isJSDOM)('tabbing backward from the open trigger', () => {
    it.each([true, false])('focuses the preceding element when modal=%s', async (modal) => {
      ignoreActWarnings();
      const { userEvent: nativeUser } = await import('vitest/browser');
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      await render(
        <div>
          <button>Before</button>
          <Menu.Root modal={modal}>
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>,
      );

      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await nativeUser.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('menu')).toHaveFocus();
      });

      // Menu normally closes on Shift+Tab from its content. Focus the trigger while it stays open.
      await act(async () => trigger.focus());
      expect(trigger).toHaveAttribute('aria-expanded', 'true');

      await nativeUser.tab({ shift: true });

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
      });
      await waitFor(() => {
        expect(screen.queryByRole('menu')).toBe(null);
      });
    });
  });

  describe('prop: disabled', () => {
    it('should render a disabled button', async () => {
      await render(
        <Menu.Root>
          <Menu.Trigger disabled />
        </Menu.Root>,
      );

      const button = screen.getByRole('button');
      expect(button).toHaveProperty('disabled', true);
    });

    it('should not open the menu when clicked', async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger disabled />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const button = screen.getByRole('button');
      await user.click(button);

      expect(screen.queryByRole('menu', { hidden: false })).toBe(null);
    });
  });

  it('removes the hover mouseup listener when unmounted before mouseup', async () => {
    const addEventListenerSpy = vi.spyOn(document, 'addEventListener');
    const removeEventListenerSpy = vi.spyOn(document, 'removeEventListener');

    try {
      const { user, unmount } = await render(
        <Menu.Root>
          <Menu.Trigger delay={0} openOnHover>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      addEventListenerSpy.mockClear();
      await user.hover(trigger);
      await screen.findByRole('menu', { hidden: false });

      const mouseUpListener = addEventListenerSpy.mock.calls.find(
        (call) => call[0] === 'mouseup',
      )?.[1];
      expect(mouseUpListener).toBeTypeOf('function');

      unmount();
      expect(removeEventListenerSpy).toHaveBeenCalledWith('mouseup', mouseUpListener);
    } finally {
      addEventListenerSpy.mockRestore();
      removeEventListenerSpy.mockRestore();
    }
  });

  it.each([
    { name: 'stays open when the mouseup lands inside the popup', insidePopup: true },
    { name: 'closes when the mouseup lands outside the popup', insidePopup: false },
  ])('a hover-opened menu in a shadow root $name', async ({ insidePopup }) => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });

    try {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger delay={0} openOnHover>
            Open
          </Menu.Trigger>
          <Menu.Portal container={shadowRoot}>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.hover(trigger);
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
      });

      const popup = shadowRoot.querySelector('[role="menu"]');
      expect(popup).not.toBe(null);

      fireEvent.mouseUp(insidePopup ? popup! : document.body, { clientX: 500, clientY: 500 });
      await flushMicrotasks();

      expect(trigger).toHaveAttribute('aria-expanded', String(insidePopup));
    } finally {
      host.remove();
    }
  });

  describe('keyboard navigation', () => {
    const cases = [
      { buttonType: 'native', key: 'ArrowUp' },
      { buttonType: 'native', key: 'ArrowDown' },
      { buttonType: 'non-native', key: 'ArrowUp' },
      { buttonType: 'non-native', key: 'ArrowDown' },
      { buttonType: 'non-native', key: 'Enter' },
      { buttonType: 'non-native', key: 'Space' },
    ] as const;

    it.each(cases)(
      'opens the menu when pressing $key on a $buttonType button',
      async ({ buttonType, key }) => {
        const { user } = await render(
          <Menu.Root>
            {buttonType === 'native' ? (
              <Menu.Trigger>Open</Menu.Trigger>
            ) : (
              <Menu.Trigger render={<span />} nativeButton={false}>
                Open
              </Menu.Trigger>
            )}
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>1</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        const button = screen.getByRole('button', { name: 'Open' });
        expect(button.tagName).toBe(buttonType === 'native' ? 'BUTTON' : 'SPAN');
        await act(async () => {
          button.focus();
        });

        await user.keyboard(`[${key}]`);

        expect(screen.getByRole('menu', { hidden: false })).toBeInTheDocument();
      },
    );
  });

  describe('style hooks', () => {
    it('should have the data-popup-open and data-pressed attributes when open', async () => {
      await render(
        <Menu.Root>
          <Menu.Trigger />
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      await act(async () => {
        trigger.click();
      });

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).toHaveAttribute('data-pressed');
    });

    it('keeps the data-popup-open attribute and handle.isOpen when a controlled close is vetoed', async () => {
      const handle = Menu.createHandle();

      function TestCase() {
        const [open, setOpen] = React.useState(false);

        return (
          <React.Fragment>
            <Menu.Root
              handle={handle}
              open={open}
              onOpenChange={(nextOpen) => {
                if (nextOpen) {
                  setOpen(true);
                }
              }}
            >
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <button type="button">Outside</button>
          </React.Fragment>
        );
      }

      const { user } = await render(<TestCase />);

      const trigger = screen.getByRole('button', { name: 'Actions' });
      await user.click(trigger);

      await screen.findByRole('menu');
      expect(trigger).toHaveAttribute('data-popup-open');
      expect(handle.isOpen).toBe(true);

      await user.click(screen.getByRole('button', { name: 'Outside' }));

      expect(screen.getByRole('menu')).toHaveAttribute('data-open');
      expect(trigger).toHaveAttribute('data-popup-open');
      expect(handle.isOpen).toBe(true);
    });
  });

  describe('prop: openOnHover', () => {
    const { clock, render: renderFakeTimers } = createRenderer();

    clock.withFakeTimers();

    it('opens on hover after a menu opened by a click is closed through the `open` prop', async () => {
      let setOpen: (nextOpen: boolean) => void = () => {};

      function App() {
        const [isOpen, setIsOpen] = React.useState(false);
        setOpen = setIsOpen;
        return (
          <Menu.Root open={isOpen} onOpenChange={setIsOpen}>
            <Menu.Trigger openOnHover delay={100}>
              Open
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      await renderFakeTimers(<App />);
      const trigger = screen.getByRole('button', { name: 'Open' });

      fireEvent.click(trigger);
      await flushMicrotasks();
      expect(screen.queryByRole('menu')).not.toBe(null);

      await act(async () => setOpen(false));
      await flushMicrotasks();
      expect(screen.queryByRole('menu')).toBe(null);

      fireEvent.mouseLeave(trigger);
      enterWithMouse(trigger);
      clock.tick(100);
      await flushMicrotasks();

      expect(screen.queryByRole('menu')).not.toBe(null);
    });
  });

  describe('impatient clicks with `openOnHover=true`', () => {
    const { clock, render: renderFakeTimers } = createRenderer();

    clock.withFakeTimers();

    it('does not close the menu if the user clicks too quickly', async () => {
      await renderFakeTimers(
        <Menu.Root>
          <Menu.Trigger delay={0} openOnHover />
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseMove(trigger);

      clock.tick(PATIENT_CLICK_THRESHOLD - 1);

      fireEvent.click(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('closes the menu if the user clicks patiently', async () => {
      await renderFakeTimers(
        <Menu.Root>
          <Menu.Trigger delay={0} openOnHover />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);

      clock.tick(PATIENT_CLICK_THRESHOLD);

      fireEvent.click(trigger);

      expect(trigger).not.toHaveAttribute('data-popup-open');

      // Leaving the trigger afterwards doesn't reopen it.
      fireEvent.mouseLeave(trigger);

      expect(trigger).not.toHaveAttribute('data-popup-open');
    });

    it('sticks if the user clicks impatiently', async () => {
      await renderFakeTimers(
        <Menu.Root>
          <Menu.Trigger delay={0} openOnHover />
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);

      clock.tick(PATIENT_CLICK_THRESHOLD - 1);

      fireEvent.click(trigger);
      fireEvent.mouseLeave(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');

      clock.tick(1);

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('sticks when clicked before the hover delay completes', async () => {
      await renderFakeTimers(
        <Menu.Root>
          <Menu.Trigger openOnHover delay={300}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>Content</Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(100);

      // User clicks impatiently to open
      fireEvent.click(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('stays open when the pointer leaves after a press opened it before the hover delay', async () => {
      await renderFakeTimers(
        <Menu.Root modal={false}>
          <Menu.Trigger openOnHover delay={300} closeDelay={0}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>Content</Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseDown(trigger);

      // A press opens the menu on the next frame.
      clock.tick(20);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(trigger, { relatedTarget: document.body });
      clock.tick(100);
      await flushMicrotasks();

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('lets the rest of the page be hovered again when the pointer leaves a clicked trigger', async () => {
      await renderFakeTimers(
        <Menu.Root modal={false}>
          <Menu.Trigger openOnHover delay={0}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>Content</Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      await flushMicrotasks();
      expect(document.body.style.pointerEvents).toBe('none');

      fireEvent.click(trigger);
      fireEvent.mouseLeave(trigger, { relatedTarget: document.body });

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(document.body.style.pointerEvents).toBe('');
    });

    it('only lets the trigger under the pointer be hovered when it moves there from the popup', async () => {
      await renderFakeTimers(
        <Menu.Root modal={false}>
          <Menu.Trigger openOnHover delay={0}>
            One
          </Menu.Trigger>
          <Menu.Trigger openOnHover delay={0}>
            Two
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner data-testid="positioner">
              <Menu.Popup>Content</Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      fireEvent.mouseEnter(screen.getByRole('button', { name: 'One' }));
      await flushMicrotasks();

      fireEvent.mouseEnter(screen.getByTestId('positioner'));
      expect(document.body.style.pointerEvents).toBe('');

      const other = screen.getByRole('button', { name: 'Two' });
      fireEvent.mouseMove(other);

      expect(document.body.style.pointerEvents).toBe('none');
      expect(other.style.pointerEvents).toBe('auto');
    });

    describe('blocked pointer events', () => {
      function TwoTriggers({ onOpenChange }: Pick<Menu.Root.Props, 'onOpenChange'>) {
        const style = { position: 'fixed', left: 20, width: 140, height: 50 } as const;

        return (
          <Menu.Root modal={false} onOpenChange={onOpenChange}>
            <Menu.Trigger openOnHover delay={0} style={{ ...style, top: 180 }}>
              One
            </Menu.Trigger>
            <Menu.Trigger openOnHover delay={0} style={{ ...style, top: 230 }}>
              Two
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner side="right" align="start" sideOffset={16}>
                <Menu.Popup style={{ width: 190, height: 160 }}>Content</Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      it('are restored when a pressed menu unmounts after a canceled hover on another trigger', async () => {
        const { unmount } = await renderFakeTimers(
          <TwoTriggers
            onOpenChange={(open, details) => {
              if (details.trigger?.textContent === 'Two') {
                details.cancel();
              }
            }}
          />,
        );
        const one = screen.getByRole('button', { name: 'One' });

        // Keyboard activation produces a click with no click count.
        fireEvent.click(one, { detail: 0 });
        await flushMicrotasks();
        expect(one).toHaveAttribute('data-popup-open');
        expect(document.body.style.pointerEvents).toBe('');

        enterWithMouse(screen.getByRole('button', { name: 'Two' }));
        await flushMicrotasks();
        expect(one).toHaveAttribute('data-popup-open');
        expect(document.body.style.pointerEvents).toBe('none');

        unmount();
        expect(document.body.style.pointerEvents).toBe('');
      });

      it.skipIf(isJSDOM)(
        'are restored when the pointer turns away from the menu after a press on the trigger',
        async () => {
          await renderFakeTimers(<TwoTriggers />);
          const one = screen.getByRole('button', { name: 'One' });

          enterWithMouse(one, { clientX: 140, clientY: 200 });
          await flushMicrotasks();
          expect(document.body.style.pointerEvents).toBe('none');

          fireEvent.mouseLeave(one, { relatedTarget: document.body, clientX: 161, clientY: 200 });
          fireEvent.mouseMove(document.body, { clientX: 165, clientY: 200 });
          fireEvent.click(one, { detail: 0 });
          await flushMicrotasks();
          expect(document.body.style.pointerEvents).toBe('none');

          fireEvent.mouseMove(document.body, { clientX: 100, clientY: 500 });
          clock.tick(100);
          await flushMicrotasks();
          expect(one).toHaveAttribute('data-popup-open');
          expect(document.body.style.pointerEvents).toBe('');
        },
      );
    });

    it('should keep the menu open when re-hovered and clicked within the patient threshold', async () => {
      await render(
        <Menu.Root>
          <Menu.Trigger openOnHover delay={100}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>Content</Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(100);
      await flushMicrotasks();

      expect(screen.getByText('Content')).not.toBe(null);

      clock.tick(PATIENT_CLICK_THRESHOLD);

      fireEvent.mouseLeave(trigger);
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      fireEvent.click(trigger);
      expect(screen.getByText('Content')).not.toBe(null);
    });
  });

  it.skipIf(isJSDOM)(
    'keeps a hover-opened menu open when mouseup lands outside the trigger DOM but within its bounds',
    async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger openOnHover delay={0} style={{ width: 120, height: 40, display: 'block' }}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.hover(trigger);
      expect(screen.queryByRole('menu')).not.toBe(null);

      const rect = trigger.getBoundingClientRect();
      fireEvent.mouseUp(document.body, {
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      });

      expect(screen.queryByRole('menu')).not.toBe(null);
    },
  );

  // A portal container inside the toolbar puts the menu in the toolbar's DOM.
  it.each([
    { name: 'portaled outside the toolbar', portalInsideToolbar: false },
    { name: 'portaled inside the toolbar', portalInsideToolbar: true },
  ])(
    'does not move toolbar focus with arrow keys pressed inside the menu but lets other keys through when $name',
    async ({ portalInsideToolbar }) => {
      const onParentKeyDown = vi.fn();

      function Test() {
        const containerRef = React.useRef<HTMLDivElement>(null);
        return (
          <div onKeyDown={onParentKeyDown}>
            <Toolbar.Root>
              <Toolbar.Button>First</Toolbar.Button>
              <Menu.Root modal={false}>
                <Toolbar.Button render={<Menu.Trigger />}>Open</Toolbar.Button>
                <Menu.Portal container={portalInsideToolbar ? containerRef : undefined}>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
              <Toolbar.Button>Last</Toolbar.Button>
              <div ref={containerRef} />
            </Toolbar.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);

      // The toolbar navigates with ArrowRight itself, so the final assertion can't come from an
      // inert toolbar.
      await user.keyboard('[Tab]');
      expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
      await user.keyboard('[ArrowRight]');
      const trigger = screen.getByRole('button', { name: 'Open' });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });

      await user.keyboard('[Enter]');
      const item = await screen.findByRole('menuitem', { name: 'Item' });
      await waitFor(() => {
        expect(item).toHaveFocus();
      });

      onParentKeyDown.mockClear();
      await user.keyboard('[ArrowRight]');
      await flushMicrotasks();

      expect(item).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Last' })).not.toHaveFocus();

      await user.keyboard('{F1}');

      const parentKeys = onParentKeyDown.mock.calls.map(([event]) => event.key);
      expect(parentKeys).toContain('F1');
      expect(parentKeys).not.toContain('ArrowRight');
    },
  );

  // Unlike a Toolbar, a ToggleGroup doesn't stop keys at the popup, so only the Menubar-only relay
  // keeps them out of the group.
  it('does not move toggle group focus with arrow keys pressed inside the menu', async () => {
    const { user } = await render(
      <ToggleGroup>
        <Toggle value="first">First</Toggle>
        <Menu.Root modal={false}>
          <Toggle value="open" render={<Menu.Trigger nativeButton />}>
            Open
          </Toggle>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <Toggle value="last">Last</Toggle>
      </ToggleGroup>,
    );

    // The toggle group navigates with ArrowRight itself, so the final assertion can't come from
    // an inert group.
    await user.keyboard('[Tab]');
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    await user.keyboard('[ArrowRight]');
    const trigger = screen.getByRole('button', { name: 'Open' });
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    await user.keyboard('[Enter]');
    const item = await screen.findByRole('menuitem', { name: 'Item' });
    await waitFor(() => {
      expect(item).toHaveFocus();
    });

    await user.keyboard('[ArrowRight]');
    await flushMicrotasks();

    expect(item).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Last' })).not.toHaveFocus();
  });

  describe('preventBaseUIHandler', () => {
    it('prevents opening the menu with a mouse when `preventBaseUIHandler` is called in onMouseDown', async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger onMouseDown={(event) => event.preventBaseUIHandler()} />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const button = screen.getByRole('button');
      await user.click(button);

      expect(screen.queryByRole('menu', { hidden: false })).toBe(null);
    });

    it('prevents opening the menu with keyboard when `preventBaseUIHandler` is called in onClick', async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger onClick={(event) => event.preventBaseUIHandler()} />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const button = screen.getByRole('button');
      await act(async () => {
        button.focus();
      });

      await user.keyboard('[Enter]');

      expect(screen.queryByRole('menu', { hidden: false })).toBe(null);
    });
  });

  it('does not have role prop inside a Popover', async () => {
    await render(
      <Popover.Root open>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <Menu.Root>
                <Menu.Trigger data-testid="menu-trigger" />
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    const button = screen.getByTestId('menu-trigger');
    expect(button).not.toHaveAttribute('role');
  });

  it('has a role prop inside a Popover when not a native button', async () => {
    await render(
      <Popover.Root open>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <Menu.Root>
                <Menu.Trigger data-testid="menu-trigger" render={<span />} nativeButton={false} />
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    const button = screen.getByTestId('menu-trigger');
    expect(button).toHaveAttribute('role', 'button');
  });
});
