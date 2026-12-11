import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';

const sizeTransitionStyles = `
  .test-navigation-menu-popup {
    transition: width 100ms, height 100ms;
    width: var(--popup-width);
    height: var(--popup-height);
  }
`;

function TestSizedNavigationMenu(
  props: NavigationMenu.Root.Props & {
    keepMountedPortal?: boolean;
    keepMountedContent?: boolean;
    narrowExtra?: boolean;
    wideExtra?: boolean;
    inlinePopupRef?: boolean;
    inlineContentRef?: boolean;
  },
) {
  const {
    keepMountedPortal = false,
    keepMountedContent = false,
    narrowExtra = false,
    wideExtra = false,
    inlinePopupRef = false,
    inlineContentRef = false,
    ...rootProps
  } = props;

  return (
    <NavigationMenu.Root {...rootProps}>
      {/* eslint-disable-next-line react/no-danger */}
      <style dangerouslySetInnerHTML={{ __html: sizeTransitionStyles }} />
      <NavigationMenu.List style={{ display: 'flex' }}>
        <NavigationMenu.Item value="wide">
          <NavigationMenu.Trigger>Wide</NavigationMenu.Trigger>
          <NavigationMenu.Content
            keepMounted={keepMountedContent}
            // A new callback ref on every render detaches and re-attaches the same content.
            ref={inlineContentRef ? (node) => void node : undefined}
          >
            <div style={{ width: 700, height: 400 }}>Wide panel</div>
            {wideExtra && <div data-testid="wide-extra" style={{ width: 700, height: 50 }} />}
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        <NavigationMenu.Item value="narrow">
          <NavigationMenu.Trigger>Narrow</NavigationMenu.Trigger>
          <NavigationMenu.Content keepMounted={keepMountedContent}>
            <div style={{ width: 300, height: 200 }}>Narrow panel</div>
            {narrowExtra && <div data-testid="narrow-extra" style={{ width: 300, height: 50 }} />}
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal keepMounted={keepMountedPortal}>
        <NavigationMenu.Positioner data-testid="positioner">
          <NavigationMenu.Popup
            data-testid="popup"
            className="test-navigation-menu-popup"
            // A new callback ref on every render detaches and re-attaches the same popup.
            ref={inlinePopupRef ? (node) => void node : undefined}
          >
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

function spyOnPopupWidthWrites(popup: HTMLElement, sizeProperty = '--popup-width') {
  const setPropertySpy = vi.spyOn(popup.style, 'setProperty');

  return () =>
    setPropertySpy.mock.calls
      .filter(([property]) => property === sizeProperty)
      .map(([, value]) => value);
}

function TestDeferredControlledNavigationMenu() {
  const [value, setValue] = React.useState<string | null>('wide');

  return (
    <TestSizedNavigationMenu
      value={value}
      onValueChange={(nextValue) => {
        setTimeout(() => setValue(nextValue));
      }}
    />
  );
}

function waitForAnimationFrames() {
  return act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function waitForAutoPopupSize(popup: HTMLElement) {
  await waitFor(() => {
    expect(popup.style.getPropertyValue('--popup-width')).toBe('auto');
  });
}

describe('<NavigationMenu.Popup />', () => {
  const { render } = createRenderer();

  describeConformance(<NavigationMenu.Popup />, () => ({
    refInstanceof: window.HTMLElement,
    render(node) {
      return render(
        <NavigationMenu.Root value="test">
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>{node}</NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );
    },
  }));

  describe.skipIf(isJSDOM)('size transitions', () => {
    it('transitions from the previous panel size when switching items by hover', async () => {
      const { user: rendererUser } = await render(<TestSizedNavigationMenu />);
      // The safe-polygon lock sets `pointer-events: none` on the list while hovering.
      const user = rendererUser.setup({ pointerEventsCheck: 0 });

      await user.hover(screen.getByRole('button', { name: 'Wide' }));

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');

      await waitFor(() => {
        expect(popup.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popup.offsetWidth).toBe(700);
      expect(positioner.style.getPropertyValue('--positioner-width')).toBe('700px');

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await user.hover(screen.getByRole('button', { name: 'Narrow' }));

      await waitFor(() => {
        expect(screen.getByText('Narrow panel')).toBeVisible();
      });
      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });

      expect(getPopupWidthWrites()[0]).toBe('700px');
      expect(positioner.style.getPropertyValue('--positioner-width')).toBe('300px');
    });

    it('transitions from the previous panel size when the controlled value switches', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="wide" />);

      const popup = await screen.findByTestId('popup');

      await waitFor(() => {
        expect(popup.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popup.offsetWidth).toBe(700);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'narrow' });

      await waitFor(() => {
        expect(screen.getByText('Narrow panel')).toBeVisible();
      });
      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });

      expect(getPopupWidthWrites()[0]).toBe('700px');
    });

    it('transitions from the previous panel size when the popup has an inline ref', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="wide" inlinePopupRef />);

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);
      expect(popup.offsetWidth).toBe(700);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'narrow' });

      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });

      const popupWidthWrites = getPopupWidthWrites();
      expect(popupWidthWrites[0]).toBe('700px');
      expect(popupWidthWrites.indexOf('300px')).toBeLessThan(popupWidthWrites.indexOf('auto'));
    });

    it.each([
      { name: 'mounted', keepMountedContent: false },
      { name: 'kept-mounted', keepMountedContent: true },
    ])(
      'sizes the positioner once when switching to $name content',
      async ({ keepMountedContent }) => {
        const { setProps } = await render(
          <TestSizedNavigationMenu value="wide" keepMountedContent={keepMountedContent} />,
        );

        const popup = await screen.findByTestId('popup');
        const positioner = screen.getByTestId('positioner');
        await waitForAutoPopupSize(popup);

        const getPositionerWidthWrites = spyOnPopupWidthWrites(positioner, '--positioner-width');

        await setProps({ value: 'narrow' });
        await waitForAutoPopupSize(popup);

        expect(getPositionerWidthWrites()).toEqual(['300px']);
      },
    );

    it('transitions back when switching to content that is still leaving', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const { setProps } = await render(<TestSizedNavigationMenu value="wide" />);

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);

      // Keeps the wide content mounted in its exit transition.
      const wideContent = screen.getByText('Wide panel').parentElement!;
      const exitAnimation = wideContent.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 5000,
      });

      await setProps({ value: 'narrow' });
      await waitFor(() => {
        expect(popup.offsetWidth).toBe(300);
      });
      expect(wideContent).toHaveAttribute('data-ending-style');

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'wide' });

      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('700px');
      });
      expect(getPopupWidthWrites()[0]).toBe('300px');

      await act(async () => {
        exitAnimation.finish();
      });
    });

    it('does not resize the popup when content with an inline ref re-renders', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="wide" inlineContentRef />);

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ delay: 100 });
      await waitForAnimationFrames();

      expect(getPopupWidthWrites()).toEqual([]);
    });

    it('transitions from the grown panel size when the content grew without a DOM change', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="wide" />);

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');
      await waitForAutoPopupSize(popup);
      expect(positioner.style.getPropertyValue('--positioner-height')).toBe('400px');

      // Inline styles aren't observed as content changes, like an image that loads.
      screen.getByText('Wide panel').style.height = '450px';
      await waitForAnimationFrames();
      expect(popup.offsetHeight).toBe(450);
      expect(positioner.style.getPropertyValue('--positioner-height')).toBe('400px');

      const getPopupHeightWrites = spyOnPopupWidthWrites(popup, '--popup-height');

      await setProps({ value: 'narrow' });

      expect(getPopupHeightWrites()[0]).toBe('450px');
    });

    it('does not start from the closed panel size when reopening a kept-mounted popup', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="wide" keepMountedPortal />);

      const popup = await screen.findByTestId('popup');

      await waitFor(() => {
        expect(popup.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popup.offsetWidth).toBe(700);

      await setProps({ value: null });

      await waitFor(() => {
        expect(screen.getByTestId('positioner')).not.toBeVisible();
      });

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'narrow' });

      await waitFor(() => {
        expect(screen.getByText('Narrow panel')).toBeVisible();
      });
      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });

      expect(getPopupWidthWrites()).not.toContain('700px');
    });

    it('transitions from the previous panel size when the app applies the requested value later', async () => {
      await render(<TestDeferredControlledNavigationMenu />);

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);
      expect(popup.offsetWidth).toBe(700);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      fireEvent.click(screen.getByRole('button', { name: 'Narrow' }));

      await waitFor(() => {
        expect(screen.getByText('Narrow panel')).toBeVisible();
      });
      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('300px');
      });

      // The narrow panel's size is applied right after the wide panel's size it animates from.
      const popupWidthWrites = getPopupWidthWrites();
      const narrowWidthIndex = popupWidthWrites.indexOf('300px');
      expect(narrowWidthIndex).toBeGreaterThan(0);
      expect(popupWidthWrites[narrowWidthIndex - 1]).toBe('700px');
    });

    it('starts a switch during a running size transition from the in-flight size', async () => {
      // A controlled value keeps a resting pointer from switching items by hover first.
      const { setProps } = await render(<TestSizedNavigationMenu value="narrow" />);

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');
      await waitForAutoPopupSize(popup);

      // Fixed sizes between the two panel sizes stand in for a running transition.
      popup.style.setProperty('--popup-width', '500px');
      popup.style.setProperty('--popup-height', '300px');
      positioner.style.setProperty('--positioner-width', '700px');
      positioner.style.setProperty('--positioner-height', '400px');
      expect(popup.offsetWidth).toBe(500);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'wide' });

      expect(getPopupWidthWrites()[0]).toBe('500px');
    });

    it('keeps the frozen size when the window resizes during the exit transition', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const { setProps } = await render(<TestSizedNavigationMenu value="wide" keepMountedPortal />);

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');
      await waitForAutoPopupSize(popup);

      // Keeps the popup mounted in its exit transition.
      const exitAnimation = popup.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 5000 });

      await setProps({ value: null });

      expect(popup).toHaveAttribute('data-ending-style');
      expect(popup.style.getPropertyValue('--popup-width')).toBe('700px');

      fireEvent(window, new Event('resize'));
      await waitForAnimationFrames();

      expect(popup).toHaveAttribute('data-ending-style');
      expect(popup.style.getPropertyValue('--popup-width')).toBe('700px');
      expect(positioner.style.getPropertyValue('--positioner-width')).toBe('700px');

      await act(async () => {
        exitAnimation.finish();
      });
    });

    it('does not restart a switch transition when the inactive kept-mounted content changes', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const { setProps } = await render(
        <TestSizedNavigationMenu value="wide" keepMountedContent />,
      );

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);

      // Keeps the switch transition running until the test finishes it.
      const sizeAnimation = popup.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 5000 });
      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'narrow' });
      await waitForAnimationFrames();
      const switchWidthWrites = getPopupWidthWrites();
      expect(switchWidthWrites).toEqual(['700px', '300px']);

      await setProps({ value: 'narrow', wideExtra: true });
      const wideExtra = screen.getByTestId('wide-extra');
      expect(wideExtra).not.toBe(null);
      await waitForAnimationFrames();

      sizeAnimation.finish();
      await waitForAutoPopupSize(popup);

      const popupWidthWrites = getPopupWidthWrites();
      expect(popupWidthWrites).toEqual(['700px', '300px', 'auto']);
    });

    it('resizes a running switch transition when the active content changes', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const { setProps } = await render(
        <TestSizedNavigationMenu value="wide" keepMountedContent />,
      );

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);

      // Keeps the switch transition running until the test finishes it.
      const sizeAnimation = popup.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 5000 });
      const getPopupHeightWrites = spyOnPopupWidthWrites(popup, '--popup-height');

      await setProps({ value: 'narrow' });
      await waitForAnimationFrames();
      const switchHeightWrites = getPopupHeightWrites();
      expect(switchHeightWrites).toEqual(['400px', '200px']);

      await setProps({ value: 'narrow', narrowExtra: true });

      await waitFor(() => {
        const popupHeightWrites = getPopupHeightWrites();
        expect(popupHeightWrites).toContain('250px');
      });
      sizeAnimation.finish();
    });

    it('does not resize the popup when inactive kept-mounted content changes', async () => {
      const { setProps } = await render(
        <TestSizedNavigationMenu value="wide" keepMountedContent />,
      );

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);
      expect(screen.getByText('Narrow panel')).not.toBeVisible();

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ narrowExtra: true });
      await waitForAnimationFrames();

      expect(screen.getByTestId('narrow-extra')).not.toBe(null);
      expect(getPopupWidthWrites()).toEqual([]);
    });

    it('resizes the positioner when the active content changes in place', async () => {
      const { setProps } = await render(<TestSizedNavigationMenu value="narrow" />);

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');
      await waitForAutoPopupSize(popup);
      expect(positioner.style.getPropertyValue('--positioner-height')).toBe('200px');

      await setProps({ narrowExtra: true });

      await waitFor(() => {
        expect(positioner.style.getPropertyValue('--positioner-height')).toBe('250px');
      });
    });

    it('sizes the positioner when rendered open by default', async () => {
      await render(<TestSizedNavigationMenu defaultValue="wide" />);

      const positioner = await screen.findByTestId('positioner');

      await waitFor(() => {
        expect(positioner.style.getPropertyValue('--positioner-width')).toBe('700px');
      });
    });

    it('sizes the positioner once when opening with kept-mounted content', async () => {
      const setPropertySpy = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty');
      const { setProps } = await render(
        <TestSizedNavigationMenu value={null} keepMountedContent />,
      );

      await setProps({ value: 'wide' });

      const popup = await screen.findByTestId('popup');
      const positioner = screen.getByTestId('positioner');
      await waitForAutoPopupSize(popup);

      const positionerWidthWrites = setPropertySpy.mock.calls
        .filter(
          ([property], index) =>
            property === '--positioner-width' &&
            setPropertySpy.mock.contexts[index] === positioner.style,
        )
        .map(([, value]) => value);
      // Resetting mocks after each test keeps a prototype spy installed, and later spies on
      // `style.setProperty` would reuse it.
      setPropertySpy.mockRestore();
      expect(positionerWidthWrites).toEqual(['700px']);
    });

    it('transitions once when switching to kept-mounted content', async () => {
      const { setProps } = await render(
        <TestSizedNavigationMenu value="wide" keepMountedContent />,
      );

      const popup = await screen.findByTestId('popup');
      await waitForAutoPopupSize(popup);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await setProps({ value: 'narrow' });

      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });
      await waitForAnimationFrames();

      const popupWidthWrites = getPopupWidthWrites();
      expect(popupWidthWrites[0]).toBe('700px');
      expect(popupWidthWrites.filter((width) => width === '300px')).toHaveLength(1);
      expect(popupWidthWrites.indexOf('300px')).toBeLessThan(popupWidthWrites.indexOf('auto'));
    });
  });
});
