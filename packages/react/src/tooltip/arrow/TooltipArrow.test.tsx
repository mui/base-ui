import { expect, describe, it } from 'vitest';
import { Tooltip } from '@base-ui/react/tooltip';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { arrowConformanceTests, createRenderer, describeConformance } from '#test-utils';

describe('<Tooltip.Arrow />', () => {
  const { render } = createRenderer();

  arrowConformanceTests(Tooltip);

  describeConformance(<Tooltip.Arrow />, () => ({
    refInstanceof: window.Element,
    render(node) {
      return render(
        <Tooltip.Root open>
          <Tooltip.Portal>
            <Tooltip.Positioner>
              <Tooltip.Popup>{node}</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>,
      );
    },
  }));

  it('marks the arrow data-instant dismiss when Escape closes the tooltip', async () => {
    await render(
      <Tooltip.Root>
        <Tooltip.Trigger delay={0}>Trigger</Tooltip.Trigger>
        <Tooltip.Portal keepMounted>
          <Tooltip.Positioner>
            <Tooltip.Popup>
              <Tooltip.Arrow data-testid="arrow" />
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Trigger' });
    await act(async () => trigger.focus());

    await waitFor(() => {
      expect(screen.getByTestId('arrow')).toHaveAttribute('data-open');
    });

    fireEvent.keyDown(trigger, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByTestId('arrow')).not.toHaveAttribute('data-open');
    });
    expect(screen.getByTestId('arrow')).toHaveAttribute('data-instant', 'dismiss');
  });
});
