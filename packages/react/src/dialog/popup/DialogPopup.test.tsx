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
  describeConformance,
  createRenderer,
  isJSDOM,
  popupFocusConformanceTests,
} from '#test-utils';
import { dialogPopupKeyTests } from '../../../test/dialogPopupKeyTests';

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

  describe('modal="trap-focus"', () => {
    popupFocusConformanceTests({
      render,
      focusTrap: true,
      restoreFocus: 'popup',
      // The current trigger defers screen reader focus by one frame.
      immediateScreenReaderFocus: false,
      createComponent: ({ children, open, onOpenChange, keepMounted, ...focusProps }) => (
        <Dialog.Root open={open} onOpenChange={onOpenChange} modal="trap-focus">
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
    function renderInDialog(
      content: (host: React.RefObject<HTMLDivElement | null>) => React.ReactNode,
      disablePointerDismissal = false,
    ) {
      const host = React.createRef<HTMLDivElement>();
      return render(
        <Dialog.Root defaultOpen disablePointerDismissal={disablePointerDismissal}>
          <Dialog.Portal>
            <Dialog.Popup data-testid="popup">
              <div ref={host} />
              {content(host)}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );
    }

    function RemovableButton({ autoFocus = false }: { autoFocus?: boolean }) {
      const [shown, setShown] = React.useState(true);
      return shown ? (
        <button autoFocus={autoFocus} onClick={() => setShown(false)}>
          Remove
        </button>
      ) : null;
    }

    it.each([
      { name: 'by default', disablePointerDismissal: false },
      { name: 'when pointer dismissal is disabled', disablePointerDismissal: true },
    ])(
      'recovers focus when an autoFocus input is removed $name',
      async ({ disablePointerDismissal }) => {
        function Field() {
          const [shown, setShown] = React.useState(true);
          return shown ? <input autoFocus onKeyDown={() => setShown(false)} /> : null;
        }
        const { user } = await renderInDialog(() => <Field />, disablePointerDismissal);
        const input = screen.getByRole('textbox');
        await waitFor(() => expect(input).toHaveFocus());

        await user.keyboard('{Enter}');

        expect(input).not.toBeInTheDocument();
        await waitFor(() => expect(screen.getByTestId('popup')).toHaveFocus());
      },
    );

    it.skipIf(isJSDOM)('recovers focus from a nested portal without its own recovery', async () => {
      const { user } = await renderInDialog((host) => (
        <Combobox.Root defaultOpen>
          <Combobox.Trigger>Find</Combobox.Trigger>
          <Combobox.Portal container={host}>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Input data-testid="input" />
                <RemovableButton />
                <Combobox.List>
                  <Combobox.Item value="A">A</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      ));
      const remove = await screen.findByText('Remove');
      const dialog = screen.getByTestId('popup');
      expect(dialog).toContainElement(remove);
      await waitFor(() => expect(screen.getByTestId('input')).toHaveFocus());
      await user.tab();
      expect(remove).toHaveFocus();

      await user.keyboard('{Enter}');

      expect(remove).not.toBeInTheDocument();
      await waitFor(() => expect(dialog).toHaveFocus());
    });

    const focusModes = [
      { name: 'default focus', autoFocus: false },
      { name: 'React autoFocus', autoFocus: true },
    ];

    it.each(focusModes)(
      'lets a nested dialog recover its own focus with $name',
      async ({ autoFocus }) => {
        const { user } = await renderInDialog((host) => (
          <Dialog.Root>
            <Dialog.Trigger>Open nested</Dialog.Trigger>
            <Dialog.Portal container={host}>
              <Dialog.Popup data-testid="nested-popup">
                <RemovableButton autoFocus={autoFocus} />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        ));
        await user.click(screen.getByText('Open nested'));
        const remove = await screen.findByText('Remove');
        expect(screen.getByTestId('popup')).toContainElement(remove);
        await waitFor(() => expect(remove).toHaveFocus());

        await user.keyboard('{Enter}');

        expect(remove).not.toBeInTheDocument();
        await waitFor(() => expect(screen.getByTestId('nested-popup')).toHaveFocus());
      },
    );

    it('recovers focus when a focused toast rendered inside it is closed', async () => {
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

      const { user } = await renderInDialog((host) => (
        <Toast.Provider>
          <Toast.Portal container={host}>
            <Toast.Viewport>
              <ToastList />
            </Toast.Viewport>
          </Toast.Portal>
        </Toast.Provider>
      ));
      await user.click(await screen.findByText('Save'));
      const dismiss = await screen.findByText('Dismiss');
      expect(screen.getByTestId('popup')).toContainElement(dismiss);
      await act(async () => dismiss.focus());
      expect(dismiss).toHaveFocus();

      await user.click(dismiss);

      await waitFor(() => expect(screen.queryByTestId('toast')).toBe(null));
      await waitFor(() => expect(screen.getByTestId('popup')).toHaveFocus());
    });

    it.skipIf(isJSDOM).each(focusModes)(
      'returns focus to the nested dialog trigger when closing removes the button with $name',
      async ({ autoFocus }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        function NestedDialog({ host }: { host: React.RefObject<HTMLDivElement | null> }) {
          const [open, setOpen] = React.useState(false);
          return (
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Trigger>Open nested</Dialog.Trigger>
              <Dialog.Portal container={host}>
                <Dialog.Popup
                  data-testid="nested-popup"
                  style={{ transition: 'opacity 100ms', opacity: open ? 1 : 0 }}
                >
                  {open && (
                    <button autoFocus={autoFocus} onClick={() => setOpen(false)}>
                      Finish
                    </button>
                  )}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          );
        }

        const { user } = await renderInDialog((host) => <NestedDialog host={host} />);
        const trigger = screen.getByText('Open nested');
        await user.click(trigger);
        const finish = await screen.findByText('Finish');
        expect(screen.getByTestId('popup')).toContainElement(finish);
        await waitFor(() => expect(finish).toHaveFocus());

        await user.keyboard('{Enter}');

        await waitFor(() => expect(screen.queryByTestId('nested-popup')).toBe(null));
        await waitFor(() => expect(trigger).toHaveFocus());
      },
    );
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

    it('keeps counting an open nested dialog when a sibling nested dialog closes', async () => {
      function App() {
        const [firstOpen, setFirstOpen] = React.useState(true);
        const [secondOpen, setSecondOpen] = React.useState(true);
        return (
          <Dialog.Root open>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent" />
            </Dialog.Portal>
            <Dialog.Root open={firstOpen} onOpenChange={setFirstOpen}>
              <Dialog.Portal>
                <Dialog.Popup data-testid="first">
                  <Dialog.Close>Close first</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Dialog.Root open={secondOpen} onOpenChange={setSecondOpen}>
              <Dialog.Portal>
                <Dialog.Popup data-testid="second">
                  <Dialog.Close>Close second</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);

      const parent = screen.getByTestId('parent');
      // Open siblings share one layer of the nested stack.
      expect(parent).toHaveAttribute('data-nested-dialog-open');
      expect(parent.style.getPropertyValue('--nested-dialogs')).toBe('1');

      await user.click(screen.getByRole('button', { name: 'Close second', hidden: true }));

      await waitFor(() => {
        expect(screen.queryByTestId('second')).toBe(null);
      });
      expect(screen.getByTestId('first')).not.toBe(null);
      expect(parent).toHaveAttribute('data-nested-dialog-open');
      expect(parent.style.getPropertyValue('--nested-dialogs')).toBe('1');

      await user.click(screen.getByRole('button', { name: 'Close first', hidden: true }));

      await waitFor(() => {
        expect(screen.queryByTestId('first')).toBe(null);
      });
      expect(parent).not.toHaveAttribute('data-nested-dialog-open');
      expect(parent.style.getPropertyValue('--nested-dialogs')).toBe('0');
    });

    it('counts the deepest open branch when nested siblings have different depths', async () => {
      function App() {
        const [deepOpen, setDeepOpen] = React.useState(true);
        return (
          <Dialog.Root open>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent" />
            </Dialog.Portal>
            <Dialog.Root open>
              <Dialog.Portal>
                <Dialog.Popup data-testid="shallow" />
              </Dialog.Portal>
            </Dialog.Root>
            <Dialog.Root open={deepOpen} onOpenChange={setDeepOpen}>
              <Dialog.Portal>
                <Dialog.Popup data-testid="deep" />
              </Dialog.Portal>
              <Dialog.Root open>
                <Dialog.Portal>
                  <Dialog.Popup data-testid="deep-child">
                    <button onClick={() => setDeepOpen(false)}>Close deep branch</button>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Dialog.Root>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);

      const parent = screen.getByTestId('parent');
      expect(parent.style.getPropertyValue('--nested-dialogs')).toBe('2');

      await user.click(screen.getByRole('button', { name: 'Close deep branch', hidden: true }));

      await waitFor(() => {
        expect(screen.queryByTestId('deep')).toBe(null);
      });
      expect(screen.getByTestId('shallow')).not.toBe(null);
      expect(parent.style.getPropertyValue('--nested-dialogs')).toBe('1');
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
