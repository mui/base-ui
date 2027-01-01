import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen } from '@mui/internal-test-utils';
import { ContextMenu } from '@base-ui/react/context-menu';
import { Menu } from '@base-ui/react/menu';
import { fireTouch, createRenderer, describeConformance, isJSDOM } from '#test-utils';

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
        'ContextMenuRootContext is missing. ContextMenu parts must be placed within <ContextMenu.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('is focusable by default', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    expect(trigger).toHaveAttribute('tabindex', '0');

    await user.tab();

    expect(trigger).toHaveFocus();
  });

  it('allows overriding the default tabIndex', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger" tabIndex={-1}>
          Right click me
        </ContextMenu.Trigger>
      </ContextMenu.Root>,
    );

    expect(screen.getByTestId('trigger')).toHaveAttribute('tabindex', '-1');
  });

  it('is removed from the tab order when disabled', async () => {
    await render(
      <ContextMenu.Root disabled>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
      </ContextMenu.Root>,
    );

    expect(screen.getByTestId('trigger')).toHaveAttribute('tabindex', '-1');
  });

  it('focuses the first item when opened from the keyboard', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>First action</ContextMenu.Item>
              <ContextMenu.Item>Second action</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    await user.tab();
    expect(trigger).toHaveFocus();

    fireEvent.contextMenu(trigger, { button: 0, detail: 0 });
    await flushMicrotasks();

    expect(screen.getByRole('menuitem', { name: 'First action' })).toHaveFocus();
  });

  it('opens and focuses the first item on Shift+F10', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>First action</ContextMenu.Item>
              <ContextMenu.Item>Second action</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    await user.tab();
    expect(trigger).toHaveFocus();

    await user.keyboard('{Shift>}{F10}{/Shift}');

    expect(screen.getByRole('menuitem', { name: 'First action' })).toHaveFocus();
  });

  it('opens and focuses the first item on the Context Menu key', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>First action</ContextMenu.Item>
              <ContextMenu.Item>Second action</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    await user.tab();
    expect(trigger).toHaveFocus();

    await user.keyboard('{ContextMenu}');

    expect(screen.getByRole('menuitem', { name: 'First action' })).toHaveFocus();
  });

  it('focuses the menu when opened by right-click', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>First action</ContextMenu.Item>
              <ContextMenu.Item>Second action</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    fireEvent.contextMenu(screen.getByTestId('trigger'), { button: 2, detail: 0 });
    await flushMicrotasks();

    expect(screen.getByRole('menu')).toHaveFocus();
  });

  it('does not treat a touch context-menu event as keyboard input', async () => {
    await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger data-testid="trigger">Right click me</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>First action</ContextMenu.Item>
              <ContextMenu.Item>Second action</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 0,
      detail: 0,
    });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    await act(async () => {
      screen.getByTestId('trigger').dispatchEvent(event);
    });
    await flushMicrotasks();

    expect(screen.getByRole('menu')).toHaveFocus();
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
    fireEvent.contextMenu(trigger, { button: 2, detail: 1 });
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
    fireEvent.contextMenu(trigger, { button: 2, detail: 1 });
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
    fireEvent.contextMenu(trigger, { button: 2, detail: 1 });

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
    fireEvent.contextMenu(trigger, { button: 2, detail: 1 });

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

    fireEvent.contextMenu(screen.getByTestId('trigger'), { button: 2, detail: 1 });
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

    fireEvent.contextMenu(screen.getByTestId('trigger'), { button: 2, detail: 1 });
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
    fireEvent.contextMenu(screen.getByTestId('trigger'), { button: 2, detail: 1 });

    clock.tick(501);
    await act(async () => {
      hideTrigger();
    });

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
      fireEvent.contextMenu(trigger, { button: 2, detail: 1 });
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

  describe.skipIf(isJSDOM)('long press', () => {
    it('should open menu on long press on touchscreen devices', async () => {
      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      const touchObj = {
        identifier: 0,
        target: trigger,
        clientX: 100,
        clientY: 100,
      };

      fireTouch(trigger, 'touchstart', {
        touches: [touchObj],
      });

      clock.tick(500);

      expect(screen.queryByRole('menu')).not.toBe(null);
    });

    it('should cancel long press when touch moves beyond threshold', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      const touchStartObj = {
        identifier: 0,
        target: trigger,
        clientX: 100,
        clientY: 100,
      };

      fireTouch(trigger, 'touchstart', {
        touches: [touchStartObj],
      });

      // Simulate touch move (more than 10px movement)
      // This should cancel the long press
      const touchMoveObj = {
        identifier: 0,
        target: trigger,
        clientX: 120,
        clientY: 100,
      };

      fireTouch(trigger, 'touchmove', {
        touches: [touchMoveObj],
      });

      clock.tick(500);

      expect(screen.queryByRole('menu')).toBe(null);
      expect(onOpenChange.mock.calls.length).toBe(0);
    });

    it('keeps a pending long press when touch movement stays within the threshold', async () => {
      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      fireTouch(trigger, 'touchstart', {
        touches: [{ identifier: 0, target: trigger, clientX: 100, clientY: 100 }],
      });
      fireTouch(trigger, 'touchmove', {
        touches: [{ identifier: 0, target: trigger, clientX: 105, clientY: 105 }],
      });

      clock.tick(500);

      expect(screen.queryByRole('menu')).not.toBe(null);
    });

    it('cancels a pending long press when the touch ends', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      fireTouch(trigger, 'touchstart', {
        touches: [{ identifier: 0, target: trigger, clientX: 100, clientY: 100 }],
      });
      fireTouch(trigger, 'touchend', {
        changedTouches: [{ identifier: 0, clientX: 100, clientY: 100 }],
      });
      clock.tick(500);

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('cancels a pending long press when the gesture becomes multi-touch', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      const firstTouch = { identifier: 0, target: trigger, clientX: 100, clientY: 100 };
      const touches = [firstTouch, { identifier: 1, target: trigger, clientX: 120, clientY: 100 }];

      fireTouch(trigger, 'touchstart', { touches: [firstTouch] });
      fireTouch(trigger, 'touchmove', { touches });
      fireTouch(trigger, 'touchmove', { touches: [firstTouch] });
      clock.tick(500);

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).toBe(null);

      fireTouch(trigger, 'touchend', { changedTouches: [firstTouch] });
      fireTouch(trigger, 'touchstart', { touches: [firstTouch] });
      fireTouch(trigger, 'touchstart', { touches, changedTouches: [touches[1]] });
      clock.tick(500);

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('delays outside-press dismissal after opening from a long press', async () => {
      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      fireTouch(trigger, 'touchstart', {
        touches: [{ identifier: 0, target: trigger, clientX: 100, clientY: 100 }],
      });
      clock.tick(500);

      fireEvent.mouseDown(document.body);
      expect(screen.queryByRole('menu')).not.toBe(null);

      clock.tick(500);
      fireEvent.mouseDown(document.body);
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('does not open on long press when disabled', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root disabled onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="popup" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      const touchObj = {
        identifier: 0,
        target: trigger,
        clientX: 100,
        clientY: 100,
      };

      fireTouch(trigger, 'touchstart', {
        touches: [touchObj],
      });

      clock.tick(500);

      expect(screen.queryByTestId('popup')).toBe(null);
      expect(onOpenChange.mock.calls.length).toBe(0);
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

    fireEvent.contextMenu(innerTrigger, { button: 2, detail: 1 });
    await flushMicrotasks();

    expect(screen.queryByTestId('inner-menu')).not.toBe(null);
    expect(screen.queryByTestId('outer-menu')).toBe(null);

    fireEvent.pointerDown(document.body, { pointerType: 'mouse' });
    await flushMicrotasks();

    expect(screen.queryByTestId('inner-menu')).toBe(null);

    fireEvent.contextMenu(outerTrigger, { button: 2, detail: 1 });
    await flushMicrotasks();

    expect(screen.queryByTestId('outer-menu')).not.toBe(null);
    expect(screen.queryByTestId('inner-menu')).toBe(null);
  });
});
