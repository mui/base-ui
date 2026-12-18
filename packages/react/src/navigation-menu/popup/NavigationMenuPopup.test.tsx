import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';

const sizeTransitionStyles = `
  .test-navigation-menu-popup {
    transition: width 100ms, height 100ms;
    width: var(--popup-width);
    height: var(--popup-height);
  }
`;

function TestSizedNavigationMenu(
  props: NavigationMenu.Root.Props & { keepMountedPortal?: boolean },
) {
  const { keepMountedPortal = false, ...rootProps } = props;

  return (
    <NavigationMenu.Root {...rootProps}>
      {/* eslint-disable-next-line react/no-danger */}
      <style dangerouslySetInnerHTML={{ __html: sizeTransitionStyles }} />
      <NavigationMenu.List style={{ display: 'flex' }}>
        <NavigationMenu.Item value="wide">
          <NavigationMenu.Trigger>Wide</NavigationMenu.Trigger>
          <NavigationMenu.Content>
            <div style={{ width: 700, height: 400 }}>Wide panel</div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        <NavigationMenu.Item value="narrow">
          <NavigationMenu.Trigger>Narrow</NavigationMenu.Trigger>
          <NavigationMenu.Content>
            <div style={{ width: 300, height: 200 }}>Narrow panel</div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal keepMounted={keepMountedPortal}>
        <NavigationMenu.Positioner data-testid="positioner">
          <NavigationMenu.Popup data-testid="popup" className="test-navigation-menu-popup">
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

function spyOnPopupWidthWrites(popup: HTMLElement) {
  const setPropertySpy = vi.spyOn(popup.style, 'setProperty');

  return () =>
    setPropertySpy.mock.calls
      .filter(([property]) => property === '--popup-width')
      .map(([, value]) => value);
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

      await waitFor(() => {
        expect(popup.style.getPropertyValue('--popup-width')).toBe('auto');
      });
      expect(popup.offsetWidth).toBe(700);

      const getPopupWidthWrites = spyOnPopupWidthWrites(popup);

      await user.hover(screen.getByRole('button', { name: 'Narrow' }));

      await waitFor(() => {
        expect(screen.getByText('Narrow panel')).toBeVisible();
      });
      await waitFor(() => {
        expect(getPopupWidthWrites()).toContain('auto');
      });

      expect(getPopupWidthWrites()[0]).toBe('700px');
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
  });
});
