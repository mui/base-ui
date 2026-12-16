import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen, within } from '@mui/internal-test-utils';
import { ownerWindow } from '@base-ui/utils/owner';
import { ContextMenu } from '@base-ui/react/context-menu';
import { Menu } from '@base-ui/react/menu';
import { createRenderer, describeConformance, pressWithTouch } from '#test-utils';

describe('<ContextMenu.Trigger />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render, clock } = createRenderer({
    clockOptions: {
      shouldAdvanceTime: true,
    },
  });

  clock.withFakeTimers();

  describeConformance(<ContextMenu.Trigger />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<ContextMenu.Root>{node}</ContextMenu.Root>);
    },
  }));

  it('throws when rendered outside ContextMenu.Root', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<ContextMenu.Trigger />)).rejects.toThrow(
        'Base UI: ContextMenuRootContext is missing. ContextMenu parts must be placed within <ContextMenu.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('should open menu on right click (context menu event)', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    fireEvent.contextMenu(trigger);
    await flushMicrotasks();

    expect(screen.queryByRole('menu')).not.toBe(null);
  });

  it('adds open state attributes', async () => {
    const { user } = await render(
      <ContextMenu.Root defaultOpen>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    expect(trigger).toHaveAttribute('data-popup-open', '');

    await user.keyboard('{Escape}');
    expect(trigger).not.toHaveAttribute('data-popup-open');
  });

  it('should call onOpenChange when menu is opened via right click', async () => {
    const onOpenChange = vi.fn();

    await render(
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    fireEvent.contextMenu(trigger);
    await flushMicrotasks();

    expect(onOpenChange.mock.lastCall?.[0]).toBe(true);
  });

  it('does not cancel opening menu on mouseup after mousedown outside before 500ms', async () => {
    const onOpenChange = vi.fn();

    await render(
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    fireEvent.mouseDown(trigger);
    fireEvent.contextMenu(trigger);

    clock.tick(499);

    expect(onOpenChange.mock.calls.length).toBe(1);
    expect(onOpenChange.mock.lastCall?.[0]).toBe(true);

    fireEvent.mouseUp(document.body);

    clock.tick(1);

    expect(onOpenChange.mock.calls.length).toBe(1);
  });

  it('cancels opening menu on mouseup after mousedown outside after 500ms', async () => {
    const onOpenChange = vi.fn();

    await render(
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    fireEvent.mouseDown(trigger);
    fireEvent.contextMenu(trigger);

    clock.tick(501);

    fireEvent.mouseUp(document.body);

    expect(onOpenChange.mock.calls.length).toBe(2);
    expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
  });

  it('keeps the menu open when the context-menu gesture ends inside its positioner', async () => {
    const onOpenChange = vi.fn();

    await render(
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner data-testid="positioner">
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'));
    clock.tick(501);
    fireEvent.mouseUp(screen.getByTestId('positioner'));

    expect(onOpenChange.mock.calls).toHaveLength(1);
    expect(screen.queryByRole('menu')).not.toBe(null);
  });

  it('keeps the root menu open when the context-menu gesture ends in a portaled submenu', async () => {
    const onOpenChange = vi.fn();

    await render(
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.SubmenuRoot defaultOpen>
                <ContextMenu.SubmenuTrigger>More</ContextMenu.SubmenuTrigger>
                <ContextMenu.Portal>
                  <ContextMenu.Positioner>
                    <ContextMenu.Popup data-testid="submenu-popup" />
                  </ContextMenu.Positioner>
                </ContextMenu.Portal>
              </ContextMenu.SubmenuRoot>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'));
    clock.tick(501);
    fireEvent.mouseUp(screen.getByTestId('submenu-popup'));

    expect(onOpenChange.mock.calls).toHaveLength(1);
    expect(screen.queryByTestId('submenu-popup')).not.toBe(null);
  });

  it('aborts the pending document mouseup listener when the trigger unmounts', async () => {
    const onOpenChange = vi.fn();
    let hideTrigger = () => {};

    function Test() {
      const [showTrigger, setShowTrigger] = React.useState(true);
      hideTrigger = () => setShowTrigger(false);

      return (
        <ContextMenu.Root onOpenChange={onOpenChange}>
          {showTrigger && (
            <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
          )}
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      );
    }

    await render(<Test />);
    fireEvent.contextMenu(screen.getByTestId('trigger'));

    await act(async () => {
      hideTrigger();
    });

    clock.tick(501);
    fireEvent.mouseUp(document.body);

    expect(onOpenChange.mock.calls).toHaveLength(1);
    expect(screen.queryByRole('menu')).not.toBe(null);
  });

  describe('a menu inside it', () => {
    function NestedMenu() {
      return (
        <div>
          <ContextMenu.Root>
            <ContextMenu.Trigger>
              <Menu.Root>
                <Menu.Trigger>Open menu</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="menu-popup">
                      <Menu.Item>Menu item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner>
                <ContextMenu.Popup data-testid="context-menu-popup">
                  <ContextMenu.Item>Context item</ContextMenu.Item>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </div>
      );
    }

    it('opens on ArrowDown on its trigger', async () => {
      await render(<NestedMenu />);
      const trigger = screen.getByRole('button', { name: 'Open menu' });

      await act(async () => trigger.focus());
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('menu-popup')).toBeVisible();
      expect(screen.queryByTestId('context-menu-popup')).toBe(null);
    });
  });

  describe('prop: disabled', () => {
    it('does not open on right-click when disabled', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root disabled onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="popup" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      fireEvent.contextMenu(trigger);
      await flushMicrotasks();

      expect(screen.queryByTestId('popup')).toBe(null);
      expect(onOpenChange.mock.calls.length).toBe(0);
    });

    it('does not block the native context menu when disabled', async () => {
      await render(
        <ContextMenu.Root disabled>
          <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="popup" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      // Read `defaultPrevented` after dispatch so React's delegated handler and the
      // document listener have both had a chance to call `preventDefault()`.
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });

      await act(async () => {
        trigger.dispatchEvent(event);
      });

      expect(event.defaultPrevented).toBe(false);
    });
  });

  it('blocks native context menus on both internal and external backdrops', async () => {
    await render(
      <ContextMenu.Root defaultOpen>
        <ContextMenu.Trigger>Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Backdrop data-testid="backdrop" />
          <ContextMenu.Positioner>
            <ContextMenu.Popup />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const internalBackdrop = document.querySelector(
      '[data-base-ui-portal] > [data-base-ui-inert][role="presentation"]',
    )!;
    const externalBackdrop = screen.getByTestId('backdrop');
    const internalEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const externalEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const outsideEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });

    internalBackdrop.dispatchEvent(internalEvent);
    externalBackdrop.dispatchEvent(externalEvent);
    document.body.dispatchEvent(outsideEvent);

    expect(internalEvent.defaultPrevented).toBe(true);
    expect(externalEvent.defaultPrevented).toBe(true);
    expect(outsideEvent.defaultPrevented).toBe(false);
  });

  it('blocks native context menus in a portal mounted inside the trigger DOM subtree', async () => {
    const portalContainerRef = React.createRef<HTMLDivElement>();

    await render(
      <ContextMenu.Root defaultOpen>
        <ContextMenu.Trigger>
          Right click me
          <div ref={portalContainerRef} />
        </ContextMenu.Trigger>
        <ContextMenu.Portal container={portalContainerRef}>
          <ContextMenu.Positioner>
            <ContextMenu.Popup data-testid="popup" />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    screen.getByTestId('popup').dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('blocks the native context menu when onContextMenu skips the Base UI handler', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger
          data-testid="trigger"
          onContextMenu={(event) => event.preventBaseUIHandler()}
        >
          Right click me
        </ContextMenu.Trigger>
      </ContextMenu.Root>,
    );

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    screen.getByTestId('trigger').dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  describe('long press', () => {
    function LongPressMenu({
      container,
      triggerContent = 'Long press me',
      ...props
    }: ContextMenu.Root.Props & { container?: HTMLElement; triggerContent?: React.ReactNode }) {
      return (
        <ContextMenu.Root {...props}>
          <ContextMenu.Trigger data-testid="trigger">{triggerContent}</ContextMenu.Trigger>
          <ContextMenu.Portal container={container}>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      );
    }

    // Desktop WebKit and Firefox don't expose a constructible Touch.
    function fireTouch(
      target: HTMLElement,
      type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
      touches: TouchInit[],
      changedTouches = touches,
    ) {
      const win = ownerWindow(target);
      const event = new win.Event(type, { bubbles: true, cancelable: true });
      fireEvent(target, Object.assign(event, { touches, changedTouches }));
    }

    function startTouch(target: HTMLElement) {
      const touch = { identifier: 0, target, clientX: 100, clientY: 100 };
      fireTouch(target, 'touchstart', [touch]);
      return touch;
    }

    it('should open menu on long press on touchscreen devices', async () => {
      await render(<LongPressMenu />);
      startTouch(screen.getByTestId('trigger'));
      clock.tick(500);
      expect(screen.getByRole('menu')).toBeVisible();
    });

    it('should cancel long press when touch moves beyond threshold', async () => {
      const onOpenChange = vi.fn();
      await render(<LongPressMenu onOpenChange={onOpenChange} />);
      const trigger = screen.getByTestId('trigger');
      const touch = startTouch(trigger);
      fireTouch(trigger, 'touchmove', [{ ...touch, clientX: 120 }]);
      clock.tick(500);
      expect(screen.queryByRole('menu')).toBe(null);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('keeps a pending long press when touch movement stays within the threshold', async () => {
      await render(<LongPressMenu />);
      const trigger = screen.getByTestId('trigger');
      const touch = startTouch(trigger);
      fireTouch(trigger, 'touchmove', [{ ...touch, clientX: 105, clientY: 105 }]);
      clock.tick(500);
      expect(screen.getByRole('menu')).toBeVisible();
    });

    it.each([{ name: 'touchend' }, { name: 'touchcancel' }] as const)(
      'cancels a pending long press on $name',
      async ({ name }) => {
        const onOpenChange = vi.fn();
        await render(<LongPressMenu onOpenChange={onOpenChange} />);
        const trigger = screen.getByTestId('trigger');
        const touch = startTouch(trigger);
        fireTouch(trigger, name, [], [touch]);
        clock.tick(500);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(screen.queryByRole('menu')).toBe(null);
      },
    );

    it.each([{ name: 'touchmove' }, { name: 'touchstart' }] as const)(
      'cancels a pending long press on multi-touch $name',
      async ({ name }) => {
        const onOpenChange = vi.fn();
        await render(<LongPressMenu onOpenChange={onOpenChange} />);
        const trigger = screen.getByTestId('trigger');
        const touch = startTouch(trigger);
        fireTouch(trigger, name, [touch, { ...touch, identifier: 1, clientX: 120 }]);
        fireTouch(trigger, 'touchmove', [touch]);
        clock.tick(500);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(screen.queryByRole('menu')).toBe(null);
      },
    );

    it.each([
      { name: 'just after opening', hold: 0 },
      { name: 'after a long hold', hold: 800 },
    ])(
      'ignores the opening touch lifting $name but dismisses on the next tap',
      async ({ hold }) => {
        await render(<LongPressMenu />);
        const trigger = screen.getByTestId('trigger');
        const touch = startTouch(trigger);
        clock.tick(500);
        expect(screen.getByRole('menu')).toBeVisible();

        clock.tick(hold);
        fireTouch(trigger, 'touchend', [], [touch]);
        // Chromium sends a compatibility mousedown to the backdrop on lift.
        fireEvent.mouseDown(document.body);
        expect(screen.getByRole('menu')).toBeVisible();

        pressWithTouch(document.body);
        expect(screen.queryByRole('menu')).toBe(null);
      },
    );

    it('ignores the release of a different touch while the opening finger is down', async () => {
      await render(<LongPressMenu />);
      const trigger = screen.getByTestId('trigger');
      const touch = startTouch(trigger);
      clock.tick(500);
      expect(screen.getByRole('menu')).toBeVisible();

      fireTouch(trigger, 'touchend', [touch], [{ ...touch, identifier: 1 }]);
      clock.tick(500);
      fireEvent.mouseDown(document.body);
      expect(screen.getByRole('menu')).toBeVisible();

      fireTouch(trigger, 'touchend', [], [touch]);
      pressWithTouch(document.body);
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('allows outside dismissal when a controlled menu opens after the finger lifts', async () => {
      const onOpenChange = vi.fn();
      const { rerender } = await render(<LongPressMenu open={false} onOpenChange={onOpenChange} />);
      const trigger = screen.getByTestId('trigger');
      const touch = startTouch(trigger);
      clock.tick(500);
      expect(onOpenChange.mock.lastCall?.[0]).toBe(true);
      fireTouch(trigger, 'touchend', [], [touch]);

      await rerender(<LongPressMenu open onOpenChange={onOpenChange} />);
      expect(screen.getByRole('menu')).toBeVisible();
      clock.tick(1000);
      pressWithTouch(document.body);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: 'outside-press' }),
      );
    });

    it('allows outside dismissal when opening replaces the original touch target', async () => {
      const { rerender } = await render(<LongPressMenu triggerContent={<span>Row</span>} />);
      const row = screen.getByText('Row');
      const touch = startTouch(row);
      clock.tick(500);
      await rerender(<LongPressMenu triggerContent="Selected row" />);
      expect(row).not.toBeInTheDocument();
      expect(screen.getByRole('menu')).toBeVisible();

      fireTouch(row, 'touchend', [], [touch]);
      clock.tick(1000);
      pressWithTouch(document.body);
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('allows outside dismissal after a long press in an iframe', async () => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const body = frame.contentDocument!.body;
      const container = body.appendChild(frame.contentDocument!.createElement('div'));
      try {
        const { unmount } = await render(<LongPressMenu container={body} />, { container });
        const view = within(body);
        const trigger = view.getByTestId('trigger');
        const touch = startTouch(trigger);
        clock.tick(500);
        expect(view.getByRole('menu')).toBeVisible();

        fireTouch(trigger, 'touchend', [], [touch]);
        clock.tick(1000);
        pressWithTouch(body);
        expect(view.queryByRole('menu')).toBe(null);
        unmount();
      } finally {
        frame.remove();
      }
    });

    it('cancels a pending long press when the menu becomes disabled', async () => {
      const onOpenChange = vi.fn();
      const { rerender } = await render(<LongPressMenu onOpenChange={onOpenChange} />);
      startTouch(screen.getByTestId('trigger'));
      clock.tick(250);
      await rerender(<LongPressMenu disabled onOpenChange={onOpenChange} />);
      clock.tick(300);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('does not open on long press when disabled', async () => {
      const onOpenChange = vi.fn();
      await render(<LongPressMenu disabled onOpenChange={onOpenChange} />);
      startTouch(screen.getByTestId('trigger'));
      clock.tick(500);
      expect(screen.queryByRole('menu')).toBe(null);
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  it('should handle nested context menus correctly', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="outer-trigger">
          outer
          <ContextMenu.Root>
            <ContextMenu.Trigger>inner</ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner>
                <ContextMenu.Popup data-testid="inner-menu" />
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup data-testid="outer-menu" />
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const innerTrigger = screen.getByText('inner');
    const outerTrigger = screen.getByText('outer');

    fireEvent.contextMenu(innerTrigger);
    await flushMicrotasks();

    expect(screen.queryByTestId('inner-menu')).not.toBe(null);
    expect(screen.queryByTestId('outer-menu')).toBe(null);

    fireEvent.pointerDown(document.body, { pointerType: 'mouse' });
    await flushMicrotasks();

    expect(screen.queryByTestId('inner-menu')).toBe(null);

    fireEvent.contextMenu(outerTrigger);
    await flushMicrotasks();

    expect(screen.queryByTestId('outer-menu')).not.toBe(null);
    expect(screen.queryByTestId('inner-menu')).toBe(null);
  });
});
