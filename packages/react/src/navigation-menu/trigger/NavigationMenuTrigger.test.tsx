import * as React from 'react';
import { expect, vi, describe, it, onTestFinished } from 'vitest';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createRenderer, describeConformance, isJSDOM, resetBrowserPointer } from '#test-utils';
import { screen, flushMicrotasks, waitFor, act, fireEvent } from '@mui/internal-test-utils';
import userEvent from '@testing-library/user-event';

const rapidHoverAnimationStyles = `
  .test-navigation-menu-popup {
    transition:
      width 350ms cubic-bezier(0.22, 1, 0.36, 1),
      height 350ms cubic-bezier(0.22, 1, 0.36, 1);
    width: var(--popup-width);
    height: var(--popup-height);
  }
`;

function TestNavigationMenuRapidHoverSizing() {
  const [isProductExpanded, setIsProductExpanded] = React.useState(false);

  return (
    <NavigationMenu.Root>
      {/* eslint-disable-next-line react/no-danger */}
      <style dangerouslySetInnerHTML={{ __html: rapidHoverAnimationStyles }} />
      <NavigationMenu.List style={{ display: 'flex' }}>
        <NavigationMenu.Item value="product">
          <NavigationMenu.Trigger>Product</NavigationMenu.Trigger>
          <NavigationMenu.Content>
            <div>
              <button type="button" onClick={() => setIsProductExpanded(true)}>
                Expand Product
              </button>
              {isProductExpanded ? (
                <div style={{ width: 760, height: 460 }}>Expanded product panel</div>
              ) : (
                <div style={{ width: 700, height: 420 }}>Product panel</div>
              )}
            </div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item value="solutions">
          <NavigationMenu.Trigger>Solutions</NavigationMenu.Trigger>
          <NavigationMenu.Content>
            <div style={{ width: 500, height: 320 }}>Solutions panel</div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal>
        <NavigationMenu.Positioner>
          <NavigationMenu.Popup data-testid="popup-root" className="test-navigation-menu-popup">
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

function getPopupWidthCalls(calls: Array<[property: string, value: string, priority?: string]>) {
  return calls.filter((call) => call[0] === '--popup-width').map((call) => call[1]);
}

function getPositionerWidthCalls(
  calls: Array<[property: string, value: string, priority?: string]>,
) {
  return calls.filter((call) => call[0] === '--positioner-width').map((call) => call[1]);
}

function TestActiveItemDropsTrigger({
  registerNavigate,
}: {
  registerNavigate: (navigate: () => void) => void;
}) {
  const [value, setValue] = React.useState<string | null>(null);
  const [aIsActive, setAIsActive] = React.useState(false);

  React.useEffect(() => {
    registerNavigate(() => {
      // Batched: close the menu and drop A's trigger (A becomes the active item rendered inline).
      setValue(null);
      setAIsActive(true);
    });
  }, [registerNavigate]);

  return (
    <NavigationMenu.Root value={value} onValueChange={setValue}>
      <NavigationMenu.List data-testid="list">
        {aIsActive ? (
          <NavigationMenu.Item value="a">
            <a href="#a">A active</a>
          </NavigationMenu.Item>
        ) : (
          <NavigationMenu.Item value="a">
            <NavigationMenu.Trigger>A</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#a">A link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        )}
        <NavigationMenu.Item value="b">
          <NavigationMenu.Trigger>B</NavigationMenu.Trigger>
          <NavigationMenu.Content>
            <NavigationMenu.Link href="#b">B link</NavigationMenu.Link>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal>
        <NavigationMenu.Positioner>
          <NavigationMenu.Popup>
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

describe('<NavigationMenu.Trigger />', () => {
  const { render } = createRenderer();

  describeConformance(<NavigationMenu.Trigger />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render(node) {
      return render(
        <NavigationMenu.Root>
          <NavigationMenu.List>
            <NavigationMenu.Item>{node}</NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>,
      );
    },
  }));

  it('applies the data-disabled style hook only when disabled', async () => {
    function App() {
      const [disabled, setDisabled] = React.useState(true);
      return (
        <div>
          <NavigationMenu.Root>
            <NavigationMenu.List>
              <NavigationMenu.Item>
                <NavigationMenu.Trigger disabled={disabled} data-testid="trigger">
                  Overview
                </NavigationMenu.Trigger>
              </NavigationMenu.Item>
            </NavigationMenu.List>
          </NavigationMenu.Root>
          <button type="button" onClick={() => setDisabled(false)}>
            enable
          </button>
        </div>
      );
    }

    await render(<App />);
    const trigger = screen.getByTestId('trigger');
    expect(trigger).toHaveAttribute('data-disabled', '');

    fireEvent.click(screen.getByText('enable'));
    expect(trigger).not.toHaveAttribute('data-disabled');
  });

  it('opens a vertical menu with the mirrored arrow key in RTL mode', async () => {
    await render(
      <DirectionProvider direction="rtl">
        <NavigationMenu.Root orientation="vertical">
          <NavigationMenu.List>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>Overview</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#">Quick Start</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </DirectionProvider>,
    );

    const trigger = screen.getByRole('button', { name: 'Overview' });
    trigger.focus();

    await userEvent.keyboard('{ArrowLeft}');

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Quick Start' })).toBeVisible();
    });
  });

  it.skipIf(isJSDOM).each([
    ['ArrowDown', '{ArrowDown}'],
    ['Enter', '{Enter}'],
    ['Space', ' '],
  ])('keeps focus on the trigger when opened with %s', async (_keyName, key) => {
    await render(
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Overview</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#quick-start">Quick Start</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Overview' });
    trigger.focus();

    await userEvent.keyboard(key);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Quick Start' })).toBeVisible();
    });
    await act(async () => new Promise(requestAnimationFrame));

    expect(trigger).toHaveFocus();
  });

  it.skipIf(isJSDOM)('handles focus and positioner height', async () => {
    await render(
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Overview</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#">Quick Start</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Handbook</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#">Styling Base UI components</NavigationMenu.Link>
            </NavigationMenu.Content>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#">Second Link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner data-testid="positioner">
            <NavigationMenu.Popup style={{ lineHeight: '18px' }}>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    const overviewButton = screen.getByRole('button', { name: 'Overview' });
    await act(async () => {
      overviewButton.focus();
    });

    await userEvent.keyboard('{ArrowDown}');
    await flushMicrotasks();

    const positioner = screen.getByTestId('positioner');
    await waitFor(() => {
      expect(
        Math.abs(
          parseInt(getComputedStyle(positioner).getPropertyValue('--positioner-height'), 10) - 18,
        ),
      ).toBeLessThanOrEqual(1);
    });

    const overviewLink = screen.getByRole('link', { name: 'Quick Start' });
    await waitFor(() => {
      expect(overviewButton).toHaveFocus();
    });

    await userEvent.tab();

    await waitFor(() => {
      expect(overviewLink).toHaveFocus();
    });

    await userEvent.tab({ shift: true });

    await waitFor(() => {
      expect(overviewButton).toHaveFocus();
    });

    await userEvent.keyboard('{ArrowRight}');
    const handbookButton = screen.getByRole('button', { name: 'Handbook' });
    await waitFor(() => {
      expect(handbookButton).toHaveFocus();
    });

    await userEvent.keyboard('{ArrowDown}');
    await flushMicrotasks();

    await waitFor(() => {
      expect(
        Math.abs(
          parseInt(getComputedStyle(positioner).getPropertyValue('--positioner-height'), 10) - 36,
        ),
      ).toBeLessThanOrEqual(1);
    });

    const handbookLink = screen.getByRole('link', { name: 'Styling Base UI components' });
    await waitFor(() => {
      expect(handbookButton).toHaveFocus();
    });

    await userEvent.tab();

    await waitFor(() => {
      expect(handbookLink).toHaveFocus();
    });

    await userEvent.tab({ shift: true });
    await waitFor(() => {
      expect(handbookButton).toHaveFocus();
    });

    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => {
      expect(overviewButton).toHaveFocus();
    });

    await userEvent.keyboard('{ArrowDown}');
    await flushMicrotasks();
    await waitFor(() => {
      expect(
        Math.abs(
          parseInt(getComputedStyle(positioner).getPropertyValue('--positioner-height'), 10) - 18,
        ),
      ).toBeLessThanOrEqual(1);
    });
    await waitFor(() => {
      expect(overviewButton).toHaveFocus();
    });
  });

  it.skipIf(isJSDOM)(
    'restores the positioner width after hovering a trigger without content',
    async () => {
      const { userEvent: user } = await import('vitest/browser');
      onTestFinished(resetBrowserPointer);
      await render(
        <NavigationMenu.Root delay={0}>
          <NavigationMenu.List style={{ display: 'flex' }}>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>noContent</NavigationMenu.Trigger>
            </NavigationMenu.Item>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>withContent</NavigationMenu.Trigger>
              <NavigationMenu.Content style={{ width: 200 }}>
                <NavigationMenu.Link href="#">Styling Base UI components</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner data-testid="positioner">
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );

      const noContentButton = screen.getByRole('button', { name: 'noContent' });
      const withContentButton = screen.getByRole('button', { name: 'withContent' });

      await act(() => user.hover(withContentButton));
      expect(await screen.findByRole('link')).toBeVisible();
      await act(() => user.hover(noContentButton));
      await waitFor(() => expect(noContentButton).toHaveAttribute('data-popup-open'));
      expect(screen.queryByRole('link')).toBe(null);
      // The list ignores the pointer until the mouse moves, so the first hover can't wait for a hit.
      await act(() => user.hover(withContentButton, { force: true }));
      await act(() => user.hover(withContentButton, { position: { x: 5, y: 5 } }));

      await waitFor(() => {
        const handbookLink = screen.getByRole('link', { name: 'Styling Base UI components' });

        expect(handbookLink).toBeVisible();
      });

      const positioner = await screen.findByTestId('positioner');

      await waitFor(() => {
        expect(
          Math.abs(
            parseInt(getComputedStyle(positioner).getPropertyValue('--positioner-width'), 10) - 200,
          ),
        ).toBeLessThanOrEqual(1);
      });
    },
  );

  it.skipIf(isJSDOM)('repositions the positioner when switching triggers via hover', async () => {
    const { user: rendererUser } = await render(
      <NavigationMenu.Root>
        <NavigationMenu.List style={{ display: 'flex' }}>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Overview</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#">Overview Link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Handbook</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#">Handbook Link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner data-testid="positioner">
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
    const user = rendererUser.setup({ pointerEventsCheck: 0 });

    const overviewButton = screen.getByRole('button', { name: 'Overview' });
    const handbookButton = screen.getByRole('button', { name: 'Handbook' });

    await user.pointer([{ target: overviewButton }]);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Overview Link' })).toBeVisible();
    });

    const positioner = screen.getByTestId('positioner');
    const firstLeft = positioner.getBoundingClientRect().left;

    await user.pointer([{ target: handbookButton, releasePrevious: true }]);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Handbook Link' })).toBeVisible();
    });

    await waitFor(() => {
      const secondLeft = positioner.getBoundingClientRect().left;
      expect(Math.abs(secondLeft - firstLeft)).toBeGreaterThan(20);
    });
  });

  it.skipIf(isJSDOM)(
    'does not let a previously hovered trigger reapply popup sizes after a later switch',
    async () => {
      const { user: rendererUser } = await render(<TestNavigationMenuRapidHoverSizing />);

      // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
      const user = rendererUser.setup({ pointerEventsCheck: 0 });

      await user.hover(screen.getByRole('button', { name: 'Product' }));

      const popupRoot = await screen.findByTestId('popup-root');
      const setPropertySpy = vi.spyOn(popupRoot.style, 'setProperty');
      const getWidthCallsSince = (startIndex = 0) =>
        getPopupWidthCalls(
          setPropertySpy.mock.calls.slice(startIndex) as Array<
            [property: string, value: string, priority?: string]
          >,
        );

      await waitFor(() => {
        expect(popupRoot.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popupRoot.offsetWidth).toBe(700);

      const callsBeforeSolutionsHover = setPropertySpy.mock.calls.length;

      await user.hover(screen.getByRole('button', { name: 'Solutions' }));

      await waitFor(() => {
        expect(screen.getByText('Solutions panel')).toBeVisible();
      });

      await waitFor(() => {
        expect(getWidthCallsSince(callsBeforeSolutionsHover)).toContain('500px');
      });

      await waitFor(() => {
        expect(popupRoot.style.getPropertyValue('--popup-width')).toBe('auto');
      });

      // Once the switch has settled, Product's stale size must not have been applied after Solutions'.
      const popupWidthCallsAfterSwitch = getWidthCallsSince(callsBeforeSolutionsHover);
      const solutionsWidthIndex = popupWidthCallsAfterSwitch.indexOf('500px');
      expect(popupWidthCallsAfterSwitch.slice(solutionsWidthIndex + 1)).not.toContain('700px');

      setPropertySpy.mockRestore();
    },
  );

  it.skipIf(isJSDOM)(
    'does not let interrupted mutation resizing reapply popup sizes after a later switch',
    async () => {
      const { user: rendererUser } = await render(<TestNavigationMenuRapidHoverSizing />);

      // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
      const user = rendererUser.setup({ pointerEventsCheck: 0 });

      await user.hover(screen.getByRole('button', { name: 'Product' }));

      const popupRoot = await screen.findByTestId('popup-root');
      const positioner = popupRoot.parentElement as HTMLElement;
      const setPositionerPropertySpy = vi.spyOn(positioner.style, 'setProperty');
      const getPositionerWidthCallsSince = (startIndex = 0) =>
        getPositionerWidthCalls(
          setPositionerPropertySpy.mock.calls.slice(startIndex) as Array<
            [property: string, value: string, priority?: string]
          >,
        );

      await waitFor(() => {
        expect(popupRoot.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popupRoot.offsetWidth).toBe(700);

      let popupWidth = 700;
      let popupHeight = 420;

      Object.defineProperty(popupRoot, 'offsetWidth', {
        configurable: true,
        get: () => popupWidth,
      });
      Object.defineProperty(popupRoot, 'offsetHeight', {
        configurable: true,
        get: () => popupHeight,
      });

      popupRoot.style.setProperty('--popup-width', '700px');
      popupRoot.style.setProperty('--popup-height', '420px');

      popupWidth = 760;
      popupHeight = 460;
      await user.click(screen.getByRole('button', { name: 'Expand Product' }));

      await waitFor(() => {
        expect(
          setPositionerPropertySpy.mock.calls.some(
            (call) => call[0] === '--positioner-width' && call[1] === '760px',
          ),
        ).toBe(true);
      });

      popupWidth = 500;
      popupHeight = 320;
      const callsBeforeSolutionsHover = setPositionerPropertySpy.mock.calls.length;

      await user.hover(screen.getByRole('button', { name: 'Solutions' }));

      await waitFor(() => {
        expect(screen.getByText('Solutions panel')).toBeVisible();
      });

      await waitFor(() => {
        expect(getPositionerWidthCallsSince(callsBeforeSolutionsHover)).toContain('500px');
      });

      await waitFor(() => {
        expect(positioner.style.getPropertyValue('--positioner-width')).toBe('500px');
      });

      // Once the switch has settled, the interrupted 760px resize must not have been applied after
      // Solutions' size.
      const positionerWidthCallsAfterSwitch =
        getPositionerWidthCallsSince(callsBeforeSolutionsHover);
      const solutionsWidthIndex = positionerWidthCallsAfterSwitch.indexOf('500px');
      expect(positionerWidthCallsAfterSwitch.slice(solutionsWidthIndex + 1)).not.toContain('760px');

      setPositionerPropertySpy.mockRestore();
    },
  );

  it.skipIf(isJSDOM)(
    'releases the pointer-events lock on the list when the open trigger unmounts',
    async () => {
      let navigate = () => {};

      const { user: rendererUser } = await render(
        <TestActiveItemDropsTrigger
          registerNavigate={(fn) => {
            navigate = fn;
          }}
        />,
      );

      // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
      const user = rendererUser.setup({ pointerEventsCheck: 0 });

      const list = screen.getByTestId('list');
      const triggerA = screen.getByRole('button', { name: 'A' });

      // Opening A's flyout by hovering the trigger locks the list with `pointer-events: none` (safe polygon),
      // while the pointer stays on the trigger rather than the popup.
      await user.pointer([{ target: triggerA }]);
      await waitFor(() => {
        expect(screen.getByRole('link', { name: 'A link' })).toBeVisible();
      });
      await waitFor(() => {
        expect(list.style.pointerEvents).toBe('none');
      });

      // Drop A's trigger and close the menu in one update, while the pointer is still on the trigger, so none
      // of the trigger-scoped release paths run before the trigger unmounts.
      await act(async () => {
        navigate();
      });

      await waitFor(() => {
        expect(list.style.pointerEvents).toBe('');
      });
    },
  );

  it.skipIf(isJSDOM)(
    'releases the pointer-events lock when the pointer sweeps across a trigger without the menu opening',
    async () => {
      // Keep the real pointer from re-entering A after the simulated sweep.
      await resetBrowserPointer();
      const { user: rendererUser } = await render(
        <NavigationMenu.Root>
          <NavigationMenu.List data-testid="list">
            <NavigationMenu.Item value="a">
              <NavigationMenu.Trigger>A</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#a">A link</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
            <NavigationMenu.Item value="b">
              <NavigationMenu.Trigger>B</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#b">B link</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal keepMounted>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );

      // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
      const user = rendererUser.setup({ pointerEventsCheck: 0 });

      const list = screen.getByTestId('list');
      const triggerA = screen.getByRole('button', { name: 'A' });

      // Sweep across the trigger and leave before the rest delay elapses, so the menu
      // never opens. `mouseenter` applies the safe-polygon pointer-events lock on the
      // list eagerly (the Portal is `keepMounted`, so the floating element exists while
      // closed); without an open -> close cycle nothing releases it.
      await user.pointer([{ target: triggerA }, { target: document.body }]);

      await waitFor(() => {
        expect(list.style.pointerEvents).toBe('');
      });
      expect(screen.queryByRole('link', { name: 'A link' })).toBe(null);
    },
  );
});
