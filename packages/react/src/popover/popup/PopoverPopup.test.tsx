import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { Toolbar } from '@base-ui/react/toolbar';
import { act, fireEvent, flushMicrotasks, screen, waitFor, within } from '@mui/internal-test-utils';
import userEvent from '@testing-library/user-event';
import { platform } from '@base-ui/utils/platform';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  popupFocusConformanceTests,
} from '#test-utils';
import { nestedPopupKeyTests } from '../../../test/nestedPopupKeyTests';
import { ClosePartContext } from '../utils/closePart';
import { dialogPopupKeyTests } from '../../../test/dialogPopupKeyTests';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

// Closes the popover like `<Popover.Close>`, but doesn't count as one, as a custom close button
// wouldn't.
function UnregisteredClose(props: Popover.Close.Props) {
  return (
    <ClosePartContext.Provider value={undefined}>
      <Popover.Close {...props} />
    </ClosePartContext.Provider>
  );
}

describe('<Popover.Popup />', () => {
  const { render, clock } = createRenderer();

  dialogPopupKeyTests(Popover, render);

  nestedPopupKeyTests(
    ({ children, open, container }) => (
      <Popover.Root open={open}>
        <Popover.Portal container={container}>
          <Popover.Positioner>
            <Popover.Popup>{children}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
    render,
  );

  it('allows focus on the parent popup itself but dismisses the child on focus in another parent field', async () => {
    const { user } = await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Parent trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup data-testid="parent">
              <input aria-label="Parent field" />
              <Popover.Root>
                <Popover.Trigger>More</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup initialFocus={false}>
                      <input aria-label="Child field" />
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const parent = screen.getByTestId('parent');
    const sibling = screen.getByLabelText('Parent field');
    const more = screen.getByText('More');
    await act(async () => more.focus());
    await user.keyboard('{Enter}');
    const child = await screen.findByLabelText('Child field');
    expect(more).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Parent field' })).toBe(sibling);

    await act(async () => parent.focus());
    expect(parent).toHaveFocus();
    expect(child).toBeVisible();

    await act(async () => more.focus());
    expect(more).toHaveFocus();
    await act(async () => sibling.focus());
    await waitFor(() => expect(screen.queryByLabelText('Child field')).toBe(null));
    expect(sibling).toHaveFocus();
    expect(parent).toBeVisible();
  });

  it('restores trigger focus on Escape after an earlier Tab moved focus outside', async () => {
    const { user } = await render(
      <React.Fragment>
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup>
                <input aria-label="Inside" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <input aria-label="Outside" />
      </React.Fragment>,
    );

    const trigger = screen.getByText('Open');
    await user.click(trigger);
    const inside = screen.getByLabelText('Inside');
    await waitFor(() => expect(inside).toHaveFocus());
    const outside = screen.getByLabelText('Outside');
    await user.keyboard('{Tab}');
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
    expect(outside).toHaveFocus();

    await user.click(trigger);
    await waitFor(() => expect(inside).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  // The Linux WebKit build used in CI scrolls despite `preventScroll`. WebKit on macOS doesn't.
  it.skipIf(isJSDOM || platform.engine.webkit)(
    'focuses a popup with no tabbable children without scrolling its container',
    async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <div data-testid="scroller" style={{ height: 60, overflow: 'auto' }}>
                <div style={{ height: 300 }} />
                <Popover.Popup>Details</Popover.Popup>
              </div>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByText('Open'));
      const popup = await screen.findByText('Details');
      const scroller = screen.getByTestId('scroller');
      await waitFor(() => expect(popup).toHaveFocus());
      expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
      expect(scroller.scrollTop).toBe(0);
    },
  );

  describeConformance(<Popover.Popup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Popover.Root open>
          <Popover.Trigger>Trigger</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>{node}</Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <Popover.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Popover.Popup />)).rejects.toThrow(
        'PopoverRootContext is missing. Popover parts must be placed within <Popover.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('throws a descriptive error when rendered outside <Popover.Positioner>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Popover.Root open>
            <Popover.Portal>
              <Popover.Popup />
            </Popover.Portal>
          </Popover.Root>,
        ),
      ).rejects.toThrow(
        'PopoverPositionerContext is missing. PopoverPositioner parts must be placed within <Popover.Positioner>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('should render the children', async () => {
    await render(
      <Popover.Root open>
        <Popover.Trigger>Trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    expect(screen.getByText('Content')).not.toBe(null);
  });

  describe('prop: id', () => {
    it('keeps the generated id when undefined', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup id={undefined} />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      const popup = await screen.findByRole('dialog');
      expect(popup.id).not.toBe('');
      expect(trigger).toHaveAttribute('aria-controls', popup.id);
    });
  });

  describe.each([
    { name: 'non-modal', modal: false, focusTrap: false, closePart: true },
    { name: 'modal', modal: true, focusTrap: true, closePart: true },
    { name: 'modal="trap-focus"', modal: 'trap-focus', focusTrap: true, closePart: true },
    // Focus is trapped only once a `<Popover.Close>` is rendered inside the popup.
    { name: 'modal without a close part', modal: true, focusTrap: false, closePart: false },
  ] as const)('$name', ({ modal, focusTrap, closePart }) => {
    popupFocusConformanceTests({
      render,
      focusTrap,
      restoreFocus: 'popup',
      // The current trigger defers screen reader focus by one frame.
      immediateScreenReaderFocus: false,
      createComponent: ({ children, open, onOpenChange, keepMounted, ...focusProps }) => (
        <Popover.Root open={open} onOpenChange={onOpenChange} modal={modal}>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal keepMounted={keepMounted}>
            <Popover.Positioner>
              <Popover.Popup {...focusProps}>
                {children}
                {closePart ? (
                  <Popover.Close>Close</Popover.Close>
                ) : (
                  <UnregisteredClose>Close</UnregisteredClose>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
    });
  });

  describe('focus return', () => {
    it('shows the focus ring of the trigger after a keyboard close when a keepMounted popup reopens before focus returns', async () => {
      function App() {
        const [open, setOpen] = React.useState(false);
        const [reopenOnClose, setReopenOnClose] = React.useState(false);

        React.useLayoutEffect(() => {
          if (!open && reopenOnClose) {
            setReopenOnClose(false);
            setOpen(true);
          }
        }, [open, reopenOnClose]);

        return (
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal keepMounted>
              <Popover.Positioner>
                <Popover.Popup>
                  <button onClick={() => setReopenOnClose(true)}>Reopen on close</button>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);
      const reopen = await screen.findByRole('button', { name: 'Reopen on close' });
      await waitFor(() => {
        expect(reopen).toHaveFocus();
      });
      fireEvent.click(reopen);
      const focusSpy = vi.spyOn(trigger, 'focus');

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(focusSpy).toHaveBeenCalledTimes(1);
      });
      expect(focusSpy.mock.lastCall?.[0]?.focusVisible).toBe(true);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });
  });

  describe('prop: tabIndex', () => {
    it('keeps a tabIndex set on the popup', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup" tabIndex={0}>
                <button>Inside</button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByText('Open'));
      await waitFor(() => {
        expect(screen.getByText('Inside')).toHaveFocus();
      });

      expect(screen.getByTestId('popup')).toHaveAttribute('tabindex', '0');
    });

    it.each([
      { name: 'in the Tab order while nothing inside it is tabbable', tabbable: false },
      { name: 'out of the Tab order while something inside it is tabbable', tabbable: true },
    ])('keeps a popup without a tabIndex $name', async ({ tabbable }) => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup" tabIndex={undefined} initialFocus={false}>
                {tabbable ? <button>Inside</button> : 'Text'}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByText('Open');
      await user.click(trigger);
      const popup = await screen.findByTestId('popup');
      expect(trigger).toHaveFocus();

      expect(popup).toHaveAttribute('tabindex', tabbable ? '-1' : '0');
      await user.tab();
      expect(tabbable ? screen.getByText('Inside') : popup).toHaveFocus();
    });

    it.each([{ tabbable: false }, { tabbable: true }])(
      'does not rewrite an unchanged tabindex when focus leaves the trigger with tabbable=$tabbable',
      async ({ tabbable }) => {
        const { user } = await render(
          <Popover.Root>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup" tabIndex={undefined} initialFocus={false}>
                  {tabbable ? <button>Inside</button> : 'Text'}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>,
        );

        const trigger = screen.getByText('Open');
        await user.click(trigger);
        const popup = await screen.findByTestId('popup');
        expect(trigger).toHaveFocus();
        expect(popup).toHaveAttribute('tabindex', tabbable ? '-1' : '0');

        const onWrite = vi.fn();
        const observer = new MutationObserver(onWrite);
        observer.observe(popup, { attributeFilter: ['tabindex', 'data-tabindex'] });

        await act(async () => trigger.blur());
        await flushMicrotasks();
        observer.disconnect();

        expect(onWrite).not.toHaveBeenCalled();
      },
    );

    it('does not add a tabIndex when the role is not a dialog', async () => {
      await render(
        <Popover.Root defaultOpen>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup role="listbox" tabIndex={undefined} />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      expect(screen.getByRole('listbox')).not.toHaveAttribute('tabindex');
    });

    it('takes a popup without a tabIndex out of the Tab order once something inside it became tabbable', async () => {
      function App({ tabbable }: { tabbable: boolean }) {
        return (
          <Popover.Root>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup" tabIndex={undefined} initialFocus={false}>
                  {tabbable ? <button>Inside</button> : 'Text'}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { user, rerender } = await render(<App tabbable={false} />);
      const trigger = screen.getByText('Open');

      await user.click(trigger);
      const popup = await screen.findByTestId('popup');
      expect(popup).toHaveAttribute('tabindex', '0');

      await rerender(<App tabbable />);

      // The next time focus leaves the trigger.
      await act(async () => trigger.blur());
      await flushMicrotasks();
      expect(popup).toHaveAttribute('tabindex', '-1');

      // Its content leaves the Tab order while focus is on the trigger, but is still tabbable.
      await act(async () => screen.getByText('Inside').focus());
      await act(async () => trigger.focus());
      expect(screen.getByText('Inside')).toHaveAttribute('tabindex', '-1');

      await act(async () => trigger.blur());
      await flushMicrotasks();
      expect(popup).toHaveAttribute('tabindex', '-1');
    });
  });

  describe('Tab order', () => {
    it('continues past a popup with nothing tabbable when tabbing from its trigger', async () => {
      const { user } = await render(
        <div>
          <Popover.Root>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup">Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button>After</button>
        </div>,
      );
      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });
      await act(async () => trigger.focus());
      expect(screen.getByTestId('popup')).toBeInTheDocument();

      await user.tab();

      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      expect(screen.queryByTestId('popup')).toBe(null);
    });

    it('skips the content of a closed keepMounted popup', async () => {
      function App() {
        const container = React.useRef<HTMLDivElement>(null);
        return (
          <div>
            <Popover.Root>
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Portal keepMounted container={container}>
                <Popover.Positioner>
                  <Popover.Popup>
                    <button>Inside</button>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            {/* Puts the popup between the trigger and the next element in DOM order. */}
            <div ref={container} />
            <button>After</button>
          </div>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByText('Open');

      await act(async () => trigger.focus());
      await user.tab();
      expect(screen.getByText('After')).toHaveFocus();

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByText('Inside')).toHaveFocus();
      });
      // Tabbing out of a non-modal popover closes it.
      await user.tab();
      expect(screen.getByText('After')).toHaveFocus();
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
      });

      await user.tab({ shift: true });
      expect(trigger).toHaveFocus();
    });

    describe.skipIf(!isJSDOM)('inside an iframe', () => {
      it.each([
        {
          name: 'moves focus from the end of the popup to the element after the trigger on Tab',
          keys: '[Tab][Tab]',
          to: 'After',
        },
        {
          name: 'moves focus from the start of the popup back to the trigger on Shift+Tab',
          keys: '{Shift>}[Tab]{/Shift}',
          to: 'Open',
        },
      ])('$name', async ({ keys, to }) => {
        const iframe = document.createElement('iframe');
        document.body.append(iframe);
        const iframeDocument = iframe.contentDocument!;
        const container = iframeDocument.createElement('div');
        iframeDocument.body.append(container);

        try {
          await render(
            <div>
              <a href="#">Before</a>
              <Popover.Root>
                <Popover.Trigger>Open</Popover.Trigger>
                <Popover.Portal container={container}>
                  <Popover.Positioner>
                    <Popover.Popup>
                      <a href="#">First</a>
                      <a href="#">Last</a>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
              <a href="#">After</a>
            </div>,
            { container },
          );
          const view = within(iframeDocument.body);
          // The renderer's `user` is bound to the top-level document.
          // eslint-disable-next-line base-ui-test/no-standalone-user-event-setup
          const user = userEvent.setup({ document: iframeDocument });

          await user.click(view.getByText('Open'));
          // `toHaveFocus` reads the focus of the top-level document.
          await waitFor(() => {
            expect(iframeDocument.activeElement).toBe(view.getByText('First'));
          });
          await user.keyboard(keys);

          expect(iframeDocument.activeElement).toBe(view.getByText(to));
        } finally {
          iframe.remove();
        }
      });
    });
  });

  it.skipIf(isJSDOM)('focuses the popup when the active element becomes display:none', async () => {
    function TestComponent() {
      const [hidden, setHidden] = React.useState(false);

      return (
        <Popover.Root open>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">
                <button
                  data-testid="hide-button"
                  style={{ display: hidden ? 'none' : undefined }}
                  onClick={() => setHidden(true)}
                >
                  Hide
                </button>
                <input />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    const { user } = await render(<TestComponent />);

    await waitFor(() => {
      expect(screen.getByTestId('hide-button')).toHaveFocus();
    });

    await user.click(screen.getByTestId('hide-button'));

    await waitFor(() => {
      expect(screen.getByTestId('popup')).toHaveFocus();
    });
  });

  describe('openOnHover: delay + click', () => {
    clock.withFakeTimers();

    it('returns focus to the trigger if opened by click before the hover delay completes', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={300}>
            Open
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByText('Open');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(100);

      fireEvent.click(trigger);
      await flushMicrotasks();

      expect(screen.getByText('Close')).not.toBe(null);

      clock.tick(1000);
      await flushMicrotasks();

      fireEvent.click(screen.getByText('Close'));
      await flushMicrotasks();

      expect(trigger).toHaveFocus();
    });
  });

  describe('inside a toolbar', () => {
    function ToolbarPopover({
      children,
      portalInsideToolbar = false,
    }: {
      children: React.ReactNode;
      portalInsideToolbar?: boolean;
    }) {
      const containerRef = React.useRef<HTMLDivElement>(null);
      return (
        <Toolbar.Root>
          <Toolbar.Button>First</Toolbar.Button>
          <Popover.Root>
            <Toolbar.Button render={<Popover.Trigger />}>Open</Toolbar.Button>
            <Popover.Portal container={portalInsideToolbar ? containerRef : undefined}>
              <Popover.Positioner>
                <Popover.Popup>{children}</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Toolbar.Button>Last</Toolbar.Button>
          <div ref={containerRef} />
        </Toolbar.Root>
      );
    }

    // The popup still bubbles React events up to `Toolbar.Root`, whose composite handler would
    // move the roving highlight and pull focus out of the open popup. A portal container inside
    // the toolbar also puts the popup in its DOM.
    it.each([
      { name: 'portaled outside the toolbar', portalInsideToolbar: false },
      { name: 'portaled inside the toolbar', portalInsideToolbar: true },
    ])(
      'does not relay composite keys from the popup to the toolbar when $name',
      async ({ portalInsideToolbar }) => {
        const { user } = await render(
          <ToolbarPopover portalInsideToolbar={portalInsideToolbar}>
            <button type="button">Inside</button>
          </ToolbarPopover>,
        );

        // The toolbar itself still navigates with the same key, so a passing assertion below can't
        // come from an inert toolbar.
        await user.keyboard('[Tab]');
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
        await user.keyboard('[ArrowRight]');
        const trigger = screen.getByRole('button', { name: 'Open' });
        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });

        await user.keyboard('[Enter]');
        const insideButton = screen.getByRole('button', { name: 'Inside' });
        await waitFor(() => {
          expect(insideButton).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await flushMicrotasks();

        expect(insideButton).toHaveFocus();
        expect(screen.getByRole('button', { name: 'Last' })).not.toHaveFocus();
      },
    );

    // Shielding the toolbar must not disable the keys inside the popup: only propagation is
    // stopped, so native caret movement in popup content keeps working.
    it('keeps composite keys working inside the popup content', async () => {
      const { user } = await render(
        <ToolbarPopover>
          <input defaultValue="ab" />
        </ToolbarPopover>,
      );

      await user.click(screen.getByRole('button', { name: 'Open' }));

      const input = screen.getByRole('textbox') as HTMLInputElement;
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await act(async () => {
        input.setSelectionRange(0, 0);
      });
      await user.keyboard('[ArrowRight]');

      expect(input.selectionStart).toBe(1);
      expect(screen.getByRole('button', { name: 'Last' })).not.toHaveFocus();
    });
  });
});
