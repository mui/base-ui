import * as React from 'react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, ignoreActWarnings, screen, waitFor } from '@mui/internal-test-utils';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { createRenderer, isJSDOM } from '#test-utils';

describe.skipIf(isJSDOM)('useTriggerFocusGuards', () => {
  const { render } = createRenderer();

  // Native Tab runs a microtask checkpoint between the trigger's blur and the guard's focus,
  // which `@testing-library`'s synthetic events skip.
  let user: Awaited<typeof import('vitest/browser')>['userEvent'];
  beforeAll(async () => {
    ({ userEvent: user } = await import('vitest/browser'));
  });

  beforeEach(() => {
    ignoreActWarnings();
    // The guards outlive `open` by a microtask only while exit animations run.
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
  });

  describe.each([
    { name: 'Popover', Component: Popover },
    { name: 'Menu', Component: Menu },
  ])('$name', ({ name, Component }) => {
    function TestPopup(props: {
      tabIndex?: number;
      open?: boolean;
      onOpenChange?: (open: boolean) => void;
      className?: string;
      finalFocus?: Popover.Popup.Props['finalFocus'];
    }) {
      return (
        <Component.Root modal={false} open={props.open} onOpenChange={props.onOpenChange}>
          <Component.Trigger tabIndex={props.tabIndex}>Toggle</Component.Trigger>
          <Component.Portal>
            <Component.Positioner>
              <Component.Popup
                className={props.className}
                data-testid="popup"
                finalFocus={props.finalFocus}
              >
                {name === 'Menu' ? (
                  <Menu.Item data-testid="inside">Inside</Menu.Item>
                ) : (
                  <button data-testid="inside">Inside</button>
                )}
              </Component.Popup>
            </Component.Positioner>
          </Component.Portal>
        </Component.Root>
      );
    }

    async function openPopup() {
      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await user.click(trigger);
      // Menu moves focus to the popup itself; Popover moves it to the first tabbable inside.
      await waitFor(() => {
        expect(screen.getByTestId(name === 'Popover' ? 'inside' : 'popup')).toHaveFocus();
      });
      return trigger;
    }

    it('moves focus after the trigger when tabbing forward from the popup during its exit animation', async () => {
      await render(
        <div>
          <style>{`
            .popup[data-ending-style] { animation: fade-out 200ms forwards; }
            @keyframes fade-out { to { opacity: 0; } }
          `}</style>
          <TestPopup className="popup" />
          <button data-testid="after">After</button>
        </div>,
      );

      await openPopup();
      const inside = screen.getByTestId('inside');
      await act(async () => inside.focus());
      await user.keyboard('{Escape}');

      expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
      expect(inside).toHaveFocus();

      await user.tab();

      const after = screen.getByTestId('after');
      expect(after).toHaveFocus();
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
      expect(after).toHaveFocus();
    });

    describe.each(['forward', 'backward'] as const)('tabbing %s', (direction) => {
      /** Puts focus on the element the upcoming Tab should leave from. */
      async function focusTabOrigin(trigger: HTMLElement) {
        await act(async () =>
          (direction === 'backward' ? trigger : screen.getByTestId('inside')).focus(),
        );
      }

      it.each([
        ['ref', 0],
        ['function', 0],
        ['ref', -1],
        ['function', -1],
      ] as const)(
        'preserves the tab destination after the exit transition with finalFocus as a %s and trigger tabIndex=%s',
        async (finalFocusType, tabIndex) => {
          const finalFocusRef = React.createRef<HTMLButtonElement>();

          await render(
            <div>
              <style>{`
                .popup { transition: opacity 200ms; }
                .popup[data-ending-style] { opacity: 0; }
              `}</style>
              <button data-testid="before">Before</button>
              <TestPopup
                tabIndex={tabIndex}
                className="popup"
                finalFocus={finalFocusType === 'ref' ? finalFocusRef : () => true}
              />
              <button data-testid="after">After</button>
              <button ref={finalFocusRef}>Final focus</button>
            </div>,
          );

          const trigger = await openPopup();

          if (direction === 'backward' && name === 'Popover') {
            await user.tab({ shift: true });
          } else {
            // Menu closes on Shift+Tab from its content, so focus the trigger directly instead.
            await focusTabOrigin(trigger);
          }

          expect(direction === 'backward' ? trigger : screen.getByTestId('inside')).toHaveFocus();
          expect(trigger).toHaveAttribute('aria-expanded', 'true');

          await user.tab({ shift: direction === 'backward' });

          const destination = screen.getByTestId(direction === 'backward' ? 'before' : 'after');
          expect(destination).toHaveFocus();
          await waitFor(() => {
            expect(screen.queryByTestId('popup')).toBe(null);
          });
          expect(destination).toHaveFocus();
          expect(trigger).toHaveAttribute('tabindex', String(tabIndex));
        },
      );

      it.each(['disabled', 'tabIndex', 'hidden', 'removed', 'inserted', 'reordered'] as const)(
        'uses the current tab order when an adjacent control is %s during close',
        async (change) => {
          function Fixture() {
            const [open, setOpen] = React.useState(false);
            const target = (
              <button key="target" data-testid="target">
                Target
              </button>
            );
            const candidate = (
              <button
                key="candidate"
                disabled={change === 'disabled' && !open}
                tabIndex={change === 'tabIndex' && !open ? -1 : 0}
                hidden={change === 'hidden' && !open}
              >
                Candidate
              </button>
            );
            let controls: React.ReactNode[];
            if (change === 'inserted') {
              controls = [!open && target, candidate];
            } else if (change === 'reordered') {
              controls = open ? [candidate, target] : [target, candidate];
            } else {
              controls = [change === 'removed' && !open ? null : candidate, target];
            }

            return (
              <div>
                {direction === 'backward' && controls.reverse()}
                <TestPopup tabIndex={-1} open={open} onOpenChange={setOpen} />
                {direction === 'forward' && controls}
              </div>
            );
          }

          await render(<Fixture />);
          await focusTabOrigin(await openPopup());
          await user.tab({ shift: direction === 'backward' });

          expect(screen.getByTestId('target')).toHaveFocus();
          await waitFor(() => {
            expect(screen.queryByTestId('popup')).toBe(null);
          });
          expect(screen.getByTestId('target')).toHaveFocus();
        },
      );

      it('preserves the surrounding modal dialog focus trap', async () => {
        await render(
          <div>
            <button>Outside dialog</button>
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup style={{ position: 'relative' }}>
                  {direction === 'forward' && <button>Inside dialog</button>}
                  <TestPopup tabIndex={-1} />
                  {direction === 'backward' && <button>Inside dialog</button>}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>,
        );

        const destination = screen.getByRole('button', { name: 'Inside dialog' });
        await waitFor(() => {
          expect(destination).toHaveFocus();
        });

        await focusTabOrigin(await openPopup());
        await user.tab({ shift: direction === 'backward' });

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });
        await waitFor(() => {
          expect(destination).toHaveFocus();
        });
      });

      it.each([0, -1])(
        'returns focus to the trigger when no outside element is tabbable and trigger tabIndex=%s',
        async (tabIndex) => {
          await render(<TestPopup tabIndex={tabIndex} />);

          const trigger = await openPopup();
          await focusTabOrigin(trigger);

          await user.tab({ shift: direction === 'backward' });

          expect(trigger).toHaveFocus();
          await waitFor(() => {
            expect(screen.queryByTestId('popup')).toBe(null);
          });
          expect(trigger).toHaveFocus();
          expect(trigger).toHaveAttribute('tabindex', String(tabIndex));
        },
      );
    });
  });

  // These popups don't pass `previousFocusableElement`, so Shift+Tab out of them relies on the
  // portal's outside guards, which unmount on close while the popup is still animating out.
  it.each([
    {
      name: 'Select',
      renderPopup: () => (
        <Select.Root defaultValue="a">
          <Select.Trigger data-testid="trigger">Toggle</Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup className="popup" data-testid="popup">
                <Select.Item value="a" data-testid="inside">
                  a
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      ),
    },
    {
      name: 'Combobox',
      renderPopup: () => (
        <Combobox.Root items={['a']}>
          <Combobox.Trigger data-testid="trigger">Toggle</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup className="popup" data-testid="popup">
                <Combobox.Input data-testid="inside" />
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      ),
    },
    {
      name: 'Dialog',
      renderPopup: () => (
        <Dialog.Root modal={false}>
          <Dialog.Trigger data-testid="trigger">Toggle</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup className="popup" data-testid="popup">
              <button data-testid="inside">Inside</button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ),
    },
  ])(
    '$name: moves focus to the trigger when tabbing backward from the popup during its exit animation',
    async ({ renderPopup }) => {
      await render(
        <div>
          <style>{`
            .popup[data-ending-style] { animation: fade-out 200ms forwards; }
            @keyframes fade-out { to { opacity: 0; } }
          `}</style>
          <button data-testid="before">Before</button>
          {renderPopup()}
          <button data-testid="after">After</button>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());
      await user.keyboard('{Enter}');
      const inside = screen.getByTestId('inside');
      await waitFor(() => {
        expect(inside).toHaveFocus();
      });

      await user.keyboard('{Escape}');
      expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
      expect(inside).toHaveFocus();

      await user.tab({ shift: true });

      expect(trigger).toHaveFocus();
      // Select keeps its popup mounted (hidden) after closing.
      await waitFor(() => {
        expect(screen.queryByTestId('popup')?.hasAttribute('data-ending-style') ?? false).toBe(
          false,
        );
      });
      expect(trigger).toHaveFocus();
    },
  );
});
