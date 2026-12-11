import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { createRenderer, describeConformance } from '#test-utils';
import { screen } from '@mui/internal-test-utils';

describe('<Combobox.GroupLabel />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.GroupLabel />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Combobox.Root open>
          <Combobox.Group>{node}</Combobox.Group>
        </Combobox.Root>,
      );
    },
  }));

  describe('a11y attributes', () => {
    it('does not schedule updates on groups being deleted', async () => {
      const groups = Array.from({ length: 80 }, (_, index) => index);
      function Test() {
        const [removed, setRemoved] = React.useState(0);
        React.useEffect(() => {
          if (removed < groups.length) {
            setRemoved(removed + 1);
          }
        }, [removed]);
        return (
          <Combobox.Root open>
            <output data-testid="removed">{removed}</output>
            {groups.slice(removed).map((group) => (
              <Combobox.Group key={group}>
                <Combobox.GroupLabel>Group {group}</Combobox.GroupLabel>
              </Combobox.Group>
            ))}
          </Combobox.Root>
        );
      }

      await render(<Test />);
      expect(screen.getByTestId('removed')).toHaveTextContent('80');
      expect(screen.queryByRole('group')).not.toBeInTheDocument();
    });

    it('clears a removed label while the group remains mounted', async () => {
      function Test({ showLabel }: { showLabel: boolean }) {
        return (
          <React.StrictMode>
            <Combobox.Root open>
              <Combobox.Group>
                {showLabel && <Combobox.GroupLabel id="label">Label</Combobox.GroupLabel>}
              </Combobox.Group>
            </Combobox.Root>
          </React.StrictMode>
        );
      }

      const { rerender } = await render(<Test showLabel />);
      const group = screen.getByRole('group');
      expect(group).toHaveAttribute('aria-labelledby', 'label');
      await rerender(<Test showLabel={false} />);
      expect(group).not.toHaveAttribute('aria-labelledby');
      await rerender(<Test showLabel />);
      expect(group).toHaveAttribute('aria-labelledby', 'label');
    });

    it('wires to group aria-labelledby', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel>Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const group = screen.getByRole('group');
      const label = screen.getByText('Label');
      expect(group).toHaveAttribute('aria-labelledby', label.id);
    });

    it('is hidden from the accessibility tree by default', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel>Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      expect(screen.getByText('Label')).toHaveAttribute('aria-hidden', 'true');
    });

    it('allows overriding aria-hidden', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel aria-hidden={undefined}>Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      expect(screen.getByText('Label')).not.toHaveAttribute('aria-hidden');
    });

    it('uses provided id in aria-labelledby', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel id="test-group">Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const group = screen.getByRole('group');
      expect(group).toHaveAttribute('aria-labelledby', 'test-group');
    });

    it('does not let an older label cleanup clear a newer label', async () => {
      function Test({ labels }: { labels: 'old' | 'both' | 'new' }) {
        return (
          <Combobox.Root open>
            <Combobox.Group>
              {labels !== 'new' && (
                <Combobox.GroupLabel key="old" id="old-label">
                  Old
                </Combobox.GroupLabel>
              )}
              {labels !== 'old' && (
                <Combobox.GroupLabel key="new" id="new-label">
                  New
                </Combobox.GroupLabel>
              )}
            </Combobox.Group>
          </Combobox.Root>
        );
      }

      const { rerender } = await render(<Test labels="old" />);

      const group = screen.getByRole('group');
      expect(group).toHaveAttribute('aria-labelledby', 'old-label');

      await rerender(<Test labels="both" />);
      expect(group).toHaveAttribute('aria-labelledby', 'new-label');

      await rerender(<Test labels="new" />);
      expect(group).toHaveAttribute('aria-labelledby', 'new-label');
    });
  });

  describe('prop: render', () => {
    it('labels the group with the id of the render element', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel render={<div id="custom" />}>Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      expect(screen.getByText('Label')).toHaveAttribute('id', 'custom');
      expect(screen.getByRole('group')).toHaveAttribute('aria-labelledby', 'custom');
    });

    it('does not reference a missing id when the render element removes it', async () => {
      await render(
        <Combobox.Root open>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Group>
                  <Combobox.GroupLabel render={<div id={undefined} />}>Label</Combobox.GroupLabel>
                </Combobox.Group>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      expect(screen.getByText('Label')).not.toHaveAttribute('id');
      expect(screen.getByRole('group')).not.toHaveAttribute('aria-labelledby');
    });
  });
});
