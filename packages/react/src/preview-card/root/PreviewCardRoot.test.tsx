import {
  closingPopupConformanceTests,
  advanceReactClock,
  createRenderer,
  isJSDOM,
  popupConformanceTests,
  resetBrowserPointer,
  popupDismissConformanceTests,
} from '#test-utils';
import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { PreviewCard } from '@base-ui/react/preview-card';
import { act, fireEvent, screen, flushMicrotasks, waitFor } from '@mui/internal-test-utils';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import type { PopupTestConfig } from '#test-utils';
import { REASONS } from '../../internals/reasons';
import { CLOSE_DELAY, OPEN_DELAY } from '../utils/constants';

describe('<PreviewCard.Root />', () => {
  // Tests here leave the real pointer resting on a trigger, which the next render would put a
  // fresh trigger under, opening the card before the test interacts.
  beforeEach(resetBrowserPointer);

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render, clock } = createRenderer();

  it('closes when the trigger that replaced its own unmounts', async () => {
    function App(props: { trigger?: string }) {
      return (
        <PreviewCard.Root defaultOpen defaultTriggerId="a">
          {props.trigger && (
            <PreviewCard.Trigger key={props.trigger} id={props.trigger}>
              Trigger
            </PreviewCard.Trigger>
          )}
          <PreviewCard.Portal>
            <PreviewCard.Positioner>
              <PreviewCard.Popup data-testid="popup" />
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>
      );
    }
    const { setProps } = await render(<App trigger="a" />);
    await setProps({ trigger: 'b' });
    await flushMicrotasks();
    expect(screen.queryByTestId('popup')).not.toBe(null);

    await setProps({ trigger: undefined });

    await waitFor(() => {
      expect(screen.queryByTestId('popup')).toBe(null);
    });
  });

  it('keeps the payload while a controlled reopen moves to another trigger', async () => {
    const handle = PreviewCard.createHandle<string>();
    const payloads: Array<string | undefined> = [];
    let setState!: (state: { open: boolean; triggerId: string | null }) => void;

    function App() {
      const [state, setStateInternal] = React.useState<{ open: boolean; triggerId: string | null }>(
        {
          open: true,
          triggerId: 'first',
        },
      );
      setState = setStateInternal;
      return (
        <React.Fragment>
          <PreviewCard.Trigger handle={handle} id="first" payload="First">
            First
          </PreviewCard.Trigger>
          <PreviewCard.Trigger handle={handle} id="second" payload="Second">
            Second
          </PreviewCard.Trigger>
          <PreviewCard.Root handle={handle} open={state.open} triggerId={state.triggerId}>
            {({ payload }) => {
              payloads.push(payload);
              return (
                <PreviewCard.Portal>
                  <PreviewCard.Positioner>
                    <PreviewCard.Popup>{payload}</PreviewCard.Popup>
                  </PreviewCard.Positioner>
                </PreviewCard.Portal>
              );
            }}
          </PreviewCard.Root>
        </React.Fragment>
      );
    }

    await render(<App />);
    await act(async () => {
      setState({ open: false, triggerId: null });
    });

    payloads.length = 0;
    await act(async () => {
      setState({ open: true, triggerId: 'second' });
    });

    expect(payloads).not.toContain(undefined);
    expect(payloads.at(-1)).toBe('Second');
  });

  async function tick(ms: number) {
    await advanceReactClock(clock, ms);
  }

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <PreviewCard.Root {...props.root}>
        <PreviewCard.Trigger href="#" {...props.trigger}>
          Link
        </PreviewCard.Trigger>
        <PreviewCard.Portal {...props.portal}>
          <PreviewCard.Positioner {...props.positioner}>
            <PreviewCard.Popup {...props.popup}>Content</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    ),
    render,
    triggerMouseAction: 'hover',
  };

  popupConformanceTests(popupConfig);
  closingPopupConformanceTests({
    ...popupConfig,
    closing: { inert: 'positioner', returnFocus: false, focusGuards: false },
  });

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
  });

  describe('data-instant', () => {
    async function setupKeepMountedCard() {
      await render(
        <PreviewCard.Root>
          <PreviewCard.Trigger href="#" delay={0}>
            Link
          </PreviewCard.Trigger>
          <PreviewCard.Portal keepMounted>
            <PreviewCard.Positioner>
              <PreviewCard.Popup data-testid="popup">Content</PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );
      return screen.getByRole('link', { name: 'Link' });
    }

    it('is focus when the card opens from trigger focus', async () => {
      const trigger = await setupKeepMountedCard();
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');

      await act(async () => trigger.focus());

      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'focus');
    });

    it('is dismiss when Escape closes the card', async () => {
      const trigger = await setupKeepMountedCard();
      await act(async () => trigger.focus());
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });

      fireEvent.keyDown(trigger, { key: 'Escape' });

      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'dismiss');
    });
  });

  describe.for([
    { name: 'contained triggers', Component: ContainedTriggerPreviewCard },
    { name: 'detached triggers', Component: DetachedTriggerPreviewCard },
    { name: 'multiple detached triggers', Component: MultipleDetachedTriggersPreviewCard },
  ])('when using $name', ({ Component: TestPreviewCard }) => {
    describe('uncontrolled open', () => {
      clock.withFakeTimers();

      it('should open when the trigger is hovered', async () => {
        await render(<TestPreviewCard />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });

      it('should close when the trigger is unhovered', async () => {
        await render(<TestPreviewCard />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        fireEvent.mouseLeave(trigger);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);

        expect(screen.queryByText('Content')).toBe(null);
      });

      it('should open when the trigger is focused', async () => {
        if (!isJSDOM) {
          // Ignore due to `:focus-visible` being required in the browser.
          return;
        }

        await render(<TestPreviewCard />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        await act(async () => trigger.focus());

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });

      it('should close when the trigger is blurred', async () => {
        await render(<TestPreviewCard />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        await act(async () => trigger.focus());
        await tick(OPEN_DELAY);
        await flushMicrotasks();

        await act(async () => trigger.blur());
        await tick(CLOSE_DELAY);

        expect(screen.queryByText('Content')).toBe(null);
      });
    });

    describe('prop: onOpenChange', () => {
      clock.withFakeTimers();

      it('should call onOpenChange when the open state changes', async () => {
        const handleChange = vi.fn();

        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <TestPreviewCard
              rootProps={{
                open,
                onOpenChange: (nextOpen, details) => {
                  handleChange(nextOpen, details);
                  setOpen(nextOpen);
                },
              }}
            />
          );
        }

        await render(<App />);

        expect(screen.queryByText('Content')).toBe(null);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.mouseLeave(trigger);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);

        expect(screen.queryByText('Content')).toBe(null);
        expect(handleChange.mock.calls.length).toBe(2);
        expect(handleChange).toHaveBeenNthCalledWith(
          1,
          true,
          expect.objectContaining({ reason: REASONS.triggerHover, trigger }),
        );
        expect(handleChange).toHaveBeenNthCalledWith(
          2,
          false,
          expect.objectContaining({ reason: REASONS.triggerHover, trigger }),
        );
      });

      it('does not close after hovering out of a popup opened externally', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Show
              </button>
              <TestPreviewCard rootProps={{ open, onOpenChange: setOpen }} />
            </React.Fragment>
          );
        }

        await render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(screen.queryByText('Content')).not.toBe(null);

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);

        await flushMicrotasks();

        expect(screen.queryByText('Content')).not.toBe(null);
      });

      it('closes after hovering out of a popup opened by its trigger', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return <TestPreviewCard rootProps={{ open, onOpenChange: setOpen }} />;
        }

        await render(<App />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);
        await flushMicrotasks();

        expect(screen.queryByText('Content')).not.toBe(null);

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);
        await flushMicrotasks();

        expect(screen.queryByText('Content')).toBe(null);
      });

      it('does not call onOpenChange again when the trigger is re-hovered while open', async () => {
        const handleChange = vi.fn();

        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <TestPreviewCard
              rootProps={{
                open,
                onOpenChange: (nextOpen) => {
                  handleChange(nextOpen);
                  setOpen(nextOpen);
                },
              }}
            />
          );
        }

        await render(<App />);

        expect(screen.queryByText('Content')).toBe(null);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
        expect(handleChange).toHaveBeenCalledTimes(1);

        // Leave and re-enter before the close delay runs out: the card stays open.
        fireEvent.mouseLeave(trigger);
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);
        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
        expect(handleChange).toHaveBeenCalledExactlyOnceWith(true);
      });
    });

    describe('prop: defaultOpen', () => {
      clock.withFakeTimers();

      it('closes when the trigger is unhovered after opening by default', async () => {
        await render(
          <TestPreviewCard
            rootProps={{
              defaultOpen: true,
            }}
          />,
        );

        expect(screen.getByText('Content')).not.toBe(null);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseLeave(trigger);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);

        expect(screen.queryByText('Content')).toBe(null);
      });

      it('does not close after hovering out of a popup opened without trigger hover', async () => {
        await render(
          <TestPreviewCard
            rootProps={{
              defaultOpen: true,
            }}
          />,
        );

        expect(screen.getByText('Content')).not.toBe(null);

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        await flushMicrotasks();

        await tick(CLOSE_DELAY);
        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });
    });

    describe('prop: delay', () => {
      clock.withFakeTimers();

      it('does not open after the delay once closed imperatively', async () => {
        const actionsRef = React.createRef<PreviewCard.Root.Actions>();
        await render(<TestPreviewCard rootProps={{ actionsRef }} triggerProps={{ delay: 100 }} />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await act(async () => actionsRef.current!.close());

        await tick(100);

        expect(screen.queryByText('Content')).toBe(null);
      });

      it('opens after a fixed delay even if the pointer moves across the trigger', async () => {
        await render(<TestPreviewCard triggerProps={{ delay: 100 }} />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger, { clientX: 10 });
        await tick(60);
        fireEvent.mouseMove(trigger, { clientX: 30, movementX: 20 });
        await tick(39);
        expect(screen.queryByText('Content')).toBe(null);

        await tick(1);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });
    });

    describe('prop: closeDelay', () => {
      clock.withFakeTimers();

      it('should close after delay', async () => {
        await render(<TestPreviewCard triggerProps={{ closeDelay: 100 }} />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.mouseLeave(trigger);

        expect(screen.getByText('Content')).not.toBe(null);

        await tick(100);

        expect(screen.queryByText('Content')).toBe(null);
      });
    });

    describe('dismissal', () => {
      clock.withFakeTimers();

      it('reopens on hover after Escape closes it', async () => {
        await render(<TestPreviewCard triggerProps={{ delay: 100 }} />);

        const trigger = screen.getByRole('link', { name: 'Link' });

        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(100);
        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.keyDown(document.body, { key: 'Escape' });
        await flushMicrotasks();

        expect(screen.queryByText('Content')).toBe(null);

        // Re-enter with mouse events only. A fresh pointerenter can be missed
        // after the click-driven close, but hover should still work.
        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await tick(100);
        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });
    });

    describe.skipIf(!isJSDOM)('prop: actionsRef', () => {
      it('unmounts the preview card when the `unmount` method is called', async () => {
        const actionsRef = {
          current: {
            unmount: vi.fn(),
            close: vi.fn(),
          },
        };

        const { user } = await render(
          <TestPreviewCard
            rootProps={{
              actionsRef,
              onOpenChange: (open, details) => {
                details.preventUnmountOnClose();
              },
            }}
            triggerProps={{
              delay: 0,
              closeDelay: 0,
            }}
          />,
        );

        const trigger = screen.getByRole('link', { name: 'Link' });
        await user.hover(trigger);

        await waitFor(() => {
          expect(screen.queryByTestId('positioner')).not.toBe(null);
        });

        await user.unhover(trigger);

        await waitFor(() => {
          expect(screen.queryByTestId('positioner')).not.toBe(null);
        });

        await act(async () => actionsRef.current.unmount());

        await waitFor(() => {
          expect(screen.queryByTestId('positioner')).toBe(null);
        });
      });

      it('closes the preview card when the `close` method is called', async () => {
        const onOpenChange = vi.fn();
        const actionsRef = React.createRef<PreviewCard.Root.Actions>();

        const { user } = await render(
          <TestPreviewCard rootProps={{ actionsRef, onOpenChange }} triggerProps={{ delay: 0 }} />,
        );

        const trigger = screen.getByRole('link', { name: 'Link' });
        await user.hover(trigger);

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).not.toBe(null);
        });

        await act(async () => actionsRef.current?.close());

        await waitFor(() => {
          expect(screen.queryByTestId('positioner')).toBe(null);
        });

        expect(trigger).not.toHaveAttribute('data-popup-open');
        expect(onOpenChange).toHaveBeenLastCalledWith(
          false,
          expect.objectContaining({ reason: REASONS.imperativeAction }),
        );
      });
    });
  });

  describe('nested preview card interactions', () => {
    it('keeps the parent preview card open when clicking nested trigger', async () => {
      function Test() {
        return (
          <PreviewCard.Root defaultOpen>
            <PreviewCard.Trigger href="#">Parent</PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCard.Positioner>
                <PreviewCard.Popup data-testid="parent-popup">
                  <PreviewCard.Root>
                    <PreviewCard.Trigger href="#">Child</PreviewCard.Trigger>
                    <PreviewCard.Portal>
                      <PreviewCard.Positioner>
                        <PreviewCard.Popup data-testid="child-popup">
                          Child content
                        </PreviewCard.Popup>
                      </PreviewCard.Positioner>
                    </PreviewCard.Portal>
                  </PreviewCard.Root>
                </PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
        );
      }

      await render(<Test />);

      expect(screen.queryByTestId('parent-popup')).not.toBe(null);

      const childTrigger = screen.getByRole('link', { name: 'Child' });

      fireEvent.click(childTrigger);

      await flushMicrotasks();

      // Parent popup should still be open after clicking the child trigger
      expect(screen.queryByTestId('parent-popup')).not.toBe(null);
    });

    it('keeps the parent preview card open when press starts in nested popup and ends outside', async () => {
      function Test() {
        return (
          <div>
            <button type="button" data-testid="outside">
              Outside
            </button>

            <PreviewCard.Root defaultOpen>
              <PreviewCard.Trigger href="#">Parent</PreviewCard.Trigger>
              <PreviewCard.Portal>
                <PreviewCard.Positioner>
                  <PreviewCard.Popup data-testid="parent-popup">
                    <PreviewCard.Root defaultOpen>
                      <PreviewCard.Trigger href="#">Child</PreviewCard.Trigger>
                      <PreviewCard.Portal>
                        <PreviewCard.Positioner>
                          <PreviewCard.Popup data-testid="child-popup">
                            Child content
                          </PreviewCard.Popup>
                        </PreviewCard.Positioner>
                      </PreviewCard.Portal>
                    </PreviewCard.Root>
                  </PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            </PreviewCard.Root>
          </div>
        );
      }

      await render(<Test />);

      expect(screen.queryByTestId('parent-popup')).not.toBe(null);
      expect(screen.queryByTestId('child-popup')).not.toBe(null);

      const childPopup = screen.getByTestId('child-popup');
      const outside = screen.getByTestId('outside');

      fireEvent.pointerDown(childPopup, { pointerType: 'mouse', button: 0 });
      fireEvent.click(outside);

      await waitFor(() => {
        expect(screen.queryByTestId('parent-popup')).not.toBe(null);
      });
      expect(screen.queryByTestId('child-popup')).not.toBe(null);
    });

    it('keeps the parent preview card open when hovering nested trigger', async () => {
      function Test() {
        return (
          <PreviewCard.Root defaultOpen>
            <PreviewCard.Trigger href="#">Parent</PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCard.Positioner data-testid="parent-positioner">
                <PreviewCard.Popup data-testid="parent-popup">
                  <div>Parent content</div>
                  <PreviewCard.Root>
                    <PreviewCard.Trigger href="#" data-testid="child-trigger">
                      Child
                    </PreviewCard.Trigger>
                    <PreviewCard.Portal>
                      <PreviewCard.Positioner>
                        <PreviewCard.Popup data-testid="child-popup">
                          Child content
                        </PreviewCard.Popup>
                      </PreviewCard.Positioner>
                    </PreviewCard.Portal>
                  </PreviewCard.Root>
                </PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
        );
      }

      await render(<Test />);

      expect(screen.queryByTestId('parent-popup')).not.toBe(null);

      const childTrigger = screen.getByTestId('child-trigger');

      // Simulate hovering from parent content to child trigger
      fireEvent.pointerDown(childTrigger, { pointerType: 'mouse' });
      fireEvent.mouseEnter(childTrigger);
      fireEvent.mouseMove(childTrigger);

      await flushMicrotasks();

      // Parent popup should still be open after hovering the child trigger
      expect(screen.queryByTestId('parent-popup')).not.toBe(null);
    });

    describe('race condition between close timers and hover-open logic', () => {
      clock.withFakeTimers();

      it('keeps the parent open and re-opens the child when re-entering after partial close', async () => {
        function Test() {
          return (
            <PreviewCard.Root defaultOpen>
              <PreviewCard.Trigger href="#" data-testid="parent-trigger">
                Parent
              </PreviewCard.Trigger>
              <PreviewCard.Portal>
                <PreviewCard.Positioner>
                  <PreviewCard.Popup data-testid="parent-popup">
                    <div>Parent content</div>
                    <PreviewCard.Root>
                      <PreviewCard.Trigger href="#" data-testid="child-trigger">
                        Child
                      </PreviewCard.Trigger>
                      <PreviewCard.Portal>
                        <PreviewCard.Positioner>
                          <PreviewCard.Popup data-testid="child-popup">
                            Child content
                          </PreviewCard.Popup>
                        </PreviewCard.Positioner>
                      </PreviewCard.Portal>
                    </PreviewCard.Root>
                  </PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            </PreviewCard.Root>
          );
        }

        await render(<Test />);

        // Events must be triggered on positioner elements (parent of popup)
        const parentPopup = screen.getByTestId('parent-popup').parentElement!;
        const childTrigger = screen.getByTestId('child-trigger');

        fireEvent.mouseEnter(childTrigger);
        fireEvent.mouseMove(childTrigger);

        await tick(OPEN_DELAY);
        await flushMicrotasks();

        let childPopup = screen.getByTestId('child-popup').parentElement!;

        // Step 3: Move mouse outside all previews
        fireEvent.mouseLeave(childPopup);
        fireEvent.mouseLeave(parentPopup);
        fireEvent.mouseMove(document.body);

        // Advance partway through close delay but not all the way
        await tick(CLOSE_DELAY / 2);
        await flushMicrotasks();

        // Step 4: Re-enter parent popup before it closes
        fireEvent.mouseEnter(parentPopup);

        // Let the child's close delay finish — child closes
        await tick(CLOSE_DELAY);
        await flushMicrotasks();

        // Parent should still be open
        expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        expect(screen.queryByTestId('child-popup')).toBe(null);

        // Step 5: Hover child trigger again to re-open child
        fireEvent.mouseEnter(childTrigger);
        fireEvent.mouseMove(childTrigger);

        await tick(OPEN_DELAY);
        await flushMicrotasks();

        // Parent and child should be open
        expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        childPopup = screen.getByTestId('child-popup').parentElement!;

        fireEvent.mouseLeave(childTrigger, { relatedTarget: childPopup });
        fireEvent.mouseLeave(parentPopup, { relatedTarget: childPopup });
        fireEvent.mouseEnter(childPopup);

        await tick(CLOSE_DELAY);

        expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        expect(screen.queryByTestId('child-popup')).not.toBe(null);
      });
    });

    describe('synchronized closing', () => {
      clock.withFakeTimers();

      it('parent popup closes as soon as the child popup closes', async () => {
        function Test() {
          return (
            <PreviewCard.Root>
              <PreviewCard.Trigger href="#" data-testid="parent-trigger">
                Parent
              </PreviewCard.Trigger>
              <PreviewCard.Portal>
                <PreviewCard.Positioner>
                  <PreviewCard.Popup data-testid="parent-popup">
                    <div>Parent content</div>
                    <PreviewCard.Root>
                      <PreviewCard.Trigger href="#" data-testid="child-trigger">
                        Child
                      </PreviewCard.Trigger>
                      <PreviewCard.Portal>
                        <PreviewCard.Positioner>
                          <PreviewCard.Popup data-testid="child-popup">
                            Child content
                          </PreviewCard.Popup>
                        </PreviewCard.Positioner>
                      </PreviewCard.Portal>
                    </PreviewCard.Root>
                  </PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            </PreviewCard.Root>
          );
        }

        await render(<Test />);

        const parentTrigger = screen.getByTestId('parent-trigger');
        fireEvent.mouseEnter(parentTrigger);
        await tick(OPEN_DELAY);

        // Events must be triggered on positioner elements (parent of popup)
        const parentPopup = screen.getByTestId('parent-popup').parentElement!;
        const childTrigger = screen.getByTestId('child-trigger');

        fireEvent.mouseLeave(parentTrigger, { relatedTarget: parentPopup });
        fireEvent.mouseEnter(parentPopup);
        fireEvent.mouseEnter(childTrigger);
        await tick(OPEN_DELAY);

        const childPopup = screen.getByTestId('child-popup').parentElement!;

        fireEvent.mouseLeave(childTrigger, { relatedTarget: childPopup });
        fireEvent.mouseLeave(parentPopup, { relatedTarget: childPopup });
        fireEvent.mouseEnter(childPopup);
        fireEvent.mouseLeave(childPopup);
        fireEvent.mouseMove(document.body);

        await tick(CLOSE_DELAY + 10);
        await flushMicrotasks();

        expect(screen.queryByTestId('child-popup')).toBe(null);
        expect(screen.queryByTestId('parent-popup')).toBe(null);
      });
    });
  });

  describe('close requests', () => {
    it('reports the active trigger for an Escape close', async () => {
      const onOpenChange = vi.fn();
      const { user } = await render(
        <PreviewCard.Root defaultOpen onOpenChange={onOpenChange}>
          <PreviewCard.Trigger href="#">Trigger</PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner>
              <PreviewCard.Popup>Content</PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );
      expect(screen.queryByText('Content')).not.toBe(null);

      await user.keyboard('[Escape]');

      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls[0][1].reason).toBe(REASONS.escapeKey);
      expect(onOpenChange.mock.calls[0][1].trigger).toBe(screen.getByText('Trigger'));
    });
  });

  describe('popup tree membership', () => {
    function hoverInto(trigger: HTMLElement, positioner: HTMLElement) {
      fireEvent.mouseLeave(trigger, { relatedTarget: positioner });
      fireEvent.mouseEnter(positioner);
    }

    it('closes a nested preview card and its parent when the pointer leaves both', async () => {
      await render(
        <PreviewCard.Root>
          <PreviewCard.Trigger href="#" delay={0} closeDelay={0}>
            Outer
          </PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner data-testid="outer-positioner">
              <PreviewCard.Popup data-testid="outer">
                <PreviewCard.Root>
                  <PreviewCard.Trigger href="#" delay={0} closeDelay={0}>
                    Inner
                  </PreviewCard.Trigger>
                  <PreviewCard.Portal>
                    <PreviewCard.Positioner data-testid="inner-positioner">
                      <PreviewCard.Popup data-testid="inner">Inner content</PreviewCard.Popup>
                    </PreviewCard.Positioner>
                  </PreviewCard.Portal>
                </PreviewCard.Root>
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );

      const outerTrigger = screen.getByText('Outer');
      fireEvent.mouseEnter(outerTrigger);
      fireEvent.mouseMove(outerTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('outer')).not.toBe(null);
      });
      const outerPositioner = screen.getByTestId('outer-positioner');
      hoverInto(outerTrigger, outerPositioner);

      const innerTrigger = screen.getByText('Inner');
      fireEvent.mouseEnter(innerTrigger);
      fireEvent.mouseMove(innerTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('inner')).not.toBe(null);
      });
      const innerPositioner = screen.getByTestId('inner-positioner');
      fireEvent.mouseLeave(innerTrigger, { relatedTarget: innerPositioner });
      fireEvent.mouseLeave(outerPositioner, { relatedTarget: innerPositioner });
      fireEvent.mouseEnter(innerPositioner);
      await flushMicrotasks();

      // Moving into the nested card keeps its parent open.
      expect(screen.getByTestId('outer')).toBeVisible();
      expect(screen.getByTestId('inner')).toBeVisible();

      fireEvent.mouseLeave(innerPositioner, { relatedTarget: document.body });

      await waitFor(() => {
        expect(screen.queryByTestId('inner')).toBe(null);
      });
      await waitFor(() => {
        expect(screen.queryByTestId('outer')).toBe(null);
      });
    });

    it('closes on leave after a nested preview card closes once its portal unmounted while open', async () => {
      function App({ innerOpen, innerPortal }: { innerOpen: boolean; innerPortal: boolean }) {
        return (
          <PreviewCard.Root>
            <PreviewCard.Trigger href="#" delay={0} closeDelay={0}>
              Outer
            </PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCard.Positioner data-testid="outer-positioner">
                <PreviewCard.Popup data-testid="outer">
                  <PreviewCard.Root open={innerOpen}>
                    <PreviewCard.Trigger href="#">Inner</PreviewCard.Trigger>
                    {innerPortal && (
                      <PreviewCard.Portal>
                        <PreviewCard.Positioner>
                          <PreviewCard.Popup data-testid="inner">Inner content</PreviewCard.Popup>
                        </PreviewCard.Positioner>
                      </PreviewCard.Portal>
                    )}
                  </PreviewCard.Root>
                </PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
        );
      }

      const { setProps } = await render(<App innerOpen={false} innerPortal />);

      const outerTrigger = screen.getByText('Outer');
      fireEvent.mouseEnter(outerTrigger);
      fireEvent.mouseMove(outerTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('outer')).not.toBe(null);
      });
      const outerPositioner = screen.getByTestId('outer-positioner');
      hoverInto(outerTrigger, outerPositioner);

      await setProps({ innerOpen: true, innerPortal: true });
      expect(screen.getByTestId('inner')).toBeVisible();
      // The nested card's portal unmounts while it's open, and then the card closes.
      await setProps({ innerOpen: true, innerPortal: false });
      await setProps({ innerOpen: false, innerPortal: false });
      expect(screen.getByTestId('outer')).toBeVisible();

      fireEvent.mouseLeave(outerPositioner, { relatedTarget: document.body });

      await waitFor(() => {
        expect(screen.queryByTestId('outer')).toBe(null);
      });
    });

    it('closes on leave while a kept-mounted preview card nested in it is closed', async () => {
      await render(
        <PreviewCard.Root>
          <PreviewCard.Trigger href="#" delay={0} closeDelay={0}>
            Outer
          </PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner data-testid="outer-positioner">
              <PreviewCard.Popup data-testid="outer">
                <PreviewCard.Root>
                  <PreviewCard.Trigger href="#" delay={0} closeDelay={0}>
                    Inner
                  </PreviewCard.Trigger>
                  <PreviewCard.Portal keepMounted>
                    <PreviewCard.Positioner>
                      <PreviewCard.Popup data-testid="inner">Inner content</PreviewCard.Popup>
                    </PreviewCard.Positioner>
                  </PreviewCard.Portal>
                </PreviewCard.Root>
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );

      const outerTrigger = screen.getByText('Outer');
      fireEvent.mouseEnter(outerTrigger);
      fireEvent.mouseMove(outerTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('outer')).not.toBe(null);
      });
      const outerPositioner = screen.getByTestId('outer-positioner');
      hoverInto(outerTrigger, outerPositioner);
      // The nested card stays mounted while closed.
      expect(screen.getByTestId('inner')).not.toBeVisible();

      fireEvent.mouseLeave(outerPositioner, { relatedTarget: document.body });

      await waitFor(() => {
        expect(screen.queryByTestId('outer')).toBe(null);
      });
    });
  });
});

