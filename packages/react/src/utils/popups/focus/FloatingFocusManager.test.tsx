import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { createRenderer, isJSDOM } from '#test-utils';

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

    // jsdom doesn't move focus between documents.
    it.skipIf(isJSDOM)(
      'leaves focus in a pressed iframe when an iframe in the popup had focus',
      async () => {
        await render(
          <React.Fragment>
            <iframe title="outside" srcDoc="<button>Outside</button>" />
            <Popup.Root modal={false}>
              <Popup.Trigger>Open</Popup.Trigger>
              <Popup.Portal>
                <Positioner>
                  <Popup.Popup data-testid="popup">
                    <iframe title="inside" srcDoc="<button>Inside</button>" />
                  </Popup.Popup>
                </Positioner>
              </Popup.Portal>
            </Popup.Root>
          </React.Fragment>,
        );

        async function getFrameButton(title: string) {
          const frame = screen.getByTitle<HTMLIFrameElement>(title);
          return waitFor(() => {
            const button = frame.contentDocument!.querySelector('button');
            expect(button).not.toBe(null);
            return button!;
          });
        }

        fireEvent.click(screen.getByText('Open'));
        const insideButton = await getFrameButton('inside');
        await waitFor(() => {
          expect(screen.getByTitle('inside')).toHaveFocus();
        });
        await act(async () => insideButton.focus());

        const outsideButton = await getFrameButton('outside');
        await act(async () => outsideButton.focus());
        fireEvent.pointerDown(outsideButton, { pointerType: 'mouse' });
        fireEvent.mouseDown(outsideButton);
        fireEvent.click(outsideButton, { detail: 1 });

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });
        expect(screen.getByTitle('outside')).toHaveFocus();
        expect(outsideButton.ownerDocument.hasFocus()).toBe(true);
      },
    );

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
