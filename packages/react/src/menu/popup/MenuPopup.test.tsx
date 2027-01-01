import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import {
  createRenderer,
  describeConformance,
  enterWithMouse,
  isJSDOM,
  popupFocusConformanceTests,
  resetBrowserPointer,
  wait,
  waitSingleFrame,
} from '#test-utils';
import { act, fireEvent, flushMicrotasks, waitFor, screen } from '@mui/internal-test-utils';

describe('<Menu.Popup />', () => {
  const { render } = createRenderer();

  describeConformance(<Menu.Popup />, () => ({
    render: (node) => {
      return render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>{node}</Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
    },
    refInstanceof: window.HTMLDivElement,
  }));

  it('throws when rendered outside Menu.Positioner', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Menu.Root open>
            <Menu.Popup />
          </Menu.Root>,
        ),
      ).rejects.toThrow(
        'MenuPositionerContext is missing. MenuPositioner parts must be placed within <Menu.Positioner>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('uses an aria-label instead of the trigger label', async () => {
    await render(
      <Menu.Root open>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup aria-label="Commands" />
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const popup = screen.getByRole('menu', { name: 'Commands' });
    expect(popup).not.toHaveAttribute('aria-labelledby');
  });

  it('uses aria-labelledby from a render element', async () => {
    await render(
      <Menu.Root open>
        <span id="commands-label">Commands</span>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup render={<section aria-labelledby="commands-label" />} />
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    expect(screen.getByRole('menu', { name: 'Commands' })).toHaveAttribute(
      'aria-labelledby',
      'commands-label',
    );
  });

  it('enters the items at the list boundary when an arrow key leaves custom popup content', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <button type="button">Custom</button>
              <Menu.Item>One</Menu.Item>
              <Menu.Item>Two</Menu.Item>
              <Menu.Item>Three</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    const one = await screen.findByRole('menuitem', { name: 'One' });
    await act(async () => one.focus());
    await user.keyboard('[ArrowDown]');
    // Mid-list, so continuing from the highlight would reach Three instead.
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus());

    await act(async () => screen.getByRole('button', { name: 'Custom' }).focus());
    await user.keyboard('[ArrowDown]');

    await waitFor(() => expect(one).toHaveFocus());
  });

  it('moves focus into the items when the boundary item is already highlighted', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <a href="#profile">Profile</a>
              <Menu.Item>One</Menu.Item>
              <Menu.Item>Two</Menu.Item>
              <Menu.Item>Three</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await act(async () => screen.getByRole('button', { name: 'Open' }).focus());
    await user.keyboard('[Enter]');

    const one = await screen.findByRole('menuitem', { name: 'One' });
    await waitFor(() => expect(one).toHaveAttribute('data-highlighted'));
    await act(async () => screen.getByRole('link', { name: 'Profile' }).focus());
    expect(one).toHaveAttribute('data-highlighted');

    await user.keyboard('[ArrowDown]');
    await waitFor(() => expect(one).toHaveFocus());

    await user.keyboard('[ArrowDown]');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus());
  });

  it('moves focus into the items when the last item is already highlighted', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <a href="#profile">Profile</a>
              <Menu.Item>One</Menu.Item>
              <Menu.Item>Two</Menu.Item>
              <Menu.Item>Three</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await act(async () => screen.getByRole('button', { name: 'Open' }).focus());
    await user.keyboard('[ArrowUp]');

    const three = await screen.findByRole('menuitem', { name: 'Three' });
    await waitFor(() => expect(three).toHaveAttribute('data-highlighted'));
    await act(async () => screen.getByRole('link', { name: 'Profile' }).focus());
    expect(three).toHaveAttribute('data-highlighted');

    await user.keyboard('[ArrowUp]');
    await waitFor(() => expect(three).toHaveFocus());

    await user.keyboard('[ArrowUp]');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus());
  });

  it.each([
    { name: 'its trigger', live: false },
    // Live regions outside a modal stay exposed to assistive tech.
    { name: 'its trigger in a live region', live: true },
  ])(
    'does not move focus behind a modal dialog to $name when an item hides the menu trigger',
    async ({ live }) => {
      function App() {
        const [step, setStep] = React.useState(1);
        const dialogTrigger = <Dialog.Trigger>Create</Dialog.Trigger>;
        return (
          <Dialog.Root>
            {live ? <div aria-live="polite">{dialogTrigger}</div> : dialogTrigger}
            <Dialog.Portal>
              <Dialog.Popup>
                <div hidden={step !== 1}>
                  <Menu.Root>
                    <Menu.Trigger>Template</Menu.Trigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item onClick={() => setStep(2)}>Blank</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </div>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);
      const dialogTrigger = screen.getByRole('button', { name: 'Create' });
      await user.click(dialogTrigger);
      await user.click(await screen.findByRole('button', { name: 'Template' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Blank' }));

      await waitFor(() => {
        expect(screen.queryByRole('menuitem', { name: 'Blank' })).toBe(null);
      });
      await flushMicrotasks();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(dialogTrigger).not.toHaveFocus();
    },
  );

  it('keeps focus on an input that autofocuses when the trigger is hidden as the menu closes', async () => {
    function App() {
      const [renaming, setRenaming] = React.useState(false);
      const renameRequested = React.useRef(false);
      return (
        <div>
          <Menu.Root>
            <Menu.Trigger>Other</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {renaming && <input aria-label="Name" autoFocus />}
          <Menu.Root
            onOpenChangeComplete={(open) => {
              if (!open && renameRequested.current) {
                renameRequested.current = false;
                setRenaming(true);
              }
            }}
          >
            <Menu.Trigger hidden={renaming}>Actions</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item
                    onClick={() => {
                      renameRequested.current = true;
                    }}
                  >
                    Rename
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      );
    }

    const { user } = await render(<App />);
    // Leaves the other trigger in the return-focus history.
    await user.click(screen.getByRole('button', { name: 'Other' }));
    await screen.findByRole('menuitem', { name: 'Item' });
    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: 'Item' })).toBe(null);
    });

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));

    const input = await screen.findByRole('textbox', { name: 'Name' });
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBe(null);
    });
    await flushMicrotasks();
    expect(input).toHaveFocus();
  });

  it('keeps focus on an element focused by an item that unmounts the menu and its trigger', async () => {
    function App() {
      const [added, setAdded] = React.useState(false);

      return (
        <div>
          <Menu.Root>
            <Menu.Trigger>Other menu</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Other item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {added && (
            <input
              aria-label="Field"
              ref={(input) => {
                input?.focus();
              }}
            />
          )}
          {!added && (
            <Menu.Root>
              <Menu.Trigger>Add a field</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item onClick={() => setAdded(true)}>Add</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          )}
        </div>
      );
    }

    const { user } = await render(<App />);
    const otherTrigger = screen.getByRole('button', { name: 'Other menu' });

    // Leaves the other trigger in the return-focus history, and proves the
    // normal return to the trigger still works.
    await user.click(otherTrigger);
    await screen.findByRole('menuitem', { name: 'Other item' });
    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: 'Other item' })).toBe(null);
    });
    await flushMicrotasks();
    expect(otherTrigger).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Add a field' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add' }));
    const field = await screen.findByRole('textbox', { name: 'Field' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Add a field' })).toBe(null);
    });
    await flushMicrotasks();
    expect(field).toHaveFocus();
    expect(otherTrigger).not.toHaveFocus();
  });

  popupFocusConformanceTests({
    render,
    initialFocus: false,
    restoreFocus: 'tabbable',
    createComponent: ({
      children,
      finalFocus,
      open,
      onOpenChange,
      keepMounted,
      'data-testid': testId,
    }) => (
      <Menu.Root open={open} onOpenChange={onOpenChange}>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal keepMounted={keepMounted}>
          <Menu.Positioner>
            <Menu.Popup data-testid={testId} finalFocus={finalFocus}>
              {children}
              <Menu.Item>Close</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
  });

  it.skipIf(isJSDOM)(
    'returns focus to the submenu trigger when hovering a parent item closes the submenu',
    async () => {
      await resetBrowserPointer();
      const { user } = await render(
        <Menu.Root defaultOpen highlightItemOnHover={false}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu">
                        <Menu.Item data-testid="submenu-item">Nested</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item data-testid="sibling-item">Sibling</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const submenuTrigger = screen.getByTestId('submenu-trigger');
      await act(async () => submenuTrigger.focus());
      await user.keyboard('{ArrowRight}');
      await waitFor(() => {
        expect(screen.getByTestId('submenu-item')).toHaveFocus();
      });

      await user.hover(screen.getByTestId('sibling-item'));
      await waitFor(() => {
        expect(screen.queryByTestId('submenu')).toBe(null);
      });
      await waitFor(() => {
        expect(submenuTrigger).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByTestId('sibling-item')).toHaveFocus();
      });
    },
  );

  function RemovableSubmenu({ mode }: { mode: 'plain' | 'filter' | 'dialog' }) {
    const [removed, setRemoved] = React.useState(false);
    const item = (
      <Menu.Item data-testid="remove" closeOnClick={false} onClick={() => setRemoved(true)}>
        Remove
      </Menu.Item>
    );
    const submenu = !removed && (
      <Menu.SubmenuRoot>
        <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="submenu">
              {mode === 'filter' ? (
                <React.Fragment>
                  <Menu.Input aria-label="Filter" />
                  <Menu.List>{item}</Menu.List>
                </React.Fragment>
              ) : (
                item
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.SubmenuRoot>
    );
    return (
      <React.Fragment>
        <Menu.Root defaultOpen>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup data-testid="menu">
                {mode === 'filter' ? <Menu.FilterProvider>{submenu}</Menu.FilterProvider> : submenu}
                <Menu.Item data-testid="item">Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {removed && mode === 'dialog' && (
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup>
                <input autoFocus aria-label="Confirm" />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </React.Fragment>
    );
  }

  async function removeSubmenu(mode: React.ComponentProps<typeof RemovableSubmenu>['mode']) {
    const { user } = await render(<RemovableSubmenu mode={mode} />);
    const trigger = screen.getByTestId('submenu-trigger');
    await act(async () => trigger.focus());
    await user.keyboard('{ArrowRight}');
    const target =
      mode === 'filter'
        ? await screen.findByRole('searchbox')
        : await screen.findByTestId('remove');
    await waitFor(() => expect(target).toHaveFocus());
    await waitFor(() => expect(screen.getByTestId('remove')).toHaveAttribute('data-highlighted'));

    await user.keyboard('{Enter}');
    expect(trigger).not.toBeInTheDocument();
    return user;
  }

  it.each([
    { name: 'its trigger', mode: 'plain' },
    { name: 'its filter input', mode: 'filter' },
  ] as const)(
    'moves focus to the parent menu when an open submenu is removed with $name',
    async ({ mode }) => {
      const user = await removeSubmenu(mode);
      await waitFor(() => expect(screen.getByTestId('menu')).toHaveFocus());
      expect(screen.queryByTestId('submenu')).toBe(null);
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(screen.getByTestId('item')).toHaveFocus());
    },
  );

  it('preserves focus in a dialog opened while removing a submenu', async () => {
    await removeSubmenu('dialog');
    expect(screen.getByRole('textbox', { name: 'Confirm' })).toHaveFocus();
  });

  describe('prop: finalFocus', () => {
    it('receives the interaction type of the item press that closed the menu', async () => {
      const finalFocus = vi.fn(() => true);

      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup finalFocus={finalFocus}>
                <Menu.Item>Close</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByText('Open');

      await user.click(trigger);
      const item = await screen.findByText('Close');
      fireEvent.pointerDown(item, { pointerType: 'mouse' });
      fireEvent.click(item, { detail: 1 });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(finalFocus).toHaveBeenLastCalledWith('mouse');

      await user.keyboard('{Enter}');
      await screen.findByText('Close');
      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(finalFocus).toHaveBeenLastCalledWith('keyboard');
    });

    it('still moves focus to an explicit target when an item focuses another element and unmounts the menu', async () => {
      function App() {
        const [added, setAdded] = React.useState(false);
        const targetRef = React.useRef<HTMLButtonElement>(null);

        return (
          <div>
            <button type="button" ref={targetRef}>
              Target
            </button>
            {added && (
              <input
                aria-label="Field"
                ref={(input) => {
                  input?.focus();
                }}
              />
            )}
            {!added && (
              <Menu.Root>
                <Menu.Trigger>Add a field</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup finalFocus={() => targetRef.current}>
                      <Menu.Item onClick={() => setAdded(true)}>Add</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            )}
          </div>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByRole('button', { name: 'Add a field' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Add' }));

      const field = await screen.findByRole('textbox', { name: 'Field' });
      await flushMicrotasks();
      expect(screen.getByRole('button', { name: 'Target' })).toHaveFocus();
      expect(field).not.toHaveFocus();
    });

    it('receives the mouse interaction type after a drag-release item selection', async () => {
      const finalFocus = vi.fn(() => true);

      await render(
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup finalFocus={finalFocus}>
                <Menu.Item>Close</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByText('Open');
      fireEvent.mouseDown(trigger);
      const item = await screen.findByText('Close');

      // Drag-release selection is only armed 200ms after the trigger press.
      await act(() => wait(200));
      fireEvent.mouseUp(item);

      await waitFor(() => {
        expect(screen.queryByText('Close')).toBe(null);
      });
      expect(finalFocus).toHaveBeenLastCalledWith('mouse');
    });
  });

  describe('focus return after a hover opening', () => {
    async function renderOpenOnHover() {
      const view = await render(
        <Menu.Root>
          <Menu.Trigger openOnHover delay={0}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Close</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      const trigger = screen.getByText('Open');
      enterWithMouse(trigger);
      const item = await screen.findByText('Close');
      await act(async () => item.focus());
      expect(item).toHaveFocus();
      return { ...view, trigger, item };
    }

    it('returns focus to the trigger when Escape closes the menu', async () => {
      const { user, trigger } = await renderOpenOnHover();

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(screen.queryByText('Close')).toBe(null);
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    });

    it('returns focus to the trigger when an item closes the menu', async () => {
      const { user, trigger, item } = await renderOpenOnHover();

      await user.click(item);

      await waitFor(() => {
        expect(screen.queryByText('Close')).toBe(null);
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    });

    it('does not return focus to the trigger when the pointer leaves and closes the menu', async () => {
      const { trigger } = await renderOpenOnHover();

      fireEvent.mouseLeave(trigger, { relatedTarget: document.body });

      await waitFor(() => {
        expect(screen.queryByText('Close')).toBe(null);
      });
      await act(async () => {
        await waitSingleFrame();
        await waitSingleFrame();
      });
      expect(trigger).not.toHaveFocus();
    });
  });

  describe('data-instant', () => {
    function NestedMenu(props: { keepSubmenuMounted?: boolean }) {
      return (
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup data-testid="popup">
                <Menu.Item>Item</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                  <Menu.Portal keepMounted={props.keepSubmenuMounted}>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu-popup">
                        <Menu.Item>Sub item</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    it('is absent when the menu is opened with a mouse click', async () => {
      const { user } = await render(<NestedMenu />);

      await user.click(screen.getByRole('button', { name: 'Open' }));

      const popup = await screen.findByTestId('popup');
      expect(popup).not.toHaveAttribute('data-instant');
    });

    it('is "click" when the menu is opened with an arrow key', async () => {
      const { user } = await render(<NestedMenu />);

      const trigger = screen.getByRole('button', { name: 'Open' });
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('[ArrowDown]');

      const popup = await screen.findByTestId('popup');
      expect(popup).toHaveAttribute('data-instant', 'click');
    });

    it('is "click" when a submenu is opened with an arrow key', async () => {
      const { user } = await render(<NestedMenu />);

      await user.click(screen.getByRole('button', { name: 'Open' }));
      const submenuTrigger = await screen.findByTestId('submenu-trigger');
      await user.keyboard('[ArrowDown]');
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(submenuTrigger).toHaveFocus();
      });

      await user.keyboard('[ArrowRight]');

      const submenuPopup = await screen.findByTestId('submenu-popup');
      expect(submenuPopup).toHaveAttribute('data-instant', 'click');
    });

    it('is "dismiss" when a submenu is closed with an arrow key', async () => {
      const { user } = await render(<NestedMenu keepSubmenuMounted />);

      await user.click(screen.getByRole('button', { name: 'Open' }));
      const submenuTrigger = await screen.findByTestId('submenu-trigger');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });
      await user.keyboard('[ArrowDown]');
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(submenuTrigger).toHaveFocus();
      });

      // Open with Enter so the starting instant value differs from the close value.
      await user.keyboard('[Enter]');
      const submenuPopup = screen.getByTestId('submenu-popup');
      await waitFor(() => {
        expect(submenuPopup).toHaveAttribute('data-open');
      });
      expect(submenuPopup).toHaveAttribute('data-instant', 'click');
      // Focus moves into the submenu on a later frame, and only its items handle the key.
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Sub item' })).toHaveFocus();
      });

      await user.keyboard('[ArrowLeft]');

      await waitFor(() => {
        expect(submenuPopup).toHaveAttribute('data-closed');
      });
      expect(submenuPopup).toHaveAttribute('data-instant', 'dismiss');
    });
  });
});
