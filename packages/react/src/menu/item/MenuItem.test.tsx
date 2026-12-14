import { expect, vi, describe, it, onTestFinished } from 'vitest';
import * as React from 'react';
import {
  act,
  fireEvent,
  ignoreActWarnings,
  reactMajor,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { describeConformance, createRenderer, isJSDOM, resetBrowserPointer } from '#test-utils';

const Activity = (
  React as typeof React & {
    Activity: React.ComponentType<{ mode: 'visible' | 'hidden'; children: React.ReactNode }>;
  }
).Activity;

describe('<Menu.Item />', () => {
  const { render, clock } = createRenderer({
    clockOptions: {
      shouldAdvanceTime: true,
    },
  });

  clock.withFakeTimers();

  describeConformance(<Menu.Item />, () => ({
    refInstanceof: window.HTMLDivElement,
    button: true,
    render: (node) => {
      return render(<Menu.Root open>{node}</Menu.Root>);
    },
  }));

  it('throws when rendered outside Menu.Root', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Menu.Item />)).rejects.toThrow(
        'Base UI: MenuRootContext is missing. Menu parts must be placed within <Menu.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('calls the onClick handler when clicked', async () => {
    const onClick = vi.fn();
    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item onClick={onClick} id="item">
                Item
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const item = screen.getByRole('menuitem');
    await user.click(item);

    expect(onClick.mock.calls.length).toBe(1);
  });

  it.skipIf(isJSDOM).each([
    { name: 'default', nativeButton: false },
    { name: 'native button', nativeButton: true },
  ])(
    'native press focuses a $name item before mouseup and click without hover focus',
    async ({ nativeButton }) => {
      // Testing Library's `user.click` calls `focus()` itself, so it can't verify browser focus.
      ignoreActWarnings();
      onTestFinished(resetBrowserPointer);
      const { userEvent } = await import('vitest/browser');
      let focusedAtMouseUp: Element | null = null;
      let focusedAtClick: Element | null = null;
      await render(
        <Menu.Root open highlightItemOnHover={false}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <input aria-label="Start" />
                <Menu.Item
                  closeOnClick={false}
                  nativeButton={nativeButton}
                  render={nativeButton ? <button type="button" /> : undefined}
                  onMouseUp={(event) => {
                    focusedAtMouseUp = event.currentTarget.ownerDocument.activeElement;
                  }}
                  onClick={(event) => {
                    focusedAtClick = event.currentTarget.ownerDocument.activeElement;
                  }}
                >
                  Item
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const input = screen.getByRole('textbox', { name: 'Start' });
      const item = screen.getByRole('menuitem', { name: 'Item' });
      await userEvent.click(input);
      expect(input).toHaveFocus();

      await userEvent.click(item);

      expect(focusedAtMouseUp).toBe(item);
      expect(focusedAtClick).toBe(item);
    },
  );

  it.each([{ press: 'mouse' }, { press: 'Enter' }])(
    'preserves focus moved by onClick after $press activation',
    async ({ press }) => {
      const { user } = await render(
        <React.Fragment>
          <Menu.Root>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup finalFocus={false}>
                  <Menu.Item onClick={() => screen.getByRole('textbox').focus()}>
                    Focus editor
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <textarea aria-label="Editor" />
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Open' }));
      const item = screen.getByRole('menuitem');
      expect(screen.getByRole('textbox')).not.toHaveFocus();

      if (press === 'Enter') {
        await act(() => item.focus());
        await user.keyboard('{Enter}');
      } else {
        await user.click(item);
      }

      expect(screen.queryByRole('menuitem')).toBe(null);
      expect(screen.getByRole('textbox')).toHaveFocus();
    },
  );

  it('does not close the menu when onClick prevents Base UI handler', async () => {
    const onClick = vi.fn((event) => event.preventBaseUIHandler());
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item onClick={onClick}>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Open' });
    await user.click(trigger);

    const item = screen.getByRole('menuitem');
    await user.click(item);

    expect(onClick.mock.calls.length).toBe(1);
    expect(screen.queryByRole('menu')).not.toBe(null);
  });

  it('allows onMouseDown to call preventBaseUIHandler', async () => {
    await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item onMouseDown={(event) => event.preventBaseUIHandler()}>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const item = screen.getByRole('menuitem');

    expect(() => fireEvent.mouseDown(item)).not.toThrow();
  });

  it('perf: does not rerender menu items unnecessarily', async ({ skip }) => {
    if (isJSDOM) {
      skip();
    }

    const renderItem1Spy = vi.fn();
    const renderItem2Spy = vi.fn();
    const renderItem3Spy = vi.fn();
    const renderItem4Spy = vi.fn();

    const LoggingRoot = React.forwardRef(function LoggingRoot(
      props: any & { renderSpy: () => void },
      ref: React.ForwardedRef<HTMLLIElement>,
    ) {
      const { renderSpy, state, ...other } = props;
      renderSpy();
      return <li {...other} ref={ref} />;
    });

    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item render={<LoggingRoot renderSpy={renderItem1Spy} />} id="item-1">
                1
              </Menu.Item>
              <Menu.Item render={<LoggingRoot renderSpy={renderItem2Spy} />} id="item-2">
                2
              </Menu.Item>
              <Menu.Item render={<LoggingRoot renderSpy={renderItem3Spy} />} id="item-3">
                3
              </Menu.Item>
              <Menu.Item render={<LoggingRoot renderSpy={renderItem4Spy} />} id="item-4">
                4
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const menuItems = screen.getAllByRole('menuitem');
    await act(async () => {
      menuItems[0].focus();
    });

    renderItem1Spy.mockClear();
    renderItem2Spy.mockClear();
    renderItem3Spy.mockClear();
    renderItem4Spy.mockClear();

    expect(renderItem1Spy.mock.calls.length).toBe(0);

    await user.keyboard('{ArrowDown}'); // highlights '2'

    // React renders twice in strict mode, so we expect twice the number of spy calls

    await waitFor(
      () => {
        expect(renderItem1Spy.mock.calls.length).toBe(2); // '1' rerenders as it loses highlight
      },
      { timeout: 1000 },
    );
    await waitFor(
      () => {
        expect(renderItem2Spy.mock.calls.length).toBe(2); // '2' rerenders as it receives highlight
      },
      { timeout: 1000 },
    );

    // neither the highlighted nor the selected state of these options changed,
    // so they don't need to rerender:
    expect(renderItem3Spy.mock.calls.length).toBe(0);
    expect(renderItem4Spy.mock.calls.length).toBe(0);
  });

  describe('prop: closeOnClick', () => {
    function MenuWithDialog(props: { Dialog: React.ComponentType<{ onClose: () => void }> }) {
      const { Dialog } = props;
      const [dialogOpen, setDialogOpen] = React.useState(false);
      return (
        <React.Fragment>
          <Menu.Root>
            <Menu.Trigger>Options</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item closeOnClick={false} onClick={() => setDialogOpen(true)}>
                    Properties
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {dialogOpen && <Dialog onClose={() => setDialogOpen(false)} />}
        </React.Fragment>
      );
    }

    it.skipIf(isJSDOM)(
      'returns focus to the item when a dialog opened in Strict Mode closes',
      async () => {
        function ModalDialog() {
          const dialogRef = React.useRef<HTMLDialogElement>(null);

          useIsoLayoutEffect(() => {
            const dialog = dialogRef.current!;
            dialog.showModal();
            return () => dialog.close();
          }, []);

          return (
            <dialog ref={dialogRef}>
              <form method="dialog">
                <button type="submit">Close</button>
              </form>
            </dialog>
          );
        }

        const { user } = await render(<MenuWithDialog Dialog={ModalDialog} />, { strict: true });
        const trigger = screen.getByRole('button', { name: 'Options' });
        await user.tab();
        await user.keyboard('{ArrowDown}');
        const item = screen.getByRole('menuitem');
        expect(item).toHaveFocus();

        await user.keyboard('{Enter}');
        expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
        expect(item).toBeInTheDocument();

        await user.keyboard('{Enter}');
        expect(item).toHaveFocus();

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('menu')).toBeNull();
        expect(trigger).toHaveFocus();
      },
    );

    it('returns focus to the item when a Strict Mode replay focuses a different dialog element', async () => {
      // Like the Material UI focus trap: `autoFocus` focuses the button on mount. The replay
      // focuses the root, because the cleanup returned focus to the item.
      function FocusTrapDialog(props: { onClose: () => void }) {
        const rootRef = React.useRef<HTMLDivElement>(null);
        const nodeToRestoreRef = React.useRef<HTMLElement | null>(null);

        React.useEffect(() => {
          const root = rootRef.current!;
          if (!contains(root, activeElement(ownerDocument(root)))) {
            root.focus();
          }
          return () => {
            nodeToRestoreRef.current?.focus();
            nodeToRestoreRef.current = null;
          };
        }, []);

        return (
          <div
            ref={rootRef}
            role="dialog"
            tabIndex={-1}
            onFocus={(event) => {
              nodeToRestoreRef.current ??= event.relatedTarget as HTMLElement | null;
            }}
          >
            <button type="button" autoFocus onClick={props.onClose}>
              Close
            </button>
          </div>
        );
      }

      const { user } = await render(<MenuWithDialog Dialog={FocusTrapDialog} />, { strict: true });
      await user.tab();
      await user.keyboard('{ArrowDown}');
      const item = screen.getByRole('menuitem');
      expect(item).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(screen.getByRole('dialog')).toHaveFocus();
      expect(item).toBeInTheDocument();

      await user.tab();
      await user.keyboard('{Enter}');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(item).toHaveFocus();
    });

    it('closes the menu when the item is clicked by default', async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      const item = screen.getByRole('menuitem');
      await user.click(item);

      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('when `closeOnClick=false` does not close the menu when the item is clicked', async () => {
      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item closeOnClick={false}>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      const item = screen.getByRole('menuitem');
      await user.click(item);

      expect(screen.queryByRole('menu')).not.toBe(null);
    });
  });

  describe('disabled state', () => {
    describe.skipIf(reactMajor < 19)('inside a hidden Activity', () => {
      it.each([
        { name: 'enables', disabled: false },
        { name: 'disables', disabled: true },
      ])('$name the item when the root changes while it is hidden', async ({ disabled }) => {
        const onClick = vi.fn();
        let setHidden: (hidden: boolean) => void = () => {};

        function Actions() {
          const [hidden, setHiddenState] = React.useState(false);
          setHidden = setHiddenState;
          return (
            <Activity mode={hidden ? 'hidden' : 'visible'}>
              <Menu.Item onClick={onClick}>Rename</Menu.Item>
            </Activity>
          );
        }

        function Example(props: { disabled: boolean; children: React.ReactNode }) {
          return (
            <Menu.Root open disabled={props.disabled}>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>{props.children}</Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          );
        }

        // Strict Mode's second render reads the refreshed store value and hides a stale read.
        const { setProps, user } = await render(
          <Example disabled={!disabled}>
            <Actions />
          </Example>,
          { strict: false },
        );
        expect(screen.getByRole('menuitem').hasAttribute('aria-disabled')).toBe(!disabled);

        await act(async () => setHidden(true));
        expect(screen.queryByRole('menuitem')).toBe(null);

        await setProps({ disabled });
        await act(async () => setHidden(false));

        const item = screen.getByRole('menuitem');
        expect(item.hasAttribute('aria-disabled')).toBe(disabled);

        await user.click(item);
        expect(onClick.mock.calls.length).toBe(disabled ? 0 : 1);
      });
    });

    it('can be focused but not interacted with when disabled', async () => {
      const handleClick = vi.fn();
      const handleKeyDown = vi.fn();
      const handleKeyUp = vi.fn();

      await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item
                  disabled
                  onClick={handleClick}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleKeyUp}
                >
                  Item
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const item = screen.getByRole('menuitem');
      await act(() => item.focus());
      expect(item).toHaveFocus();

      fireEvent.keyDown(item, { key: 'Enter' });
      expect(handleKeyDown.mock.calls.length).toBe(0);
      expect(handleClick.mock.calls.length).toBe(0);

      fireEvent.keyUp(item, { key: 'Space' });
      expect(handleKeyUp.mock.calls.length).toBe(0);
      expect(handleClick.mock.calls.length).toBe(0);

      fireEvent.click(item);
      expect(handleKeyDown.mock.calls.length).toBe(0);
      expect(handleKeyUp.mock.calls.length).toBe(0);
      expect(handleClick.mock.calls.length).toBe(0);
    });

    it('skips a natively disabled item during keyboard navigation', async () => {
      const { user } = await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>1</Menu.Item>
                <Menu.Item nativeButton render={<button type="button" disabled />}>
                  2
                </Menu.Item>
                <Menu.Item>3</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const [firstItem, , lastItem] = screen.getAllByRole('menuitem');
      await act(async () => {
        firstItem.focus();
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(lastItem).toHaveFocus();
      });

      await user.keyboard('{ArrowUp}');
      await waitFor(() => {
        expect(firstItem).toHaveFocus();
      });
    });
  });
});
