import { expect, describe, it } from 'vitest';
import { Drawer, DrawerBackdropCssVariables, DrawerPopupCssVariables } from '@base-ui/react/drawer';
import { createRenderer, describeConformance } from '#test-utils';
import { screen } from '@mui/internal-test-utils';

describe('<Drawer.Backdrop />', () => {
  const { render } = createRenderer();

  describeConformance(<Drawer.Backdrop />, () => ({
    refInstanceof: window.HTMLDivElement,
    render: (node) => {
      return render(<Drawer.Root open>{node}</Drawer.Root>);
    },
  }));

  it('sets pointer-events: none when closed and clears it when open while keeping shared and drawer styles', async () => {
    const { setProps } = await render(
      <Drawer.Root open={false}>
        <Drawer.Portal keepMounted>
          <Drawer.Backdrop data-testid="backdrop" />
          <Drawer.Viewport>
            <Drawer.Popup>Content</Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const backdrop = screen.getByTestId('backdrop');
    expect(backdrop).toHaveAttribute('hidden');
    expect(backdrop).toHaveAttribute('data-closed');
    expect(backdrop.style.pointerEvents).toBe('none');
    expect(backdrop.style.userSelect).toBe('none');
    expect(backdrop.style.getPropertyValue(DrawerBackdropCssVariables.swipeProgress)).toBe('0');
    expect(backdrop.style.getPropertyValue(DrawerPopupCssVariables.swipeStrength)).toBe('1');

    await setProps({ open: true });

    expect(backdrop).not.toHaveAttribute('hidden');
    expect(backdrop).toHaveAttribute('data-open');
    expect(backdrop.style.pointerEvents).toBe('');
    expect(backdrop.style.userSelect).toBe('none');
    expect(backdrop.style.getPropertyValue(DrawerBackdropCssVariables.swipeProgress)).toBe('0');
    expect(backdrop.style.getPropertyValue(DrawerPopupCssVariables.swipeStrength)).toBe('1');
  });

  it('suppresses nested backdrops unless forceRender is true', async () => {
    await render(
      <Drawer.Root open>
        <Drawer.Backdrop data-testid="root-backdrop" />
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup>
              <Drawer.Root open>
                <Drawer.Backdrop data-testid="nested-default" />
                <Drawer.Backdrop data-testid="nested-forced" forceRender />
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup>Nested</Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    expect(screen.getByTestId('root-backdrop')).toHaveAttribute('data-open');
    expect(screen.queryByTestId('nested-default')).toBe(null);
    expect(screen.getByTestId('nested-forced')).toHaveAttribute('data-open');
  });
});
