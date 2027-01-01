import { expect, describe, it, onTestFinished, vi } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { createRenderer, isJSDOM, resetBrowserPointer, waitSingleFrame } from '#test-utils';

const POPUPS = [
  { name: 'Dialog', Popup: Dialog, Positioner: Dialog.Viewport },
  { name: 'Popover', Popup: Popover, Positioner: Popover.Positioner },
];

describe('FloatingFocusManager', () => {
  const { render, clock } = createRenderer();

  // Moves focus and lets the popup react to it.
  async function focus(element: HTMLElement) {
    await act(async () => element.focus());
    await flushMicrotasks();
    expect(element).toHaveFocus();
  }

  function TestDialog({
    name,
    children,
    ...rootProps
  }: Dialog.Root.Props & { name: string; children?: React.ReactNode }) {
    return (
      <Dialog.Root {...rootProps}>
        <Dialog.Portal>
          <Dialog.Popup aria-label={name}>
            <input data-testid={`in ${name}`} />
            {children}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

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

  describe('initial focus', () => {
    it('passes an empty interaction type when the popup opens without an interaction', async () => {
      const initialFocus = vi.fn(() => true);

      function App({ open }: { open: boolean }) {
        return (
          <Dialog.Root open={open}>
            <Dialog.Portal>
              <Dialog.Popup initialFocus={initialFocus} />
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { rerender } = await render(<App open={false} />);
      await rerender(<App open />);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toHaveFocus();
      });

      expect(initialFocus.mock.calls).toEqual([['']]);
    });

    it('does not move focus into a kept-mounted popup that closed before the next frame', async () => {
      const initialFocus = vi.fn(() => true);

      function App({ open }: { open: boolean }) {
        return (
          <Dialog.Root open={open}>
            <Dialog.Portal keepMounted>
              <Dialog.Popup initialFocus={initialFocus} finalFocus={false}>
                <input data-testid="inside" />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { rerender } = await render(<App open={false} />);
      const focusSpy = vi.spyOn(screen.getByTestId('inside'), 'focus');

      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) =>
        frames.push(callback),
      );

      await rerender(<App open />);
      expect(initialFocus).toHaveBeenCalledTimes(1);

      await rerender(<App open={false} />);
      await act(async () => frames.forEach((callback) => callback(0)));

      expect(focusSpy).not.toHaveBeenCalled();
    });

    it.each([
      { name: 'an element inside the popup', content: <input />, preventScroll: false },
      { name: 'the popup itself', content: 'Text', preventScroll: true },
    ])('focuses $name with preventScroll=$preventScroll', async ({ content, preventScroll }) => {
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');

      await render(
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Popup>{content}</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
      });

      expect(focusSpy.mock.lastCall?.[0]?.preventScroll).toBe(preventScroll);
    });
  });

  function createShadowContainer() {
    const host = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => host.remove());
    const root = host.attachShadow({ mode: 'closed' });
    const container = root.appendChild(document.createElement('div'));
    return { root, container };
  }

  it
    .skipIf(isJSDOM)
    .each([...POPUPS, { name: 'Drawer', Popup: Drawer, Positioner: Drawer.Viewport }])(
    'keeps a $name open in a closed shadow root when Enter removes the focused button',
    async ({ Popup, Positioner }) => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await resetBrowserPointer();
      const { root, container } = createShadowContainer();

      function App() {
        const [removed, setRemoved] = React.useState(false);
        return (
          <Popup.Root defaultOpen>
            <Popup.Portal container={root}>
              <Positioner>
                <Popup.Popup initialFocus data-testid="popup">
                  {!removed && (
                    <button type="button" onClick={() => setRemoved(true)}>
                      Remove
                    </button>
                  )}
                  <button type="button">Keep</button>
                </Popup.Popup>
              </Positioner>
            </Popup.Portal>
          </Popup.Root>
        );
      }

      await render(<App />, { container });
      const popup = root.querySelector('[data-testid="popup"]')!;
      const remove = popup.querySelector('button')!;
      await waitFor(() => expect(root.activeElement).toBe(remove));

      // A native key press lets the browser run focusout microtasks before the click
      // reaches the shadow host.
      await act(() => browserUser.keyboard('{Enter}'));
      expect(remove.isConnected).toBe(false);
      await waitFor(() => expect(root.activeElement).toBe(popup));
      expect(popup).toHaveAttribute('data-open');
    },
  );

  describe('return focus', () => {
    it.skipIf(isJSDOM).each([{ name: 'popup' }, { name: 'trigger' }])(
      'returns focus on Escape when only the $name is inside an iframe',
      async ({ name }) => {
        const iframe = document.body.appendChild(document.createElement('iframe'));
        onTestFinished(() => iframe.remove());
        const frame = iframe.contentDocument!;
        const triggerDoc = name === 'trigger' ? frame : document;
        const popupDoc = name === 'popup' ? frame : document;
        const container = triggerDoc.body.appendChild(triggerDoc.createElement('div'));
        onTestFinished(() => container.remove());
        const { user } = await render(
          <Dialog.Root>
            <Dialog.Trigger>Open</Dialog.Trigger>
            <Dialog.Portal container={popupDoc.body}>
              <Dialog.Popup>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>,
          { container },
        );
        const trigger = container.querySelector('button')!;
        await user.click(trigger);
        const close = popupDoc.querySelector('button')!;
        // Compare outside `toBe`: printing an element from another realm reads its React props, and
        // React 18 warns about that.
        await waitFor(() => expect(popupDoc.activeElement === close).toBe(true));
        fireEvent.keyDown(close, { key: 'Escape' });
        await waitFor(() => expect(triggerDoc.activeElement === trigger).toBe(true));
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
      },
    );

    describe('inside a closed shadow root', () => {
      // The test utilities see only the host as focused. Send the key to the active element
      // inside the closed root so it bubbles through the popup or trigger.
      async function press(root: ShadowRoot | Document, key: string) {
        await act(async () => {
          root.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true }),
          );
        });
      }

      it.each([
        { name: 'unmounted', keepMounted: false, defaultPortal: false },
        { name: 'kept mounted', keepMounted: true, defaultPortal: false },
        { name: 'portaled into the document', keepMounted: false, defaultPortal: true },
      ])(
        'returns focus after ArrowDown and Escape when a menu is $name',
        async ({ keepMounted, defaultPortal }) => {
          const { root, container } = createShadowContainer();
          const portal = defaultPortal ? document : root;
          await render(
            <Menu.Root>
              <Menu.Trigger>Open</Menu.Trigger>
              <Menu.Portal container={defaultPortal ? undefined : root} keepMounted={keepMounted}>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>First</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>,
            { container },
          );
          const trigger = container.querySelector('button')!;
          await act(async () => trigger.focus());
          expect(root.activeElement).toBe(trigger);
          await press(root, 'ArrowDown');
          await waitFor(() => {
            expect(portal.activeElement?.textContent).toBe('First');
          });
          await press(portal, 'Escape');
          await waitFor(() => {
            expect(root.activeElement).toBe(trigger);
          });
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
          expect(Boolean(portal.querySelector('[role="menu"]'))).toBe(keepMounted);
        },
      );

      it('leaves focus on an editor that autofocuses as the dialog portal unmounts', async () => {
        const { root, container } = createShadowContainer();
        function App() {
          const [editing, setEditing] = React.useState(false);
          return (
            <Dialog.Root onOpenChange={(open) => setEditing(!open)}>
              <Dialog.Trigger>Open</Dialog.Trigger>
              {editing ? (
                <input autoFocus />
              ) : (
                <Dialog.Portal container={root}>
                  <Dialog.Popup>
                    <Dialog.Close>Edit</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              )}
            </Dialog.Root>
          );
        }
        const { user } = await render(<App />, { container });
        await user.click(container.querySelector('button')!);
        await waitFor(() => {
          expect(root.activeElement?.textContent).toBe('Edit');
        });
        await press(root, 'Escape');
        await waitFor(() => {
          expect(container.querySelector('input')).toBeInstanceOf(HTMLInputElement);
        });
        await flushMicrotasks();
        expect(root.activeElement).toBe(container.querySelector('input'));
      });
    });

    it('goes past removed triggers to the newest remaining element', async () => {
      function App({ first, second }: { first: boolean; second: boolean }) {
        return (
          <React.Fragment>
            <button type="button" data-testid="outside" />
            <TestDialog name="first" open={first} />
            <TestDialog name="second" open={second} />
          </React.Fragment>
        );
      }

      const { rerender } = await render(<App first={false} second={false} />);
      await focus(screen.getByTestId('outside'));

      await rerender(<App first second={false} />);
      await waitFor(() => {
        expect(screen.getByTestId('in first')).toHaveFocus();
      });

      await rerender(<App first second />);
      await waitFor(() => {
        expect(screen.getByTestId('in second')).toHaveFocus();
      });

      // Removes the input that had focus when the second dialog opened.
      await rerender(<App first={false} second />);
      await waitFor(() => {
        expect(screen.queryByTestId('in first')).toBe(null);
      });

      await focus(screen.getByTestId('in second'));

      await rerender(<App first={false} second={false} />);

      await waitFor(() => {
        expect(screen.getByTestId('outside')).toHaveFocus();
      });
    });

    it.each([
      { modal: true, expected: 'in first' },
      { modal: false, expected: 'outside' },
    ])(
      'goes to $expected after a dialog opened from the body over a dialog with modal=$modal',
      async ({ modal, expected }) => {
        function App({ first, second }: { first: boolean; second: boolean }) {
          return (
            <React.Fragment>
              <button type="button" data-testid="outside" />
              <TestDialog name="first" open={first} modal={modal}>
                <TestDialog name="second" open={second} />
              </TestDialog>
            </React.Fragment>
          );
        }

        const { rerender } = await render(<App first={false} second={false} />);
        await focus(screen.getByTestId('outside'));

        await rerender(<App first second={false} />);
        const input = await screen.findByTestId('in first');
        await waitFor(() => {
          expect(input).toHaveFocus();
        });

        // Such as when pressing the backdrop.
        await act(async () => input.blur());
        expect(document.body).toHaveFocus();

        await rerender(<App first second />);
        await waitFor(() => {
          expect(screen.getByTestId('in second')).toHaveFocus();
        });

        await rerender(<App first second={false} />);

        await waitFor(() => {
          expect(screen.getByTestId(expected)).toHaveFocus();
        });
      },
    );

    it('goes past the hidden items of nested menus to the element focused before them', async () => {
      function App({ menu, submenu, dialog }: Record<'menu' | 'submenu' | 'dialog', boolean>) {
        return (
          <React.Fragment>
            <Menu.Root open={menu}>
              <Menu.Trigger>Open</Menu.Trigger>
              <Menu.Portal keepMounted>
                <Menu.Positioner>
                  <Menu.Popup finalFocus={false}>
                    <Menu.SubmenuRoot open={submenu}>
                      <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                      <Menu.Portal keepMounted>
                        <Menu.Positioner>
                          <Menu.Popup finalFocus={false}>
                            <Menu.Item>Item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <TestDialog name="dialog" open={dialog} />
          </React.Fragment>
        );
      }

      const { rerender } = await render(<App menu={false} submenu={false} dialog={false} />);
      const trigger = screen.getByText('Open');
      await focus(trigger);

      await rerender(<App menu submenu={false} dialog={false} />);
      await act(() => waitSingleFrame());
      await focus(screen.getByText('More'));

      await rerender(<App menu submenu dialog={false} />);
      await act(() => waitSingleFrame());
      await focus(screen.getByText('Item'));

      await rerender(<App menu={false} submenu={false} dialog />);
      await waitFor(() => {
        expect(screen.getByTestId('in dialog')).toHaveFocus();
      });

      await rerender(<App menu={false} submenu={false} dialog={false} />);

      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    });

    it('leaves focus on an element that autofocuses as the popup unmounts when its trigger is hidden', async () => {
      function App({ first, second, done }: Record<'first' | 'second' | 'done', boolean>) {
        return (
          <React.Fragment>
            <button type="button" data-testid="outside" />
            <TestDialog name="first" open={first} />
            <div hidden={done}>
              <button type="button" data-testid="opener" />
            </div>
            {second && <TestDialog name="second" open />}
            {done && <input autoFocus data-testid="next" />}
          </React.Fragment>
        );
      }

      const { rerender } = await render(<App first={false} second={false} done={false} />);

      // Leaves an earlier element to fall back to.
      await focus(screen.getByTestId('outside'));

      await rerender(<App first second={false} done={false} />);
      await rerender(<App first={false} second={false} done={false} />);

      await focus(screen.getByTestId('opener'));
      await rerender(<App first={false} second done={false} />);
      await waitFor(() => {
        expect(screen.getByTestId('in second')).toHaveFocus();
      });

      await rerender(<App first={false} second={false} done />);
      await flushMicrotasks();

      expect(screen.getByTestId('next')).toHaveFocus();
    });

    it('moves focus from an element beside the popup in its portal to the trigger', async () => {
      function App({ open }: { open: boolean }) {
        return (
          <Dialog.Root open={open} modal="trap-focus">
            <Dialog.Trigger>Open</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup />
              <button type="button" data-testid="beside" />
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { rerender } = await render(<App open />);
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toHaveFocus();
      });

      await focus(screen.getByTestId('beside'));

      await rerender(<App open={false} />);

      await waitFor(() => {
        expect(screen.getByText('Open')).toHaveFocus();
      });
    });

    it('moves focus from a popup nested in a kept-mounted one to the trigger when both close', async () => {
      function App({ open }: { open: boolean }) {
        const [container, setContainer] = React.useState<HTMLElement | null>(null);
        return (
          <React.Fragment>
            <div ref={setContainer} />
            <Popover.Root open={open}>
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Portal keepMounted>
                <Popover.Positioner>
                  <Popover.Popup>
                    <Popover.Root open={open}>
                      <Popover.Portal keepMounted container={container}>
                        <Popover.Positioner>
                          <Popover.Popup finalFocus={false}>
                            <input data-testid="nested" />
                          </Popover.Popup>
                        </Popover.Positioner>
                      </Popover.Portal>
                    </Popover.Root>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </React.Fragment>
        );
      }

      const { rerender } = await render(<App open />);
      await act(() => waitSingleFrame());
      await focus(screen.getByTestId('nested'));

      await rerender(<App open={false} />);

      await waitFor(() => {
        expect(screen.getByText('Open')).toHaveFocus();
      });
    });

    it.each([
      { name: 'an explicit finalFocus', explicit: true, expected: 'final' },
      { name: 'the default finalFocus', explicit: false, expected: 'outside' },
    ])(
      'ends on $expected with $name when focus is outside the popup as it closes',
      async ({ explicit, expected }) => {
        const finalRef = React.createRef<HTMLButtonElement>();

        function App({ open }: { open: boolean }) {
          return (
            <React.Fragment>
              <Dialog.Root open={open} modal={false} disablePointerDismissal>
                <Dialog.Trigger>Open</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup finalFocus={explicit ? finalRef : undefined} />
                </Dialog.Portal>
              </Dialog.Root>
              <button type="button" data-testid="final" ref={finalRef} />
              <button type="button" data-testid="outside" />
            </React.Fragment>
          );
        }

        const { rerender } = await render(<App open />);
        await waitFor(() => {
          expect(screen.getByRole('dialog')).toHaveFocus();
        });

        await focus(screen.getByTestId('outside'));

        await rerender(<App open={false} />);
        await flushMicrotasks();

        expect(screen.getByTestId(expected)).toHaveFocus();
      },
    );

    it('focuses an explicit finalFocus over an element that autofocuses as the popup unmounts', async () => {
      const finalRef = React.createRef<HTMLButtonElement>();

      function App({ done }: { done: boolean }) {
        return (
          <React.Fragment>
            {!done && (
              <Dialog.Root open>
                <Dialog.Portal>
                  <Dialog.Popup finalFocus={finalRef} />
                </Dialog.Portal>
              </Dialog.Root>
            )}
            <button type="button" data-testid="final" ref={finalRef} />
            {done && <input autoFocus />}
          </React.Fragment>
        );
      }

      const { rerender } = await render(<App done={false} />);
      await waitFor(() => {
        expect(screen.getByRole('dialog')).toHaveFocus();
      });

      await rerender(<App done />);

      await waitFor(() => {
        expect(screen.getByTestId('final')).toHaveFocus();
      });
    });

    it('ignores finalFocus when moving focus outside closes the popup', async () => {
      const finalRef = React.createRef<HTMLButtonElement>();

      await render(
        <React.Fragment>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup finalFocus={finalRef} />
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button type="button" ref={finalRef} />
          <button type="button" data-testid="outside" />
        </React.Fragment>,
      );

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toHaveFocus();
      });

      await focus(screen.getByText('Open'));
      await focus(screen.getByTestId('outside'));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await flushMicrotasks();

      expect(screen.getByTestId('outside')).toHaveFocus();
    });

    it('does not happen when the active trigger changes while the popup is open', async () => {
      function App({ triggerId }: { triggerId: string }) {
        return (
          <Popover.Root open triggerId={triggerId}>
            <Popover.Trigger id="one">One</Popover.Trigger>
            <Popover.Trigger id="two">Two</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>
                  <input data-testid="first" />
                  <input data-testid="last" />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { rerender } = await render(<App triggerId="one" />);
      await waitFor(() => {
        expect(screen.getByTestId('first')).toHaveFocus();
      });

      await focus(screen.getByTestId('last'));

      await rerender(<App triggerId="two" />);
      expect(screen.getByText('Two')).toHaveAttribute('data-popup-open');
      await flushMicrotasks();

      expect(screen.getByTestId('last')).toHaveFocus();
    });

    it('still happens after Tab moved focus out of a dialog that stayed open', async () => {
      const { user } = await render(
        <React.Fragment>
          <Dialog.Root modal={false} disablePointerDismissal>
            <Dialog.Trigger>Open</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup>
                <input data-testid="inside" />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <button type="button" data-testid="outside" />
        </React.Fragment>,
      );

      await user.click(screen.getByText('Open'));
      const inside = await screen.findByTestId('inside');
      await waitFor(() => {
        expect(inside).toHaveFocus();
      });

      await user.tab();
      expect(screen.getByTestId('outside')).toHaveFocus();
      expect(inside).toBeVisible();

      await focus(inside);

      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(screen.getByText('Open')).toHaveFocus();
      });
    });
  });

  describe('close type', () => {
    async function renderKeptMounted() {
      const finalFocus = vi.fn(() => false);
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup finalFocus={finalFocus}>
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByText('Open'));
      await act(() => waitSingleFrame());

      return { user, finalFocus };
    }

    // `MouseEvent` clicks have no pointer type.
    const click = (detail: number) =>
      fireEvent(
        screen.getByText('Close'),
        new MouseEvent('click', { bubbles: true, cancelable: true, detail }),
      );

    it.each([
      { name: 'mouse for a click with a click count', detail: 1, expected: 'mouse' },
      { name: 'keyboard for a click without a click count', detail: 0, expected: 'keyboard' },
    ])('is $name when nothing was pressed since the popup opened', async ({ detail, expected }) => {
      const { finalFocus } = await renderKeptMounted();

      click(detail);
      await flushMicrotasks();

      expect(finalFocus.mock.calls).toEqual([[expected]]);
    });

    it('is keyboard for a click after a key press that followed a mouse press', async () => {
      const { finalFocus } = await renderKeptMounted();

      fireEvent.pointerDown(screen.getByText('Close'), { pointerType: 'mouse' });
      fireEvent.keyDown(screen.getByText('Close'), { key: 'Enter' });
      click(1);
      await flushMicrotasks();

      expect(finalFocus.mock.calls).toEqual([['keyboard']]);
    });

    it('does not depend on a press made the last time the popup was open', async () => {
      const { user, finalFocus } = await renderKeptMounted();

      fireEvent.pointerDown(screen.getByText('Close'), { pointerType: 'touch' });
      click(1);
      await flushMicrotasks();
      expect(finalFocus.mock.calls).toEqual([['touch']]);

      await user.click(screen.getByText('Open'));
      await act(() => waitSingleFrame());
      click(1);
      await flushMicrotasks();

      expect(finalFocus.mock.calls).toEqual([['touch'], ['mouse']]);
    });
  });

  describe('focus moving out of a non-modal popup and its trigger', () => {
    describe('during a press', () => {
      clock.withFakeTimers();

      it.each([
        { name: 'its own trigger', trigger: 'Open' },
        { name: 'the trigger of another popup', trigger: 'Other' },
      ])(
        'does not close it when a press on $name moves focus to the element around the trigger',
        async ({ trigger }) => {
          // Safari does not focus buttons when pressing them.
          await render(
            <div tabIndex={-1} data-testid="around">
              <Popover.Root defaultOpen>
                <Popover.Trigger>Open</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup />
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
              <Popover.Root>
                <Popover.Trigger>Other</Popover.Trigger>
              </Popover.Root>
            </div>,
          );

          const popup = screen.getByRole('dialog');
          clock.runAll();
          await flushMicrotasks();
          expect(popup).toHaveFocus();

          await focus(screen.getByText('Open'));

          fireEvent.pointerDown(screen.getByText(trigger), { pointerType: 'mouse' });
          await focus(screen.getByTestId('around'));
          expect(popup).toBeInTheDocument();

          // The press is over once its timer has run.
          clock.runAll();
          await focus(screen.getByText('Open'));
          await focus(screen.getByTestId('around'));

          expect(popup).not.toBeInTheDocument();
        },
      );
    });

    it('keeps a nested popup open when focus moves to the trigger of its parent', async () => {
      const { user } = await render(
        <React.Fragment>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>
                  <Popover.Root>
                    <Popover.Trigger>Nested</Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Positioner>
                        <Popover.Popup data-testid="nested" initialFocus={false} />
                      </Popover.Positioner>
                    </Popover.Portal>
                  </Popover.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button type="button" data-testid="outside" />
        </React.Fragment>,
      );

      await act(() => waitSingleFrame());
      await focus(screen.getByText('Nested'));
      await user.keyboard('{Enter}');
      const nested = await screen.findByTestId('nested');
      expect(screen.getByText('Nested')).toHaveFocus();

      await focus(screen.getByText('Open'));
      expect(nested).toBeInTheDocument();

      await focus(screen.getByText('Nested'));
      await focus(screen.getByTestId('outside'));

      expect(nested).not.toBeInTheDocument();
    });

    it.each([
      { name: 'keeps it open', nestedOpen: true },
      { name: 'closes it', nestedOpen: false },
    ])(
      '$name when focus moves to the outside trigger of a nested popup with open=$nestedOpen',
      async ({ nestedOpen }) => {
        const handle = Popover.createHandle();

        await render(
          <React.Fragment>
            <Popover.Root defaultOpen>
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="popup">
                    <input />
                    <Popover.Root handle={handle} open={nestedOpen} triggerId="nested">
                      <Popover.Portal keepMounted>
                        <Popover.Positioner>
                          <Popover.Popup initialFocus={false} />
                        </Popover.Positioner>
                      </Popover.Portal>
                    </Popover.Root>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <Popover.Trigger handle={handle} id="nested">
              Nested
            </Popover.Trigger>
          </React.Fragment>,
        );

        await act(() => waitSingleFrame());
        await focus(screen.getByText('Open'));
        expect(screen.getByTestId('popup')).toBeVisible();

        await focus(screen.getByText('Nested'));

        expect(screen.queryByTestId('popup') !== null).toBe(nestedOpen);
      },
    );

    it('keeps a dialog open when Shift+Tab moves focus from its start to the trigger', async () => {
      const { user } = await render(
        <Dialog.Root modal={false}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup>
              <input data-testid="inside" />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      await user.click(screen.getByText('Open'));
      const inside = await screen.findByTestId('inside');
      await waitFor(() => {
        expect(inside).toHaveFocus();
      });

      await user.tab({ shift: true });
      await flushMicrotasks();

      expect(screen.getByText('Open')).toHaveFocus();
      expect(screen.getByText('Open')).toHaveAttribute('data-popup-open');
    });
  });

  it.each([
    { name: 'stops', from: 'inside', to: 'of', allowed: false },
    { name: 'allows', from: 'outside', to: 'outside', allowed: true },
  ])(
    '$name Tab $to a modal popup with nothing tabbable when focus is $from it',
    async ({ from, allowed }) => {
      await render(
        <React.Fragment>
          <button type="button" data-testid="outside" />
          <Dialog.Root open>
            <Dialog.Portal>
              <Dialog.Popup />
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>,
      );

      const popup = screen.getByRole('dialog');
      await waitFor(() => {
        expect(popup).toHaveFocus();
      });

      const target = from === 'inside' ? popup : screen.getByTestId('outside');
      await focus(target);

      // `fireEvent` returns whether the default action is allowed.
      expect(fireEvent.keyDown(target, { key: 'Tab' })).toBe(allowed);
    },
  );

  it('allows Tab in a modal popup with nothing tabbable when its combobox trigger keeps focus', async () => {
    await render(
      <Popover.Root open modal>
        <Popover.Trigger
          nativeButton={false}
          render={<input role="combobox" aria-controls="popup" aria-expanded />}
        />
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup id="popup" initialFocus={false}>
              <Popover.Close disabled />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    const popup = screen.getByRole('dialog');
    await focus(popup);

    expect(fireEvent.keyDown(popup, { key: 'Tab' })).toBe(true);
  });

  it('does not move focus when the focused element inside a combobox popup is removed', async () => {
    function App({ removed }: { removed: boolean }) {
      return (
        <Combobox.Root defaultOpen items={['One']}>
          <Combobox.Trigger>Open</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup data-testid="popup">
                <Combobox.Input />
                {!removed && <button type="button">Clear</button>}
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      );
    }

    const { rerender } = await render(<App removed={false} />);
    await act(() => waitSingleFrame());
    await focus(screen.getByText('Clear'));

    await rerender(<App removed />);
    await flushMicrotasks();

    expect(screen.queryByText('Clear')).toBe(null);
    expect(document.body).toHaveFocus();
  });

  it('does not hide the page for a combobox trigger when focus moves into a non-modal popup', async () => {
    await render(
      <React.Fragment>
        <button type="button" data-testid="outside" />
        <Popover.Root defaultOpen>
          <Popover.Trigger
            nativeButton={false}
            render={<input role="combobox" aria-controls="popup" aria-expanded />}
          />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup id="popup" />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </React.Fragment>,
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toHaveFocus();
    });
    expect(screen.getByTestId('outside')).not.toBeInaccessible();
  });

  it('hides the page but not a combobox trigger that keeps focus, also while a modal popup nested in its popup is open', async () => {
    const app = (nestedOpen: boolean) => (
      <React.Fragment>
        <button type="button" data-testid="outside" />
        <Popover.Root defaultOpen>
          <Popover.Trigger
            nativeButton={false}
            render={<input role="combobox" aria-controls="popup" aria-expanded />}
          />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup id="popup" initialFocus={false}>
                <Popover.Root open={nestedOpen} modal>
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup>
                        <Popover.Close>Close</Popover.Close>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </React.Fragment>
    );

    const { rerender } = await render(app(false));
    await waitFor(() => {
      expect(screen.getByTestId('outside')).toBeInaccessible();
    });

    const trigger = document.querySelector('input[role="combobox"]');
    expect(trigger).not.toBeInaccessible();

    await rerender(app(true));
    await waitFor(() => {
      expect(screen.getByText('Close')).toHaveFocus();
    });

    expect(screen.getByTestId('outside')).toBeInaccessible();
    expect(trigger).not.toBeInaccessible();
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
    });

    describe.skipIf(isJSDOM)('when an outside press closes the popup', () => {
      const [{ renderPopup: renderMenu }] = PRESSED_POPUPS;

      it.each([
        { name: 'input', control: <input tabIndex={-1} data-testid="control" /> },
        { name: 'button', control: <button type="button" tabIndex={-1} data-testid="control" /> },
      ])('leaves focus on a pressed $name outside the tab order', async ({ control }) => {
        await pressOutside(
          <React.Fragment>
            {renderMenu(finalRef)}
            {control}
            {finalButton}
          </React.Fragment>,
          'control',
        );

        expect(screen.getByTestId('control')).toHaveFocus();
      });

      const emptySelectPopup = (
        <Select.Positioner>
          <Select.Popup data-testid="other popup">No items</Select.Popup>
        </Select.Positioner>
      );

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
              <Select.Portal>{emptySelectPopup}</Select.Portal>
            </Select.Root>
          ),
        },
        {
          component: 'Select without items or a portal',
          other: (
            <Select.Root modal={false}>
              <Select.Trigger data-testid="other trigger">Other</Select.Trigger>
              {emptySelectPopup}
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

    // Finish the animation only after the keyboard interaction, even on a slow runner.
    const exitStyle = (
      <style>{`
        @keyframes exit { to { opacity: 0; } }
        [data-testid="exiting"][data-ending-style] { animation: exit 10s linear; }
      `}</style>
    );

    async function finishExit(popup: HTMLElement) {
      expect(popup).toHaveAttribute('data-ending-style');
      popup.getAnimations().forEach((animation) => animation.finish());
      await waitFor(() => expect(popup.isConnected).toBe(false));
      await flushMicrotasks();
    }

    it.skipIf(isJSDOM).each([
      { name: 'Tab', key: '{Tab}', expected: 'next' },
      { name: 'typing', key: 'a', expected: 'editor' },
    ])('respects $name during a controlled dialog exit', async ({ key, expected }) => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      function App({ open }: { open: boolean }) {
        return (
          <React.Fragment>
            {exitStyle}
            <input data-testid="editor" />
            <input data-testid="next" />
            <Dialog.Root open={open} modal={false}>
              <Dialog.Portal>
                <Dialog.Popup initialFocus={false} finalFocus={finalRef} data-testid="exiting" />
              </Dialog.Portal>
            </Dialog.Root>
            {finalButton}
          </React.Fragment>
        );
      }
      const { user, rerender } = await render(<App open />);
      await focus(screen.getByTestId('editor'));
      await rerender(<App open={false} />);
      const popup = screen.getByTestId('exiting');
      expect(popup).toHaveAttribute('data-ending-style');
      await user.keyboard(key);
      expect(screen.getByTestId(expected)).toHaveFocus();
      await finishExit(popup);
      expect(screen.getByTestId(expected)).toHaveFocus();
    });

    it('uses an explicit target after an outside press that did not close the dialog', async () => {
      function App() {
        const [open, setOpen] = React.useState(false);
        const [confirming, setConfirming] = React.useState(false);
        return (
          <React.Fragment>
            <Dialog.Root
              open={open}
              onOpenChange={(nextOpen) => (nextOpen ? setOpen(true) : setConfirming(true))}
            >
              <Dialog.Trigger>Open</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop data-testid="backdrop" />
                <Dialog.Popup data-testid="popup" finalFocus={finalRef}>
                  <input data-testid="editor" />
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Dialog.Root open={confirming} onOpenChange={setConfirming}>
              <Dialog.Portal>
                <Dialog.Popup>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false);
                      setOpen(false);
                    }}
                  >
                    Discard
                  </button>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            {finalButton}
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByText('Open'));
      await waitFor(() => expect(screen.getByTestId('editor')).toHaveFocus());

      fireEvent.pointerDown(screen.getByTestId('backdrop'), { pointerType: 'mouse' });
      fireEvent.mouseDown(screen.getByTestId('backdrop'));
      fireEvent.click(screen.getByTestId('backdrop'));
      await waitFor(() => expect(screen.getByText('Discard')).toHaveFocus());
      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');

      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.queryByTestId('popup')).toBe(null));
      await flushMicrotasks();
      expect(screen.getByTestId('final')).toHaveFocus();
    });

    it.each(PRESSED_POPUPS.filter(({ component }) => component !== 'Combobox'))(
      'leaves focus on the trigger after Shift+Tab out of a $component',
      async ({ renderPopup }) => {
        const { user } = await render(
          <React.Fragment>
            {renderPopup(finalRef)}
            {finalButton}
          </React.Fragment>,
        );
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        });

        await user.keyboard('{Shift>}{Tab}{/Shift}');
        // A closed Select keeps its popup mounted.
        await waitFor(() => {
          expect(screen.getByTestId('trigger')).toHaveAttribute('aria-expanded', 'false');
        });
        await flushMicrotasks();
        expect(screen.getByTestId('trigger')).toHaveFocus();
      },
    );

    it.skipIf(isJSDOM)(
      'keeps keyboard focus in a dialog opened by a menu item during exit',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        function App() {
          const [open, setOpen] = React.useState(false);
          return (
            <React.Fragment>
              {exitStyle}
              <Menu.Root defaultOpen modal={false}>
                <Menu.Trigger>Open</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="exiting" finalFocus={finalRef}>
                      <Menu.Item onClick={() => setOpen(true)}>Edit</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
              <Dialog.Root open={open} onOpenChange={setOpen}>
                <Dialog.Portal>
                  <Dialog.Popup>
                    <input data-testid="editor" />
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
              {finalButton}
            </React.Fragment>
          );
        }
        const { user } = await render(<App />);
        const menu = screen.getByRole('menu');
        await waitFor(() => expect(menu).toContainElement(document.activeElement as HTMLElement));
        await user.keyboard('{ArrowDown}{Enter}');
        const editor = await screen.findByTestId('editor');
        await waitFor(() => expect(editor).toHaveFocus());
        await finishExit(menu);
        expect(editor).toHaveFocus();
      },
    );

    it.each([...DEFAULT_TARGETS, ...EXPLICIT_TARGETS])(
      'moves to the next menu of a menubar with the arrow keys with $name',
      async ({ finalFocus }) => {
        const { user } = await render(
          <React.Fragment>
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
            </Menubar>
            {finalButton}
          </React.Fragment>,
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
