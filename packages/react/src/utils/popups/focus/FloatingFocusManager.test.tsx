import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { act, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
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

  describe('finalFocus when focus moved out of the popup before it closed', () => {
    type FinalFocus = Dialog.Popup.Props['finalFocus'];

    const finalRef = React.createRef<HTMLButtonElement>();
    const emptyRef = React.createRef<HTMLButtonElement>();

    const DEFAULT_TARGETS = [
      { name: '() => true', finalFocus: () => true },
      { name: '() => null', finalFocus: () => null },
      { name: 'an empty ref', finalFocus: emptyRef },
    ];
    const EXPLICIT_TARGETS = [
      { name: 'a ref', finalFocus: finalRef },
      { name: 'a function that returns an element', finalFocus: () => finalRef.current },
    ];

    const PRESSED_POPUPS = [
      {
        component: 'Menu',
        renderPopup: (finalFocus: FinalFocus) => (
          <Menu.Root defaultOpen modal={false}>
            <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup data-testid="popup" finalFocus={finalFocus}>
                  <Menu.Item>One</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        ),
      },
      {
        component: 'Select',
        renderPopup: (finalFocus: FinalFocus) => (
          <Select.Root defaultOpen modal={false}>
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup data-testid="popup" finalFocus={finalFocus}>
                  <Select.Item value="one">One</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        ),
      },
      {
        component: 'Combobox',
        renderPopup: (finalFocus: FinalFocus) => (
          <Combobox.Root defaultOpen>
            <Combobox.Trigger data-testid="trigger">Open</Combobox.Trigger>
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup data-testid="popup" finalFocus={finalFocus}>
                  <Combobox.Input />
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        ),
      },
    ];

    async function pressOutside(element: React.ReactElement<{}>, testId: string) {
      // The popup unmounts after the press has moved focus, rather than during its `pointerdown`.
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const { user } = await render(element);

      await waitFor(() => {
        expect(screen.getByTestId('popup')).toContainElement(document.activeElement as HTMLElement);
      });

      await user.click(screen.getByTestId(testId));
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
      await flushMicrotasks();
    }

    const finalButton = <button type="button" ref={finalRef} data-testid="final" />;

    // jsdom has no animations to wait for, so the popup unmounts before the press moves focus.
    describe.skipIf(isJSDOM).each(PRESSED_POPUPS)('in a $component', ({ renderPopup }) => {
      it.each([...DEFAULT_TARGETS, ...EXPLICIT_TARGETS])(
        'leaves focus on a field pressed outside with $name',
        async ({ finalFocus }) => {
          await pressOutside(
            <React.Fragment>
              {renderPopup(finalFocus)}
              <input data-testid="field" />
              {finalButton}
            </React.Fragment>,
            'field',
          );

          expect(screen.getByTestId('field')).toHaveFocus();
        },
      );

      it.each(EXPLICIT_TARGETS)(
        'moves focus when the press landed on a container that is not a control with $name',
        async ({ finalFocus }) => {
          await pressOutside(
            <div tabIndex={-1} data-testid="container">
              {renderPopup(finalFocus)}
              {finalButton}
            </div>,
            'container',
          );

          expect(screen.getByTestId('final')).toHaveFocus();
        },
      );
    });

    describe.skipIf(isJSDOM)('when an outside press closes the popup', () => {
      const [{ renderPopup: renderMenu }] = PRESSED_POPUPS;

      const text = <p data-testid="text">Plain text</p>;

      const OTHER_POPUPS = [
        {
          component: 'Menu',
          other: (
            <Menu.Root modal={false}>
              <Menu.Trigger data-testid="other trigger">Other</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup data-testid="other popup">
                    <Menu.Item>One</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          ),
        },
        {
          component: 'Select without items',
          other: (
            <Select.Root modal={false}>
              <Select.Trigger data-testid="other trigger">Other</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup data-testid="other popup">No items</Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          ),
        },
      ];

      it.each(
        OTHER_POPUPS.flatMap((popup) =>
          EXPLICIT_TARGETS.map((target) => ({ ...popup, ...target })),
        ),
      )(
        'leaves focus in a $component that the press opened with $name',
        async ({ other, finalFocus }) => {
          await pressOutside(
            <React.Fragment>
              <style>
                {`[data-testid='popup'] { transition: opacity 150ms; }
                  [data-testid='popup'][data-ending-style] { opacity: 0; }`}
              </style>
              {renderMenu(finalFocus)}
              <div style={{ marginTop: 100 }}>{other}</div>
              {finalButton}
            </React.Fragment>,
            'other trigger',
          );

          expect(screen.getByTestId('other popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        },
      );

      it.each(EXPLICIT_TARGETS)(
        'moves focus when the press landed on the dialog around the popup with $name',
        async ({ finalFocus }) => {
          await pressOutside(
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup>
                  {renderMenu(finalFocus)}
                  {text}
                  {finalButton}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>,
            'text',
          );

          expect(screen.getByTestId('final')).toHaveFocus();
        },
      );
    });

    it.each([
      ...DEFAULT_TARGETS.map((target) => ({ ...target, expected: 'field' })),
      ...EXPLICIT_TARGETS.map((target) => ({ ...target, expected: 'final' })),
    ])(
      'ends on the $expected with $name when nothing was pressed',
      async ({ finalFocus, expected }) => {
        function App({ open }: { open: boolean }) {
          return (
            <React.Fragment>
              <Dialog.Root open={open} modal={false} disablePointerDismissal>
                <Dialog.Trigger>Open</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup finalFocus={finalFocus} />
                </Dialog.Portal>
              </Dialog.Root>
              <input data-testid="field" />
              <button type="button" ref={finalRef} data-testid="final" />
            </React.Fragment>
          );
        }

        const { rerender } = await render(<App open />);
        await waitFor(() => {
          expect(screen.getByRole('dialog')).toHaveFocus();
        });

        await act(async () => screen.getByTestId('field').focus());
        expect(screen.getByTestId('field')).toHaveFocus();

        await rerender(<App open={false} />);
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toBe(null);
        expect(screen.getByTestId(expected)).toHaveFocus();
      },
    );

    it.each([...DEFAULT_TARGETS, ...EXPLICIT_TARGETS])(
      'does not close another popover opened by keyboard with $name',
      async ({ finalFocus }) => {
        const { user } = await render(
          <React.Fragment>
            <Popover.Root defaultOpen>
              <Popover.Trigger>First</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="first" finalFocus={finalFocus} />
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <Popover.Root>
              <Popover.Trigger>Second</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="second" />
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <button type="button" ref={finalRef} />
          </React.Fragment>,
        );

        await waitFor(() => {
          expect(screen.getByTestId('first')).toHaveFocus();
        });

        await act(async () => screen.getByText('Second').focus());
        await user.keyboard('{Enter}');

        await waitFor(() => {
          expect(screen.queryByTestId('first')).toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByTestId('second')).toHaveFocus();
        });
      },
    );

    it.each(DEFAULT_TARGETS)(
      'moves to the next menu of a menubar with the arrow keys with $name',
      async ({ finalFocus }) => {
        const { user } = await render(
          <Menubar>
            {['File', 'Edit'].map((label) => (
              <Menu.Root key={label}>
                <Menu.Trigger>{label}</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid={`${label} popup`} finalFocus={finalFocus}>
                      <Menu.Item>{`${label} item`}</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            ))}
          </Menubar>,
        );

        await user.click(screen.getByText('File'));
        await waitFor(() => {
          expect(screen.getByTestId('File popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        });

        await user.keyboard('{ArrowRight}');
        await waitFor(() => {
          expect(screen.queryByTestId('File popup')).toBe(null);
        });

        await waitFor(() => {
          expect(screen.getByTestId('Edit popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        });
      },
    );
  });
});
