import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { createRenderer } from '#test-utils';

const POPUPS = [
  { name: 'Dialog', Popup: Dialog, Positioner: Dialog.Viewport },
  { name: 'Popover', Popup: Popover, Positioner: Popover.Positioner },
];

describe('FloatingFocusManager', () => {
  const { render } = createRenderer();

  describe.each(POPUPS)('in a $name', ({ Popup, Positioner }) => {
    function Test(props: {
      open: boolean;
      modal?: boolean | 'trap-focus';
      keepMounted?: boolean;
      beside?: React.ReactNode;
    }) {
      return (
        <React.Fragment>
          <button type="button" data-testid="outside" />
          <Popup.Root open={props.open} modal={props.modal}>
            <Popup.Portal keepMounted={props.keepMounted}>
              {props.beside}
              <Positioner>
                <Popup.Popup>
                  <button type="button" data-testid="inside" />
                  <Popup.Close />
                </Popup.Popup>
              </Positioner>
            </Popup.Portal>
          </Popup.Root>
        </React.Fragment>
      );
    }

    it.each([{ modal: true as const }, { modal: 'trap-focus' as const }])(
      'restores the Tab order of content kept mounted when it reopens with modal=$modal',
      async ({ modal }) => {
        const { rerender } = await render(<Test open modal={false} keepMounted />);
        const inside = screen.getByTestId('inside');
        await waitFor(() => {
          expect(inside).toHaveFocus();
        });
        expect(inside.tabIndex).toBe(0);

        await act(async () => screen.getByTestId('outside').focus());
        expect(inside.tabIndex).toBe(-1);
        await rerender(<Test open={false} modal={false} keepMounted />);
        await rerender(<Test open={false} modal={modal} keepMounted />);
        await rerender(<Test open modal={modal} keepMounted />);

        await waitFor(() => {
          expect(inside.tabIndex).toBe(0);
        });
      },
    );

    it('hides content beside it in the portal from assistive technology when modal', async () => {
      const beside = <div data-testid="beside">Beside</div>;
      const { rerender } = await render(<Test open modal={false} beside={beside} />);
      expect(screen.getByTestId('beside')).not.toBeInaccessible();

      await rerender(<Test open modal beside={beside} />);

      await waitFor(() => {
        expect(screen.getByTestId('beside')).toBeInaccessible();
      });
      expect(screen.getByTestId('inside')).not.toBeInaccessible();
    });
  });
});
