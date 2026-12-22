import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Combobox } from '@base-ui/react/combobox';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { Toast } from '@base-ui/react/toast';
import { act, fireEvent, flushMicrotasks, waitFor, screen } from '@mui/internal-test-utils';
import {
  dialogPopupKeyTests,
  describeConformance,
  createRenderer,
  isJSDOM,
  popupFocusConformanceTests,
  waitSingleFrame,
} from '#test-utils';

describe('<Dialog.Popup />', () => {
  const { render } = createRenderer();

  dialogPopupKeyTests(Dialog, render);

  describeConformance(<Dialog.Popup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render: (node) => {
      return render(
        <Dialog.Root open modal={false}>
          <Dialog.Portal>{node}</Dialog.Portal>
        </Dialog.Root>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <Dialog.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Dialog.Popup />)).rejects.toThrow(
        'DialogRootContext is missing. Dialog parts must be placed within <Dialog.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describe('prop: keepMounted', () => {
    it('should keep the dialog mounted when keepMounted=true', async () => {
      await render(
        <Dialog.Root open={false} modal={false}>
          <Dialog.Portal keepMounted>
            <Dialog.Popup />
          </Dialog.Portal>
        </Dialog.Root>,
      );

      expect(screen.getByRole('dialog', { hidden: true })).toBeInaccessible();
    });

    it.each([
      { name: 'false', keepMounted: false },
      { name: 'undefined', keepMounted: undefined },
    ])('should not keep the dialog mounted when keepMounted=$name', async ({ keepMounted }) => {
      await render(
        <Dialog.Root open={false} modal={false}>
          <Dialog.Portal keepMounted={keepMounted}>
            <Dialog.Popup />
          </Dialog.Portal>
        </Dialog.Root>,
      );

      expect(screen.queryByRole('dialog', { hidden: true })).toBe(null);
    });
  });

  describe('prop: id', () => {
    it.each([
      {
        name: 'Dialog',
        role: 'dialog',
        element: (
          <Dialog.Root>
            <Dialog.Trigger>Open</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup id={undefined} />
            </Dialog.Portal>
          </Dialog.Root>
        ),
      },
      {
        name: 'AlertDialog',
        role: 'alertdialog',
        element: (
          <AlertDialog.Root>
            <AlertDialog.Trigger>Open</AlertDialog.Trigger>
            <AlertDialog.Portal>
              <AlertDialog.Popup id={undefined} />
            </AlertDialog.Portal>
          </AlertDialog.Root>
        ),
      },
    ])('keeps the generated id when undefined ($name)', async ({ role, element }) => {
      const { user } = await render(element);

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      const popup = await screen.findByRole(role);
      expect(popup.id).not.toBe('');
      expect(trigger).toHaveAttribute('aria-controls', popup.id);
    });
  });

  // A modal dialog traps focus and marks the rest of the page inert, so it resolves the focus props
  // through a different path than a non-modal one.
  describe('modal', () => {
    popupFocusConformanceTests({
      render,
      focusTrap: true,
      restoreFocus: 'popup',
      // The current trigger defers screen reader focus by one frame.
      immediateScreenReaderFocus: false,
      createComponent: ({ children, open, onOpenChange, keepMounted, ...focusProps }) => (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Portal keepMounted={keepMounted}>
            <Dialog.Backdrop />
            <Dialog.Popup {...focusProps}>
              {children}
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ),
    });
  });

  describe('non-modal', () => {
    popupFocusConformanceTests({
      render,
      focusTrap: false,
      restoreFocus: 'popup',
      // The current trigger defers screen reader focus by one frame.
      immediateScreenReaderFocus: false,
      createComponent: ({ children, open, onOpenChange, keepMounted, ...focusProps }) => (
        <Dialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Portal keepMounted={keepMounted}>
            <Dialog.Popup {...focusProps}>
              {children}
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ),
    });

    describe('Tab order of the popup content after focus leaves it', () => {
      async function openWithInsideButton() {
        await render(
          <div>
            <button data-testid="outside" />
            <Dialog.Root modal={false} defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup>
                  <button data-testid="inside" />
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>,
        );
        return screen.getByTestId('inside');
      }

      it('restores it when focus returns without a related target', async () => {
        const inside = await openWithInsideButton();
        fireEvent.focusOut(inside, { relatedTarget: screen.getByTestId('outside') });
        expect(inside).toHaveAttribute('tabindex', '-1');

        // As when a popup in a sibling portal returns focus after its focused element was removed.
        fireEvent.focusIn(inside, { relatedTarget: null });

        expect(inside).not.toHaveAttribute('tabindex');
      });

      it('keeps it when focus leaves without a related target', async () => {
        const inside = await openWithInsideButton();

        fireEvent.focusOut(inside, { relatedTarget: null });

        expect(inside).not.toHaveAttribute('tabindex');
      });
    });
  });

  describe('removal of the focused element', () => {
    it.each([
      { name: 'by default', disablePointerDismissal: false },
      { name: 'when pointer dismissal is disabled', disablePointerDismissal: true },
    ])(
      'moves focus to the popup when an element focused with `autoFocus` is removed $name',
      async ({ disablePointerDismissal }) => {
        function App() {
          const [showInput, setShowInput] = React.useState(true);
          return (
            <Dialog.Root defaultOpen disablePointerDismissal={disablePointerDismissal}>
              <Dialog.Portal>
                <Dialog.Popup data-testid="popup">
                  {showInput && <input autoFocus onKeyDown={() => setShowInput(false)} />}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          );
        }

        const { user } = await render(<App />);
        const input = screen.getByRole('textbox');
        await waitFor(() => {
          expect(input).toHaveFocus();
        });

        await user.keyboard('{Enter}');

        expect(input).not.toBeInTheDocument();
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveFocus();
        });
      },
    );

    it('moves focus to the popup when `disablePointerDismissal` changes in the same update', async () => {
      function App() {
        const [saving, setSaving] = React.useState(false);
        return (
          <Dialog.Root defaultOpen disablePointerDismissal={saving}>
            <Dialog.Portal>
              <Dialog.Popup data-testid="popup">
                {!saving && <button onClick={() => setSaving(true)}>Save</button>}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      const save = screen.getByText('Save');
      await waitFor(() => {
        expect(save).toHaveFocus();
      });

      await user.keyboard('{Enter}');

      expect(save).not.toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM)('recovers focus from a nested portal without its own recovery', async () => {
      function App() {
        const host = React.useRef<HTMLDivElement>(null);
        const [show, setShow] = React.useState(true);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup data-testid="dialog">
                <div ref={host} />
                <Combobox.Root defaultOpen>
                  <Combobox.Trigger>Find</Combobox.Trigger>
                  <Combobox.Portal container={host}>
                    <Combobox.Positioner>
                      <Combobox.Popup>
                        <Combobox.Input data-testid="input" />
                        {show && (
                          <button onClick={() => setShow(false)}>Clear recent searches</button>
                        )}
                        <Combobox.List>
                          <Combobox.Item value="A">A</Combobox.Item>
                        </Combobox.List>
                      </Combobox.Popup>
                    </Combobox.Positioner>
                  </Combobox.Portal>
                </Combobox.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      const clear = await screen.findByText('Clear recent searches');
      const dialog = screen.getByTestId('dialog');
      expect(dialog).toContainElement(clear);
      await waitFor(() => expect(screen.getByTestId('input')).toHaveFocus());
      await user.tab();
      expect(clear).toHaveFocus();
      await user.keyboard('{Enter}');

      expect(clear).not.toBeInTheDocument();
      await waitFor(() => expect(dialog).toHaveFocus());
    });

    it.skipIf(isJSDOM)('recovers focus when a shadow root removes its focused button', async () => {
      await render(
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup>
              <div data-testid="host" />
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );
      const shadow = screen.getByTestId('host').attachShadow({ mode: 'open' });
      const first = document.createElement('button');
      const second = document.createElement('button');
      shadow.append(first, second);
      await act(async () => first.focus());
      expect(shadow.activeElement).toBe(first);
      await act(async () => second.focus());
      expect(shadow.activeElement).toBe(second);
      await act(async () => second.remove());

      await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    });

    it('moves focus to a nested popup rendered inside the parent popup, not to the parent', async () => {
      function App() {
        const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
        const [showButton, setShowButton] = React.useState(true);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent-popup">
                <div ref={setContainer} />
                <Dialog.Root defaultOpen>
                  <Dialog.Portal container={container}>
                    <Dialog.Popup data-testid="nested-popup">
                      {showButton && <button onClick={() => setShowButton(false)}>Remove</button>}
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      const remove = await screen.findByText('Remove');
      await waitFor(() => {
        expect(remove).toHaveFocus();
      });

      await user.click(remove);

      expect(remove).not.toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByTestId('nested-popup')).toHaveFocus();
      });
    });

    it('moves focus to the popup when a focused toast rendered inside it is closed', async () => {
      function ToastList() {
        const { toasts, add } = Toast.useToastManager();
        return (
          <React.Fragment>
            <button onClick={() => add({ title: 'Saved', timeout: 0 })}>Save</button>
            {toasts.map((toast) => (
              <Toast.Root key={toast.id} toast={toast} data-testid="toast">
                <Toast.Close>Dismiss</Toast.Close>
              </Toast.Root>
            ))}
          </React.Fragment>
        );
      }

      function App() {
        const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup data-testid="popup">
                <div ref={setContainer} />
                <Toast.Provider>
                  <Toast.Portal container={container}>
                    <Toast.Viewport>
                      <ToastList />
                    </Toast.Viewport>
                  </Toast.Portal>
                </Toast.Provider>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(await screen.findByText('Save'));
      const dismiss = await screen.findByText('Dismiss');
      await act(async () => dismiss.focus());
      expect(dismiss).toHaveFocus();

      await user.click(dismiss);

      await waitFor(() => {
        expect(screen.queryByTestId('toast')).toBe(null);
      });
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM)(
      'returns focus to the trigger of a nested popup that closes as its focused element is removed',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        function App() {
          const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
          const [open, setOpen] = React.useState(false);
          return (
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup>
                  <div ref={setContainer} />
                  <Dialog.Root open={open} onOpenChange={setOpen}>
                    <Dialog.Trigger>Open nested</Dialog.Trigger>
                    <Dialog.Portal container={container}>
                      <Dialog.Popup
                        data-testid="nested-popup"
                        style={{ transition: 'opacity 100ms', opacity: open ? 1 : 0 }}
                      >
                        {open && <button onClick={() => setOpen(false)}>Finish</button>}
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          );
        }

        const { user } = await render(<App />);
        const trigger = screen.getByText('Open nested');
        await user.click(trigger);
        const finish = await screen.findByText('Finish');
        await waitFor(() => {
          expect(finish).toHaveFocus();
        });

        await user.click(finish);

        await waitFor(() => {
          expect(screen.queryByTestId('nested-popup')).toBe(null);
        });
        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
      },
    );

    it.skipIf(isJSDOM)('does not move focus to a popup that is closing', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      function App() {
        const [open, setOpen] = React.useState(true);
        return (
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Portal>
              <Dialog.Popup
                data-testid="popup"
                finalFocus={false}
                style={{ transition: 'opacity 300ms', opacity: open ? 1 : 0 }}
              >
                {open && <button onClick={() => setOpen(false)}>Finish</button>}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      const finish = screen.getByText('Finish');
      await waitFor(() => {
        expect(finish).toHaveFocus();
      });

      await user.click(finish);
      await act(() => waitSingleFrame());

      const popup = screen.getByTestId('popup');
      expect(popup).toHaveAttribute('data-closed');
      expect(popup).not.toHaveFocus();
    });
  });

  describe('initial focus', () => {
    it('focuses the popup and keeps focus on it on Tab when it has nothing tabbable', async () => {
      const { user } = await render(
        <Dialog.Root>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup data-testid="dialog">Content</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      await user.click(screen.getByText('Open'));
      const dialog = screen.getByTestId('dialog');
      await waitFor(() => {
        expect(dialog).toHaveFocus();
      });

      await user.tab();
      expect(dialog).toHaveFocus();
      await user.tab({ shift: true });
      expect(dialog).toHaveFocus();
    });
  });

  describe.skipIf(isJSDOM)('display: contents ancestors', () => {
    it('keeps initial focus working when the popup is wrapped by a display: contents ancestor', async () => {
      const { user } = await render(
        <div>
          <button data-testid="outside-before">Outside before</button>
          <Dialog.Root modal={false}>
            <Dialog.Trigger>Open</Dialog.Trigger>
            <Dialog.Portal>
              <form style={{ display: 'contents' }}>
                <Dialog.Popup data-testid="dialog-popup">
                  <input data-testid="dialog-input" />
                  <button type="button">Close</button>
                </Dialog.Popup>
              </form>
            </Dialog.Portal>
          </Dialog.Root>
          <button data-testid="outside-after">Outside after</button>
        </div>,
      );

      await user.click(screen.getByText('Open'));

      await waitFor(() => {
        expect(screen.getByTestId('dialog-input')).toHaveFocus();
      });
    });

    it('keeps trap-focus tab cycling inside the popup when wrapped by a display: contents ancestor', async () => {
      const { user } = await render(
        <div>
          <button data-testid="outside-before">Outside before</button>
          <Dialog.Root defaultOpen modal="trap-focus">
            <Dialog.Portal>
              <form style={{ display: 'contents' }}>
                <Dialog.Popup data-testid="dialog-popup">
                  <input data-testid="first-input" />
                  <button type="button" data-testid="second-button">
                    Second
                  </button>
                </Dialog.Popup>
              </form>
            </Dialog.Portal>
          </Dialog.Root>
          <button data-testid="outside-after">Outside after</button>
        </div>,
      );

      const popup = screen.getByTestId('dialog-popup');

      await waitFor(() => {
        expect(screen.getByTestId('first-input')).toHaveFocus();
      });

      await user.keyboard('[Tab]');
      expect(screen.getByTestId('second-button')).toHaveFocus();

      await user.keyboard('[Tab]');
      await waitFor(() => {
        expect(screen.getByTestId('first-input')).toHaveFocus();
      });
      expect(screen.getByTestId('outside-before')).not.toHaveFocus();
      expect(screen.getByTestId('outside-after')).not.toHaveFocus();

      await user.keyboard('[ShiftLeft>][Tab][/ShiftLeft]');
      await waitFor(() => {
        expect(screen.getByTestId('second-button')).toHaveFocus();
      });
      expect(popup.contains(document.activeElement)).toBe(true);
    });
  });

  describe('prop: finalFocus', () => {
    it('respects finalFocus when initialFocus points outside the popup', async () => {
      function TestComponent() {
        const initialRef = React.useRef<HTMLInputElement>(null);
        const finalRef = React.useRef<HTMLInputElement>(null);
        return (
          <div>
            <input data-testid="initial-outside" ref={initialRef} />
            <Dialog.Root>
              <Dialog.Backdrop />
              <Dialog.Trigger>Open</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup initialFocus={initialRef} finalFocus={finalRef}>
                  <Dialog.Close>Close</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <input data-testid="final-outside" ref={finalRef} />
          </div>
        );
      }

      const { user } = await render(<TestComponent />);

      await user.click(screen.getByText('Open'));

      await waitFor(() => {
        expect(screen.getByTestId('initial-outside')).toHaveFocus();
      });

      await user.click(screen.getByText('Close'));

      await waitFor(() => {
        expect(screen.getByTestId('final-outside')).toHaveFocus();
      });
    });

    it('moves final focus to trigger if initialFocus points outside the popup and finalFocus is not specified', async () => {
      function TestComponent() {
        const initialRef = React.useRef<HTMLInputElement>(null);
        const finalRef = React.useRef<HTMLInputElement>(null);
        return (
          <div>
            <input data-testid="initial-outside" ref={initialRef} />
            <Dialog.Root>
              <Dialog.Backdrop />
              <Dialog.Trigger>Open</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup initialFocus={initialRef}>
                  <Dialog.Close>Close</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <input data-testid="final-outside" ref={finalRef} />
          </div>
        );
      }

      const { user } = await render(<TestComponent />);

      await user.click(screen.getByText('Open'));

      await waitFor(() => {
        expect(screen.getByTestId('initial-outside')).toHaveFocus();
      });

      await user.click(screen.getByText('Close'));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
      });
    });
  });

  describe('return focus when opened from a popup item', () => {
    type Source = 'select' | 'keepMounted menu';

    function DialogFromItem({
      source,
      preventTriggerFocus,
      keepMountedDialog,
    }: {
      source: Source;
      preventTriggerFocus?: boolean;
      keepMountedDialog?: boolean;
    }) {
      const [open, setOpen] = React.useState(false);
      return (
        <React.Fragment>
          {source === 'select' ? (
            <Select.Root>
              <Select.Trigger data-testid="source-trigger">Select</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="custom" onClick={() => setOpen(true)}>
                      Custom
                    </Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          ) : (
            <Menu.Root>
              <Menu.Trigger
                data-testid="source-trigger"
                onMouseDown={preventTriggerFocus ? (event) => event.preventDefault() : undefined}
              >
                Menu
              </Menu.Trigger>
              <Menu.Portal keepMounted>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item onClick={() => setOpen(true)}>Custom</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          )}
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Portal keepMounted={keepMountedDialog}>
              <Dialog.Popup>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    it.each([
      { name: 'select', source: 'select' },
      { name: 'keepMounted menu', source: 'keepMounted menu' },
      { name: 'select (keepMounted dialog)', source: 'select', keepMountedDialog: true },
      // Safari and Firefox on macOS don't focus a pressed button.
      {
        name: 'keepMounted menu that pressing did not focus',
        source: 'keepMounted menu',
        preventTriggerFocus: true,
      },
    ] as const)('returns focus to the $name trigger', async ({ source, ...props }) => {
      const { user } = await render(<DialogFromItem source={source} {...props} />);
      const sourceTrigger = screen.getByTestId('source-trigger');

      await user.click(sourceTrigger);
      await user.click(
        await screen.findByRole(source === 'select' ? 'option' : 'menuitem', { name: 'Custom' }),
      );

      const close = await screen.findByRole('button', { name: 'Close' });
      await waitFor(() => {
        expect(close).toHaveFocus();
      });

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(sourceTrigger).toHaveFocus();
      });
    });
  });

  it('does not return focus to the trigger of a popover that opened by default', async () => {
    let openDialog = () => {};
    function App() {
      const [open, setOpen] = React.useState(false);
      openDialog = () => setOpen(true);
      return (
        <React.Fragment>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Tip</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>
                  <Popover.Close>Got it</Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Portal>
              <Dialog.Popup>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    const { user } = await render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Got it' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Got it' })).toBe(null);
    });
    await act(async () => (document.activeElement as HTMLElement).blur());

    await act(async () => openDialog());
    const close = await screen.findByRole('button', { name: 'Close' });
    await waitFor(() => {
      expect(close).toHaveFocus();
    });
    await user.keyboard('[Escape]');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBe(null);
    });
    await flushMicrotasks();
    expect(screen.getByRole('button', { name: 'Tip' })).not.toHaveFocus();
  });

  describe.skipIf(isJSDOM)('nested dialog count', () => {
    it('provides the number of open nested dialogs as a CSS variable', async () => {
      const { user } = await render(
        <Dialog.Root>
          <Dialog.Trigger>Trigger 0</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup data-testid="popup0">
              <Dialog.Root>
                <Dialog.Trigger>Trigger 1</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup data-testid="popup1">
                    <Dialog.Root>
                      <Dialog.Trigger>Trigger 2</Dialog.Trigger>
                      <Dialog.Portal>
                        <Dialog.Popup data-testid="popup2">
                          <Dialog.Close>Close 2</Dialog.Close>
                        </Dialog.Popup>
                      </Dialog.Portal>
                    </Dialog.Root>
                    <Dialog.Close>Close 1</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Trigger 0' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup0')).not.toBe(null);
      });

      const computedStyles = getComputedStyle(screen.getByTestId('popup0'));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');

      await user.click(screen.getByRole('button', { name: 'Trigger 1' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup1')).not.toBe(null);
      });

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('1');

      await user.click(screen.getByRole('button', { name: 'Trigger 2' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup2')).not.toBe(null);
      });

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('2');

      await user.click(screen.getByRole('button', { name: 'Close 2' }));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('1');

      await user.click(screen.getByRole('button', { name: 'Close 1' }));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');
    });

    it('decrements the count when an open nested dialog is unmounted', async () => {
      function App() {
        const [showNested, setShowNested] = React.useState(true);
        return (
          <React.Fragment>
            <button onClick={() => setShowNested(!showNested)}>toggle</button>
            <Dialog.Root>
              <Dialog.Trigger>Trigger 0</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup data-testid="popup0">
                  {showNested && (
                    <Dialog.Root>
                      <Dialog.Trigger>Trigger 1</Dialog.Trigger>
                      <Dialog.Portal>
                        <Dialog.Popup data-testid="popup1">
                          <Dialog.Close>Close 1</Dialog.Close>
                        </Dialog.Popup>
                      </Dialog.Portal>
                    </Dialog.Root>
                  )}
                  <Dialog.Close>Close 0</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByRole('button', { name: 'Trigger 0' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup0')).not.toBe(null);
      });

      const computedStyles = getComputedStyle(screen.getByTestId('popup0'));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');

      await user.click(screen.getByRole('button', { name: 'Trigger 1' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup1')).not.toBe(null);
      });

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('1');

      await user.click(screen.getByRole('button', { name: 'toggle', hidden: true }));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');
    });

    it('does not change the count when a closed nested dialog is unmounted', async () => {
      function App() {
        const [showNested, setShowNested] = React.useState(true);
        return (
          <Dialog.Root>
            <Dialog.Trigger>Trigger 0</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup data-testid="popup0">
                {showNested && (
                  <Dialog.Root>
                    <Dialog.Trigger />
                    <Dialog.Portal>
                      <Dialog.Popup />
                    </Dialog.Portal>
                  </Dialog.Root>
                )}
                <button onClick={() => setShowNested(!showNested)}>toggle</button>
                <Dialog.Close>Close 0</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByRole('button', { name: 'Trigger 0' }));

      await waitFor(() => {
        expect(screen.getByTestId('popup0')).not.toBe(null);
      });

      const computedStyles = getComputedStyle(screen.getByTestId('popup0'));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');

      await user.click(screen.getByRole('button', { name: 'toggle' }));

      expect(computedStyles.getPropertyValue('--nested-dialogs')).toBe('0');
    });

    it('increments for nested alert dialog and decrements on close (cross-type)', async () => {
      const { user } = await render(
        <Dialog.Root>
          <Dialog.Trigger>Open Dialog</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup data-testid="parent-dialog">
              <AlertDialog.Root>
                <AlertDialog.Trigger>Open Alert</AlertDialog.Trigger>
                <AlertDialog.Portal>
                  <AlertDialog.Popup data-testid="nested-alert">
                    <AlertDialog.Close>Close Alert</AlertDialog.Close>
                  </AlertDialog.Popup>
                </AlertDialog.Portal>
              </AlertDialog.Root>
              <Dialog.Close>Close Dialog</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Open Dialog' }));
      await waitFor(() => expect(screen.getByTestId('parent-dialog')).not.toBe(null));

      const parent = screen.getByTestId('parent-dialog');
      expect(getComputedStyle(parent).getPropertyValue('--nested-dialogs')).toBe('0');

      await user.click(screen.getByRole('button', { name: 'Open Alert' }));
      await waitFor(() => expect(screen.getByTestId('nested-alert')).not.toBe(null));
      await waitFor(() => {
        expect(getComputedStyle(parent).getPropertyValue('--nested-dialogs')).toBe('1');
      });

      await user.click(screen.getByRole('button', { name: 'Close Alert' }));
      await waitFor(() => {
        expect(getComputedStyle(parent).getPropertyValue('--nested-dialogs')).toBe('0');
      });
    });
  });

  describe('style hooks', () => {
    it('adds the `nested` and `nested-dialog-open` style hooks if a dialog has a parent dialog', async () => {
      await render(
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Popup data-testid="parent-dialog" />
            <Dialog.Root open>
              <Dialog.Portal>
                <Dialog.Popup data-testid="nested-dialog">
                  <Dialog.Root>
                    <Dialog.Portal>
                      <Dialog.Popup />
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      const parentDialog = screen.getByTestId('parent-dialog');
      const nestedDialog = screen.getByTestId('nested-dialog');

      expect(parentDialog).not.toHaveAttribute('data-nested');
      expect(nestedDialog).toHaveAttribute('data-nested');

      expect(parentDialog).toHaveAttribute('data-nested-dialog-open');
      expect(nestedDialog).not.toHaveAttribute('data-nested-dialog-open');
    });

    it('adds the `nested` and `nested-dialog-open` style hooks if a dialog has a parent alert dialog', async () => {
      await render(
        <AlertDialog.Root open>
          <AlertDialog.Portal>
            <AlertDialog.Popup data-testid="parent-dialog" />
            <Dialog.Root open>
              <Dialog.Portal>
                <Dialog.Popup data-testid="nested-dialog">
                  <Dialog.Root>
                    <Dialog.Portal>
                      <Dialog.Popup />
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </AlertDialog.Portal>
        </AlertDialog.Root>,
      );

      const parentDialog = screen.getByTestId('parent-dialog');
      const nestedDialog = screen.getByTestId('nested-dialog');

      expect(parentDialog).not.toHaveAttribute('data-nested');
      expect(nestedDialog).toHaveAttribute('data-nested');

      expect(parentDialog).toHaveAttribute('data-nested-dialog-open');
      expect(nestedDialog).not.toHaveAttribute('data-nested-dialog-open');
    });
  });
});
