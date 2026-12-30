import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Menu.Portal />', () => {
  const { render } = createRenderer();

  describeConformance(<Menu.Portal keepMounted />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Menu.Root>{node}</Menu.Root>);
    },
  }));

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Menu.Root open>
        <Menu.Portal {...props.portal}>
          <Menu.Positioner>
            <Menu.Popup data-testid="popup">{props.children}</Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
  });

  describe('prop: id', () => {
    it('points the aria-owns relationship at the portal with that id', async () => {
      await render(
        <Menu.Root open>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal id="custom-portal">
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const owner = document.querySelector('[aria-owns]');
      expect(owner).toHaveAttribute('aria-owns', 'custom-portal');
      expect(document.getElementById('custom-portal')).toContainElement(screen.getByRole('menu'));
    });
  });

  describe('prop: render', () => {
    it.each([
      { name: 'replaces', id: 'rendered-portal' },
      { name: 'removes', id: undefined },
    ])('points aria-owns only at an id that the rendered portal $name', async ({ id }) => {
      await render(
        <Menu.Root open>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal data-testid="portal" render={(props) => <div {...props} id={id} />}>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      expect(screen.getByTestId('portal').id).toBe(id ?? '');

      const owns = document.querySelector('[aria-owns]')?.getAttribute('aria-owns');
      expect(owns ?? null).toBe(id ?? null);
    });
  });

  describe('prop: container', () => {
    it.each([
      { controlled: false, keepMounted: false },
      { controlled: true, keepMounted: false },
      { controlled: false, keepMounted: true },
    ])(
      'mounts and focuses an initially open menu inside an ancestor ref (controlled=$controlled, keepMounted=$keepMounted)',
      async ({ controlled, keepMounted }) => {
        function Test() {
          const container = React.useRef<HTMLDivElement>(null);
          return (
            <div ref={container} data-testid="container">
              <Menu.Root defaultOpen={!controlled} open={controlled ? true : undefined}>
                <Menu.Trigger>Open menu</Menu.Trigger>
                <Menu.Portal container={container} keepMounted={keepMounted} data-testid="portal">
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </div>
          );
        }

        // React 18's StrictMode effect replay can hide incorrect initial placement.
        await render(<Test />, { strict: false });

        expect(screen.getByTestId('container')).toContainElement(screen.getByTestId('portal'));
        expect(screen.getByTestId('container')).toContainElement(screen.getByRole('menu'));
        await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
      },
    );

    it('keeps a closed menu inside an ancestor ref when opening', async () => {
      function Test({ open }: { open: boolean }) {
        const container = React.useRef<HTMLDivElement>(null);
        return (
          <div ref={container} data-testid="container">
            <Menu.Root open={open}>
              <Menu.Trigger>Open menu</Menu.Trigger>
              <Menu.Portal container={container} keepMounted>
                <Menu.Positioner>
                  <Menu.Popup data-testid="popup">
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        );
      }

      const { setProps } = await render(<Test open={false} />, { strict: false });
      const container = screen.getByTestId('container');
      const popup = screen.getByTestId('popup');
      expect(screen.queryByRole('menu')).toBeNull();
      expect(container).toContainElement(popup);

      await setProps({ open: true });

      expect(screen.getByRole('menu')).toBe(popup);
      expect(container).toContainElement(popup);
    });
  });
});