type TestPreviewCardProps = {
  rootProps?: PreviewCard.Root.Props;
  triggerProps?: PreviewCard.Trigger.Props;
  portalProps?: PreviewCard.Portal.Props;
  positionerProps?: PreviewCard.Positioner.Props;
  popupProps?: PreviewCard.Popup.Props;
};

function ContainedTriggerPreviewCard(props: TestPreviewCardProps) {
  const { rootProps, triggerProps, portalProps, positionerProps, popupProps } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const { children: popupChildren, ...restPopupProps } = popupProps ?? {};
  const { children: portalChildren, ...restPortalProps } = portalProps ?? {};

  const triggerContent = triggerChildren ?? 'Link';
  const popupContent = popupChildren ?? 'Content';

  return (
    <PreviewCard.Root {...rootProps}>
      <PreviewCard.Trigger href="#" data-testid="trigger" {...restTriggerProps}>
        {triggerContent}
      </PreviewCard.Trigger>
      <PreviewCard.Portal {...restPortalProps}>
        {portalChildren}
        <PreviewCard.Positioner data-testid="positioner" {...positionerProps}>
          <PreviewCard.Popup data-testid="popup" {...restPopupProps}>
            {popupContent}
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

function DetachedTriggerPreviewCard(props: TestPreviewCardProps) {
  const { rootProps, triggerProps, portalProps, positionerProps, popupProps } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const { children: popupChildren, ...restPopupProps } = popupProps ?? {};
  const { children: portalChildren, ...restPortalProps } = portalProps ?? {};

  const triggerContent = triggerChildren ?? 'Link';
  const popupContent = popupChildren ?? 'Content';

  const previewCardHandle = useRefWithInit(() => PreviewCard.createHandle()).current;

  return (
    <React.Fragment>
      <PreviewCard.Trigger
        href="#"
        data-testid="trigger"
        {...restTriggerProps}
        handle={previewCardHandle}
      >
        {triggerContent}
      </PreviewCard.Trigger>
      <PreviewCard.Root {...rootProps} handle={previewCardHandle}>
        <PreviewCard.Portal {...restPortalProps}>
          {portalChildren}
          <PreviewCard.Positioner data-testid="positioner" {...positionerProps}>
            <PreviewCard.Popup data-testid="popup" {...restPopupProps}>
              {popupContent}
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </React.Fragment>
  );
}

function MultipleDetachedTriggersPreviewCard(props: TestPreviewCardProps) {
  const { rootProps, triggerProps, portalProps, positionerProps, popupProps } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const { children: popupChildren, ...restPopupProps } = popupProps ?? {};
  const { children: portalChildren, ...restPortalProps } = portalProps ?? {};

  const triggerContent = triggerChildren ?? 'Link';
  const popupContent = popupChildren ?? 'Content';

  const previewCardHandle = useRefWithInit(() => PreviewCard.createHandle()).current;

  return (
    <React.Fragment>
      <PreviewCard.Trigger
        href="#"
        data-testid="trigger"
        {...restTriggerProps}
        handle={previewCardHandle}
      >
        {triggerContent}
      </PreviewCard.Trigger>
      <PreviewCard.Trigger href="#" data-testid="trigger-2" handle={previewCardHandle}>
        Another link
      </PreviewCard.Trigger>

      <PreviewCard.Root {...rootProps} handle={previewCardHandle}>
        <PreviewCard.Portal {...restPortalProps}>
          {portalChildren}
          <PreviewCard.Positioner data-testid="positioner" {...positionerProps}>
            <PreviewCard.Popup data-testid="popup" {...restPopupProps}>
              {popupContent}
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </React.Fragment>
  );
}
