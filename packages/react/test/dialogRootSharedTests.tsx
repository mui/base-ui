import * as React from 'react';
import { expect, vi, describe, it, onTestFinished } from 'vitest';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import type { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import type { createRenderer } from '#test-utils';
import { REASONS } from '../src/internals/reasons';

/**
 * Root behavior that Dialog and AlertDialog share. The alert mode only changes modality,
 * pointer dismissal and the popup role, so these cases run for both namespaces.
 */
export function dialogRootSharedTests(config: DialogRootSharedTestsConfig) {
  const { parts, popupRole, render } = config;
  // With a union of the two namespaces, a handle from `createHandle()` can't be typed as fitting
  // its own Root and Triggers. The suite only passes props that both namespaces accept.
  const { Root, Trigger, Portal, Popup, Close, createHandle } = parts as typeof Dialog;

  type NumberPayload = { payload: number | undefined };

  const queryPopup = () => screen.queryByRole(popupRole);

  describe('Dialog root shared behavior', () => {
    it.each([
      { name: 'returns focus inside the parent when the trigger is removed', removeTrigger: true },
      { name: 'returns focus to the mounted nested trigger', removeTrigger: false },
    ])('$name', async ({ removeTrigger }) => {
      function Test() {
        const [showTrigger, setShowTrigger] = React.useState(true);
        return (
          <Dialog.Root>
            <Dialog.Trigger>Open settings</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent-popup">
                <Root>
                  {showTrigger && <Trigger>Discard draft</Trigger>}
                  <Portal>
                    <Popup data-testid="child-popup">
                      <Close onClick={() => setShowTrigger(!removeTrigger)}>Discard</Close>
                    </Popup>
                  </Portal>
                </Root>
                <button>Save</button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      const parentTrigger = screen.getByRole('button', { name: 'Open settings' });
      await user.click(parentTrigger);
      const parentPopup = screen.getByTestId('parent-popup');
      const childTrigger = screen.getByRole('button', { name: 'Discard draft' });
      await waitFor(() => {
        expect(childTrigger).toHaveFocus();
      });
      await user.click(childTrigger);
      const close = screen.getByRole('button', { name: 'Discard' });
      expect(screen.getByTestId('child-popup')).toContainElement(close);
      await waitFor(() => {
        expect(close).toHaveFocus();
      });

      await user.click(close);

      await waitFor(() => {
        expect(removeTrigger ? parentPopup : childTrigger).toHaveFocus();
      });
      expect(screen.queryByTestId('child-popup')).toBe(null);
      expect(childTrigger.isConnected).toBe(!removeTrigger);
      expect(parentPopup).toBeVisible();
      expect(parentTrigger).not.toHaveFocus();
    });

    it('returns focus to an earlier trigger inside the parent when the nested dialog unmounts', async () => {
      function Test() {
        const [showDelete, setShowDelete] = React.useState(true);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup>
                <button>First</button>
                <Root>
                  <Trigger>Rename</Trigger>
                  <Portal>
                    <Popup>
                      <Close>Done</Close>
                    </Popup>
                  </Portal>
                </Root>
                {showDelete && (
                  <Root>
                    <Trigger>Delete</Trigger>
                    <Portal>
                      <Popup>
                        <Close onClick={() => setShowDelete(false)}>Confirm</Close>
                      </Popup>
                    </Portal>
                  </Root>
                )}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      const renameTrigger = screen.getByRole('button', { name: 'Rename' });
      await user.click(renameTrigger);
      await user.click(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => {
        expect(renameTrigger).toHaveFocus();
      });

      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const confirm = screen.getByRole('button', { name: 'Confirm' });
      await waitFor(() => {
        expect(confirm).toHaveFocus();
      });
      await user.click(confirm);

      await waitFor(() => {
        expect(renameTrigger).toHaveFocus();
      });
      expect(screen.queryByRole('button', { name: 'Delete' })).toBe(null);
    });

    it.each([
      {
        name: 'the element around the nested dialog is removed',
        removeRow: true,
        target: 'rename',
      },
      { name: 'the nested trigger is disabled', disableTrigger: true, target: 'rename' },
      { name: 'the nested trigger is hidden', hideTrigger: true, target: 'rename' },
      {
        name: 'the earlier trigger is disabled too',
        removeRow: true,
        disableRename: true,
        target: 'parent-popup',
      },
      {
        name: 'the earlier trigger is hidden too',
        removeRow: true,
        hideRename: true,
        target: 'parent-popup',
      },
    ])(
      'returns focus to an available element inside the parent when $name',
      async ({ removeRow, disableTrigger, hideTrigger, disableRename, hideRename, target }) => {
        function Test() {
          const [confirmed, setConfirmed] = React.useState(false);
          return (
            <Dialog.Root>
              <Dialog.Trigger>Open settings</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup data-testid="parent-popup">
                  <Root>
                    <Trigger
                      data-testid="rename"
                      disabled={confirmed && disableRename}
                      style={{ display: confirmed && hideRename ? 'none' : undefined }}
                    >
                      Rename
                    </Trigger>
                    <Portal>
                      <Popup>
                        <Close>Done</Close>
                      </Popup>
                    </Portal>
                  </Root>
                  {!(confirmed && removeRow) && (
                    <div>
                      <Root>
                        <Trigger
                          disabled={confirmed && disableTrigger}
                          style={{ display: confirmed && hideTrigger ? 'none' : undefined }}
                        >
                          Delete
                        </Trigger>
                        <Portal>
                          <Popup data-testid="child-popup">
                            <Close onClick={() => setConfirmed(true)}>Confirm</Close>
                          </Popup>
                        </Portal>
                      </Root>
                    </div>
                  )}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          );
        }

        const { user } = await render(<Test />);
        await user.click(screen.getByRole('button', { name: 'Open settings' }));
        await user.click(screen.getByRole('button', { name: 'Rename' }));
        await user.click(screen.getByRole('button', { name: 'Done' }));
        await waitFor(() => {
          expect(screen.getByTestId('rename')).toHaveFocus();
        });
        await user.click(screen.getByRole('button', { name: 'Delete' }));
        const confirm = screen.getByRole('button', { name: 'Confirm' });
        await waitFor(() => {
          expect(confirm).toHaveFocus();
        });

        await user.click(confirm);

        await waitFor(() => {
          expect(screen.getByTestId(target)).toHaveFocus();
        });
        expect(screen.queryByTestId('child-popup')).toBe(null);
      },
    );

    it.each([
      { name: 'a detached trigger', controlled: false },
      { name: 'a controlled open prop', controlled: true },
    ])(
      'returns focus inside the parent when a nested dialog beside its portal uses $name',
      async ({ controlled }) => {
        const handle = createHandle();

        function Test() {
          const [removed, setRemoved] = React.useState(false);
          const [open, setOpen] = React.useState(false);
          return (
            <Dialog.Root>
              <Dialog.Trigger>Open settings</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Popup data-testid="parent-popup">
                  {!removed && !controlled && <Trigger handle={handle}>Delete</Trigger>}
                  {!removed && controlled && <button onClick={() => setOpen(true)}>Delete</button>}
                </Dialog.Popup>
              </Dialog.Portal>
              <Root {...(controlled ? { open, onOpenChange: setOpen } : { handle })}>
                <Portal>
                  <Popup data-testid="child-popup">
                    <Close onClick={() => setRemoved(true)}>Confirm</Close>
                  </Popup>
                </Portal>
              </Root>
            </Dialog.Root>
          );
        }

        const { user } = await render(<Test />);
        await user.click(screen.getByRole('button', { name: 'Open settings' }));
        await user.click(screen.getByRole('button', { name: 'Delete' }));
        const confirm = screen.getByRole('button', { name: 'Confirm' });
        await waitFor(() => {
          expect(confirm).toHaveFocus();
        });

        await user.click(confirm);

        await waitFor(() => {
          expect(screen.getByTestId('parent-popup')).toHaveFocus();
        });
        expect(screen.queryByTestId('child-popup')).toBe(null);
      },
    );

    it('focuses the first tabbable element when the parent popup had focus before', async () => {
      function Test() {
        const [open, setOpen] = React.useState(false);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent-popup">
                <button>First</button>
                <button onClick={() => setOpen(true)}>Delete</button>
              </Dialog.Popup>
            </Dialog.Portal>
            <Root open={open} onOpenChange={setOpen}>
              <Portal>
                <Popup>
                  <Close>Confirm</Close>
                </Popup>
              </Portal>
            </Root>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      const parentPopup = screen.getByTestId('parent-popup');
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
      });

      // Safari focuses the popup instead of the clicked button.
      await act(async () => {
        parentPopup.focus();
        screen.getByRole('button', { name: 'Delete' }).click();
      });
      const confirm = screen.getByRole('button', { name: 'Confirm' });
      await waitFor(() => {
        expect(confirm).toHaveFocus();
      });

      await user.click(confirm);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
      });
    });

    it.each([
      { name: 'inside the popup', sibling: false },
      { name: 'beside the portal', sibling: true },
    ])(
      'restores focus when the nested dialog mounts $name with its parent',
      async ({ sibling }) => {
        function Test() {
          const [open, setOpen] = React.useState(false);
          const child = (
            <Root defaultOpen>
              <Portal>
                <Popup data-testid="child-popup">
                  <Close>Confirm</Close>
                </Popup>
              </Portal>
            </Root>
          );
          return (
            <React.Fragment>
              <button onClick={() => setOpen(true)}>Open settings</button>
              {open && (
                <Dialog.Root defaultOpen>
                  <Dialog.Portal>
                    <Dialog.Popup data-testid="parent-popup">
                      <button>Save</button>
                      {!sibling && child}
                    </Dialog.Popup>
                  </Dialog.Portal>
                  {sibling && child}
                </Dialog.Root>
              )}
            </React.Fragment>
          );
        }
        const { user } = await render(<Test />);
        const parentTrigger = screen.getByRole('button', { name: 'Open settings' });
        await act(async () => parentTrigger.focus());
        await user.keyboard('{Enter}');
        const confirm = screen.getByText('Confirm');
        await waitFor(() => {
          expect(confirm).toHaveFocus();
        });

        await user.keyboard('{Enter}');

        await waitFor(() => {
          expect(screen.getByTestId('parent-popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        });
        expect(screen.queryByTestId('child-popup')).toBe(null);
      },
    );

    it.each([
      { name: 'the same shadow root', portaled: false },
      { name: 'the document body', portaled: true },
    ])(
      'restores focus inside a shadow root when the nested dialog opens in $name',
      async ({ portaled }) => {
        const host = document.body.appendChild(document.createElement('div'));
        onTestFinished(() => host.remove());
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const childRoot = portaled ? document : shadowRoot;
        const container = shadowRoot.appendChild(document.createElement('div'));

        await render(
          <Dialog.Root>
            <Dialog.Trigger id="parent-trigger">Open settings</Dialog.Trigger>
            <Dialog.Portal container={shadowRoot}>
              <Dialog.Popup id="parent-popup">
                <Root defaultOpen>
                  <Portal container={portaled ? document.body : shadowRoot}>
                    <Popup>
                      <Close id="child-close">Confirm</Close>
                    </Popup>
                  </Portal>
                </Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>,
          { container },
        );

        const parentTrigger = shadowRoot.getElementById('parent-trigger')!;
        await act(async () => {
          parentTrigger.focus();
          parentTrigger.click();
        });
        await waitFor(() => {
          expect(childRoot.activeElement?.id).toBe('child-close');
        });

        const close = childRoot.getElementById('child-close')!;
        await act(async () => close.click());

        await waitFor(() => {
          expect(shadowRoot.activeElement?.id).toBe('parent-popup');
        });
        expect(close.isConnected).toBe(false);
      },
    );

    it('does not restore focus to a modal in another document when the trigger is disabled', async () => {
      const frame = document.body.appendChild(document.createElement('iframe'));
      onTestFinished(() => frame.remove());
      const frameDocument = frame.contentDocument!;
      function Test() {
        const [disabled, setDisabled] = React.useState(false);
        return (
          <React.Fragment>
            <Dialog.Root defaultOpen>
              <Dialog.Portal container={frameDocument.body}>
                <Dialog.Popup>
                  <button>Preview</button>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Root>
              <Trigger disabled={disabled}>Open</Trigger>
              <Portal>
                <Popup>
                  <Close onClick={() => setDisabled(true)}>Close</Close>
                </Popup>
              </Portal>
            </Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<Test />);
      await waitFor(() =>
        expect(frameDocument.activeElement).toBe(frameDocument.querySelector('button')),
      );
      await user.click(screen.getByText('Open'));
      const close = screen.getByText('Close');
      await waitFor(() => expect(close).toHaveFocus());
      await user.click(close);
      expect(close.isConnected).toBe(false);
      expect(document.activeElement).not.toBe(frame);
    });

    it('returns focus to an earlier trigger in a popover that is open over the parent', async () => {
      function Test() {
        const [removed, setRemoved] = React.useState(false);
        const [open, setOpen] = React.useState(false);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup>
                <Popover.Root>
                  <Popover.Trigger>Actions</Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup data-testid="popover">
                        <Root>
                          <Trigger>Rename</Trigger>
                          <Portal>
                            <Popup>
                              <Close>Done</Close>
                            </Popup>
                          </Portal>
                        </Root>
                        {!removed && <button onClick={() => setOpen(true)}>Delete</button>}
                        <Root open={open} onOpenChange={setOpen}>
                          <Portal>
                            <Popup>
                              <Close onClick={() => setRemoved(true)}>Confirm</Close>
                            </Popup>
                          </Portal>
                        </Root>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      const rename = screen.getByRole('button', { name: 'Rename' });
      await user.click(rename);
      await user.click(screen.getByRole('button', { name: 'Done' }));
      await waitFor(() => {
        expect(rename).toHaveFocus();
      });
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const confirm = screen.getByRole('button', { name: 'Confirm' });
      await waitFor(() => {
        expect(confirm).toHaveFocus();
      });

      await user.click(confirm);

      await waitFor(() => {
        expect(rename).toHaveFocus();
      });
      expect(screen.getByTestId('popover')).toHaveAttribute('data-open');
    });

    it('returns focus inside the parent when the trigger is removed in a shadow root', async () => {
      const host = document.body.appendChild(document.createElement('div'));
      onTestFinished(() => host.remove());
      const shadowRoot = host.attachShadow({ mode: 'open' });
      const container = shadowRoot.appendChild(document.createElement('div'));

      function Test() {
        const [showTrigger, setShowTrigger] = React.useState(true);
        return (
          <Dialog.Root>
            <Dialog.Trigger id="parent-trigger">Open settings</Dialog.Trigger>
            <Dialog.Portal container={shadowRoot}>
              <Dialog.Popup id="parent-popup">
                <Root>
                  {showTrigger && <Trigger id="child-trigger">Discard draft</Trigger>}
                  <Portal container={shadowRoot}>
                    <Popup id="child-popup">
                      <Close id="child-close" onClick={() => setShowTrigger(false)}>
                        Discard
                      </Close>
                    </Popup>
                  </Portal>
                </Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      async function press(id: string) {
        const button = shadowRoot.getElementById(id)!;
        await act(async () => {
          button.focus();
          button.click();
        });
      }

      await render(<Test />, { container });
      await press('parent-trigger');
      await waitFor(() => {
        expect(shadowRoot.activeElement?.id).toBe('child-trigger');
      });
      await press('child-trigger');
      await waitFor(() => {
        expect(shadowRoot.activeElement?.id).toBe('child-close');
      });

      await press('child-close');

      await waitFor(() => {
        expect(shadowRoot.activeElement?.id).toBe('parent-popup');
      });
      expect(shadowRoot.getElementById('child-popup')).toBe(null);
    });

    it('focuses the first tabbable element when `finalFocus` is the parent popup', async () => {
      function Test() {
        const popupRef = React.useRef<HTMLDivElement>(null);
        return (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup ref={popupRef}>
                <button>First</button>
                <Root>
                  <Trigger>Discard draft</Trigger>
                  <Portal>
                    <Popup finalFocus={popupRef}>
                      <Close>Discard</Close>
                    </Popup>
                  </Portal>
                </Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      const first = screen.getByRole('button', { name: 'First' });
      await user.click(screen.getByRole('button', { name: 'Discard draft' }));
      const close = screen.getByRole('button', { name: 'Discard' });
      await waitFor(() => {
        expect(close).toHaveFocus();
      });

      await user.click(close);

      await waitFor(() => {
        expect(first).toHaveFocus();
      });
    });

    it('returns focus to the previously focused element when a non-modal parent stays open', async () => {
      function Test() {
        const [showTrigger, setShowTrigger] = React.useState(true);
        return (
          <Dialog.Root modal={false}>
            <Dialog.Trigger>Open settings</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent-popup">
                <Root>
                  {showTrigger && <Trigger>Discard draft</Trigger>}
                  <Portal>
                    <Popup data-testid="child-popup">
                      <Close onClick={() => setShowTrigger(false)}>Discard</Close>
                    </Popup>
                  </Portal>
                </Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      const parentTrigger = screen.getByRole('button', { name: 'Open settings' });
      await user.click(parentTrigger);
      await user.click(screen.getByRole('button', { name: 'Discard draft' }));
      const close = screen.getByRole('button', { name: 'Discard' });
      await waitFor(() => {
        expect(close).toHaveFocus();
      });

      await user.click(close);

      await waitFor(() => {
        expect(parentTrigger).toHaveFocus();
      });
      expect(screen.queryByTestId('child-popup')).toBe(null);
      expect(screen.getByTestId('parent-popup')).toBeVisible();
    });

    it('does not resolve the return target when the parent modality changes while open', async () => {
      const finalFocus = vi.fn(() => true);

      function Test({ modal }: { modal: boolean }) {
        return (
          <Dialog.Root modal={modal} defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup>
                <Root defaultOpen>
                  <Portal>
                    <Popup finalFocus={finalFocus}>
                      <Close>Close</Close>
                    </Popup>
                  </Portal>
                </Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { setProps } = await render(<Test modal />);
      const close = screen.getByRole('button', { name: 'Close' });
      await waitFor(() => {
        expect(close).toHaveFocus();
      });

      await setProps({ modal: false });
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });

      expect(finalFocus).not.toHaveBeenCalled();
      expect(close).toHaveFocus();
    });

    describe('prop: onOpenChange', () => {
      it('reports the trigger and reason when opened by a trigger and closed by a close button', async () => {
        const handleOpenChange = vi.fn();

        const { user } = await render(
          <Root onOpenChange={handleOpenChange}>
            <Trigger>Open</Trigger>
            <Portal>
              <Popup>
                <Close>Close</Close>
              </Popup>
            </Portal>
          </Root>,
        );

        const trigger = screen.getByRole('button', { name: 'Open' });
        await user.click(trigger);

        expect(handleOpenChange).toHaveBeenCalledTimes(1);
        expect(handleOpenChange).toHaveBeenNthCalledWith(
          1,
          true,
          expect.objectContaining({ reason: REASONS.triggerPress, trigger }),
        );

        await user.click(screen.getByRole('button', { name: 'Close' }));

        expect(handleOpenChange).toHaveBeenCalledTimes(2);
        expect(handleOpenChange).toHaveBeenNthCalledWith(
          2,
          false,
          expect.objectContaining({ reason: REASONS.closePress, trigger }),
        );
      });

      it('reports the trigger the popup was opened from for an Escape close', async () => {
        const handleOpenChange = vi.fn();

        const { user } = await render(
          <Root onOpenChange={handleOpenChange}>
            <Trigger>Open A</Trigger>
            <Trigger>Open B</Trigger>
            <Portal>
              <Popup />
            </Portal>
          </Root>,
        );

        const triggerB = screen.getByRole('button', { name: 'Open B' });
        await user.click(triggerB);
        expect(queryPopup()).not.toBe(null);
        await user.keyboard('[Escape]');

        expect(handleOpenChange).toHaveBeenCalledTimes(2);
        expect(handleOpenChange).toHaveBeenNthCalledWith(
          2,
          false,
          expect.objectContaining({ reason: REASONS.escapeKey, trigger: triggerB }),
        );
      });
    });

    describe('prop: actionsRef', () => {
      it('unmounts the popup when the `unmount` method is called', async () => {
        const actionsRef = React.createRef<Dialog.Root.Actions>();

        const { user } = await render(
          <Root
            actionsRef={actionsRef}
            onOpenChange={(open, details) => {
              if (!open) {
                details.preventUnmountOnClose();
              }
            }}
          >
            <Trigger>Open</Trigger>
            <Portal>
              <Popup />
            </Portal>
          </Root>,
        );

        const trigger = screen.getByRole('button', { name: 'Open' });
        await user.click(trigger);
        expect(await screen.findByRole(popupRole)).toBeVisible();

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });
        expect(screen.getByRole(popupRole, { hidden: true })).toHaveAttribute('data-closed');

        await act(async () => actionsRef.current?.unmount());

        await waitFor(() => {
          expect(screen.queryByRole(popupRole, { hidden: true })).toBe(null);
        });
      });

      it('clears manual unmount state after the `unmount` method is called', async () => {
        const actionsRef = React.createRef<Dialog.Root.Actions>();
        let shouldPreventUnmount = true;

        const { user } = await render(
          <Root
            actionsRef={actionsRef}
            onOpenChange={(open, details) => {
              if (!open && shouldPreventUnmount) {
                shouldPreventUnmount = false;
                details.preventUnmountOnClose();
              }
            }}
          >
            <Trigger>Open</Trigger>
            <Portal>
              <Popup>
                <Close>Close</Close>
              </Popup>
            </Portal>
          </Root>,
        );

        const trigger = screen.getByRole('button', { name: 'Open' });
        await user.click(trigger);
        expect(await screen.findByRole(popupRole)).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => {
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });
        expect(screen.getByRole(popupRole, { hidden: true })).toHaveAttribute('data-closed');

        await act(async () => actionsRef.current?.unmount());
        await waitFor(() => {
          expect(screen.queryByRole(popupRole, { hidden: true })).toBe(null);
        });

        // The next close unmounts on its own again.
        await user.click(trigger);
        expect(await screen.findByRole(popupRole)).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => {
          expect(screen.queryByRole(popupRole, { hidden: true })).toBe(null);
        });
      });

      it('closes the popup when the `close` method is called', async () => {
        const actionsRef = React.createRef<Dialog.Root.Actions>();
        const handleOpenChange = vi.fn();

        await render(
          <Root defaultOpen actionsRef={actionsRef} onOpenChange={handleOpenChange}>
            <Portal>
              <Popup />
            </Portal>
          </Root>,
        );

        expect(screen.getByRole(popupRole)).toBeVisible();

        await act(async () => actionsRef.current?.close());

        await waitFor(() => {
          expect(queryPopup()).toBe(null);
        });
        expect(handleOpenChange).toHaveBeenCalledTimes(1);
        expect(handleOpenChange).toHaveBeenNthCalledWith(
          1,
          false,
          expect.objectContaining({ reason: REASONS.imperativeAction }),
        );
      });
    });

    describe('imperative actions on the handle', () => {
      it('opens with a payload set programmatically', async () => {
        const handle = createHandle<number>();
        await render(
          <div>
            <Trigger handle={handle} id="trigger-1" payload={1}>
              Trigger 1
            </Trigger>
            <Trigger handle={handle} id="trigger-2" payload={2}>
              Trigger 2
            </Trigger>
            <Root handle={handle}>
              {({ payload }: NumberPayload) => (
                <Portal>
                  <Popup data-testid="content">{payload}</Popup>
                </Portal>
              )}
            </Root>
          </div>,
        );

        const trigger1 = screen.getByRole('button', { name: 'Trigger 1' });
        const trigger2 = screen.getByRole('button', { name: 'Trigger 2' });
        expect(queryPopup()).toBe(null);

        await act(() => handle.openWithPayload(8));
        await waitFor(() => {
          expect(queryPopup()).not.toBe(null);
        });

        expect(screen.getByTestId('content')).toHaveTextContent('8');
        expect(trigger1).toHaveAttribute('aria-expanded', 'false');
        expect(trigger2).toHaveAttribute('aria-expanded', 'false');

        await act(() => handle.close());
        await waitFor(() => {
          expect(queryPopup()).toBe(null);
        });
      });
    });
  });
}

export interface DialogRootSharedTestsConfig {
  /**
   * The component namespace to test.
   */
  parts: typeof Dialog | typeof AlertDialog;
  /**
   * The `role` of the popup element.
   */
  popupRole: 'dialog' | 'alertdialog';
  /**
   * Render function returned from `createRenderer`.
   */
  render: ReturnType<typeof createRenderer>['render'];
}
