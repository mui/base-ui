import { expect, describe, it } from 'vitest';
import { Drawer } from '@base-ui/react/drawer';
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

  it('sets pointer-events: none when closed and keeps portal children interactive', async () => {
    await render(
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
