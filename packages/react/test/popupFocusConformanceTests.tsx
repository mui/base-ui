import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import type { createRenderer } from '#test-utils';
import { isJSDOM, pressWithScreenReader, tapWithTouch, waitSingleFrame } from '#test-utils';

/**
 * Focus management of a popup through its public parts:
 * - value resolution of the `initialFocus` and `finalFocus` props: elements, refs, functions and
 *   their `true`/`null`/`false`/`undefined` results, and the interaction type passed to functions
 * - where focus goes on open, the Tab order while open, and focus recovery inside the popup
 */
export function popupFocusConformanceTests(config: PopupFocusConformanceTestsConfig) {
  const {
    render,
    createComponent,
    initialFocus: testInitialFocus = true,
    defaultInitialFocus = 'content',
    triggerRole = 'button',
    alwaysMounted = false,
    mouseCloseType = 'mouse',
    focusTrap,
    restoreFocus,
    immediateScreenReaderFocus = true,
    openWith = 'click',
  } = config;

  function Test(props: {
    popupProps?: PopupFocusProps;
    withPopupInputs?: boolean;
    content?: React.ReactNode;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    keepMounted?: boolean;
  }) {
    const { popupProps = {}, withPopupInputs = false, content } = props;
    const outsideRef = React.useRef<HTMLInputElement>(null);
    const insideRef = React.useRef<HTMLInputElement>(null);

    const targets: FocusTargets = { outside: outsideRef, inside: insideRef };
    const resolve = (value: PopupFocusPropFactory) =>
      typeof value === 'function' ? value(targets) : value;

    return (
      <div>
        <input data-testid="outside-before" />
        {createComponent({
          'data-testid': 'popup',
          open: props.open,
          onOpenChange: props.onOpenChange,
          keepMounted: props.keepMounted,
          initialFocus: resolve(popupProps.initialFocus),
          finalFocus: resolve(popupProps.finalFocus),
          children:
            content ??
            (withPopupInputs ? (
              <React.Fragment>
                <input data-testid="inside-1" />
                <input data-testid="inside-2" ref={insideRef} />
              </React.Fragment>
            ) : null),
        })}
        <input data-testid="outside-target" ref={outsideRef} />
        <div aria-live="polite" data-testid="live-region" />
      </div>
    );
  }

  // A combobox trigger is named by its label rather than its content, so find it by role alone.
  // It precedes any combobox inside the popup.
  const getTrigger = () =>
    triggerRole === 'combobox'
      ? screen.getAllByRole('combobox')[0]
      : screen.getByRole(triggerRole, { name: 'Open' });

  const getPopup = () => screen.getByTestId('popup');

  async function openPopup(user: Awaited<ReturnType<typeof render>>['user']) {
    if (openWith === 'contextmenu') {
      await user.pointer({ keys: '[MouseRight]', target: getTrigger() });
    } else {
      await user.click(getTrigger());
    }
  }

  function expectClosed() {
    if (alwaysMounted) {
      expect(screen.getByText('Close')).toBeInaccessible();
    } else {
      expect(screen.queryByText('Close')).toBe(null);
    }
  }

  async function findClickableClose() {
    const close = await screen.findByText('Close');
    // Positioners ignore pointer events until they have been positioned.
    await waitFor(() => {
      expect(getComputedStyle(close).pointerEvents).not.toBe('none');
    });
    return close;
  }

  async function closeWithPointer(user: Awaited<ReturnType<typeof render>>['user']) {
    await user.click(await findClickableClose());
  }

  // Screen readers re-sync focus to their cursor right after a synthesized press, so a focus
  // that lands a frame later gets pulled back to the trigger.
  // Adapters can skip this known limitation of the current implementation without
  // requiring an implementation that fixes it to fail. A screen reader press can't be detected
  // under jsdom.
  it.skipIf(isJSDOM || !immediateScreenReaderFocus || openWith !== 'click')(
    'moves focus into the popup right away when a screen reader press opens it',
    async () => {
      await render(<Test withPopupInputs />);
      const runFrames = holdFrames();

      pressWithScreenReader(getTrigger());
      await flushMicrotasks();
      try {
        expect(getPopup()).toContainElement(document.activeElement as HTMLElement);
      } finally {
        await runFrames();
      }
    },
  );

  if (testInitialFocus) {
    describe('prop: initialFocus', () => {
      // The element the popup focuses on open when `initialFocus` isn't set.
      const getDefaultFocused = () =>
        defaultInitialFocus === 'popup' ? getPopup() : screen.getByTestId('inside-1');

      it(`focuses the ${defaultInitialFocus === 'popup' ? 'popup' : 'first focusable element'} by default`, async () => {
        const { user } = await render(<Test withPopupInputs />);

        await openPopup(user);
        await waitFor(() => {
          expect(getDefaultFocused()).toHaveFocus();
        });
      });

      it.skipIf(defaultInitialFocus === 'popup')(
        'focuses the checked radio of a named group by default',
        async () => {
          const { user } = await render(
            <Test
              content={
                <React.Fragment>
                  <input type="radio" name="group" value="one" data-testid="radio-one" />
                  <input
                    type="radio"
                    name="group"
                    value="two"
                    data-testid="radio-two"
                    defaultChecked
                  />
                </React.Fragment>
              }
            />,
          );

          await openPopup(user);
          await waitFor(() => {
            expect(screen.getByTestId('radio-two')).toHaveFocus();
          });
        },
      );

      it('focuses an element with autoFocus by default', async () => {
        const { user } = await render(
          <Test
            content={
              <React.Fragment>
                <input data-testid="inside-1" />
                <input data-testid="auto" autoFocus />
              </React.Fragment>
            }
          />,
        );

        await openPopup(user);
        await waitFor(() => {
          expect(screen.getByTestId('auto')).toHaveFocus();
        });
      });

      function pressTrigger() {
        const trigger = getTrigger();
        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseDown(trigger, { detail: 1 });
        fireEvent.pointerUp(trigger, { pointerType: 'mouse' });
        fireEvent.mouseUp(trigger, { detail: 1 });
        fireEvent.click(trigger, { detail: 1 });
      }

      it('moves focus into the popup one frame after a mouse press opens it', async () => {
        await render(<Test withPopupInputs />);
        const runFrames = holdFrames();

        pressTrigger();
        await flushMicrotasks();
        expect(screen.getByTestId('inside-1')).toBeVisible();
        expect(getPopup()).not.toContainElement(document.activeElement as HTMLElement);

        await runFrames();
        expect(getDefaultFocused()).toHaveFocus();
      });

      // Focusing an input would open the virtual keyboard.
      it('focuses the popup instead of its first input when a tap opens it', async () => {
        await render(<Test withPopupInputs />);

        tapWithTouch(getTrigger());

        await waitFor(() => {
          expect(getPopup()).toHaveFocus();
        });
        expect(screen.getByTestId('inside-1')).not.toHaveFocus();
      });

      it('focuses the element of a ref', async () => {
        const { user } = await render(
          <Test withPopupInputs popupProps={{ initialFocus: ({ inside }) => inside }} />,
        );

        await openPopup(user);
        await waitFor(() => {
          expect(screen.getByTestId('inside-2')).toHaveFocus();
        });
      });

      it.each([
        {
          name: 'an element',
          returns: ({ inside }: FocusTargets) => inside.current,
          focused: 'inside-2',
        },
        // `true` and `null` keep the default target, so the spy proves the function was consulted.
        { name: 'true', returns: () => true, focused: 'inside-1' },
        { name: 'null', returns: () => null, focused: 'inside-1' },
      ])(
        'focuses the right element when a function returns $name',
        async ({ returns, focused }) => {
          const initialFocusSpy = vi.fn();
          const { user } = await render(
            <Test
              withPopupInputs
              popupProps={{
                initialFocus: (targets) => (openType: InteractionType) => {
                  initialFocusSpy(openType);
                  return returns(targets);
                },
              }}
            />,
          );

          await openPopup(user);
          await waitFor(() => {
            expect(screen.getByTestId(focused)).toHaveFocus();
          });
          expect(initialFocusSpy).toHaveBeenCalledTimes(1);
        },
      );

      it('does not move focus when `false`', async () => {
        const { user } = await render(
          <Test withPopupInputs popupProps={{ initialFocus: false }} />,
        );

        const trigger = getTrigger();
        await openPopup(user);
        await screen.findByText('Close');
        await act(() => waitSingleFrame());

        expect(trigger).toHaveFocus();
      });

      it('passes the interaction type to a function, and does nothing when it returns undefined', async () => {
        const initialFocusSpy = vi.fn();

        const { user } = await render(
          <Test
            withPopupInputs
            popupProps={{
              initialFocus:
                ({ inside }) =>
                (openType: InteractionType) => {
                  initialFocusSpy(openType);
                  return openType === 'keyboard' ? inside.current : undefined;
                },
            }}
          />,
        );

        const trigger = getTrigger();

        await openPopup(user);
        await waitFor(() => {
          expect(initialFocusSpy).toHaveBeenLastCalledWith('mouse');
        });
        expect(trigger).toHaveFocus();

        await user.keyboard('[Escape]');
        await waitFor(() => {
          expectClosed();
        });

        await act(async () => trigger.focus());
        await user.keyboard('[Enter]');
        await waitFor(() => {
          expect(screen.getByTestId('inside-2')).toHaveFocus();
        });
        expect(initialFocusSpy).toHaveBeenLastCalledWith('keyboard');

        await user.keyboard('[Escape]');
        await waitFor(() => {
          expectClosed();
        });

        fireEvent.pointerDown(trigger, { pointerType: 'touch' });
        fireEvent.click(trigger, { detail: 1 });
        await waitFor(() => {
          expect(initialFocusSpy).toHaveBeenLastCalledWith('touch');
        });
        expect(initialFocusSpy).toHaveBeenCalledTimes(3);
      });

      it('does not report how the trigger last opened the popup when it reopens without the trigger', async () => {
        const initialFocusSpy = vi.fn();

        function ControlledTest() {
          const [open, setOpen] = React.useState(false);

          return (
            <React.Fragment>
              <Test
                open={open}
                onOpenChange={setOpen}
                popupProps={{
                  initialFocus: () => (openType: InteractionType) => {
                    initialFocusSpy(openType);
                  },
                }}
              />
              <button data-testid="open-from-code" onClick={() => setOpen(true)} />
            </React.Fragment>
          );
        }

        const { user } = await render(<ControlledTest />);

        await act(async () => getTrigger().focus());
        await user.keyboard('[Enter]');

        await waitFor(() => {
          expect(initialFocusSpy).toHaveBeenCalledTimes(1);
        });
        expect(initialFocusSpy).toHaveBeenLastCalledWith('keyboard');

        await closeWithPointer(user);
        await waitFor(() => {
          expectClosed();
        });

        fireEvent.click(screen.getByTestId('open-from-code'));

        await waitFor(() => {
          expect(initialFocusSpy).toHaveBeenCalledTimes(2);
        });
        expect(initialFocusSpy).toHaveBeenLastCalledWith('');
      });

      it('is not called again when the popup closes', async () => {
        const initialFocusSpy = vi.fn();

        const { user } = await render(
          <Test
            withPopupInputs
            popupProps={{
              initialFocus:
                ({ inside }) =>
                () => {
                  initialFocusSpy();
                  return inside.current;
                },
            }}
          />,
        );

        await openPopup(user);
        await waitFor(() => {
          expect(screen.getByTestId('inside-2')).toHaveFocus();
        });
        expect(initialFocusSpy).toHaveBeenCalledTimes(1);

        await closeWithPointer(user);
        await waitFor(() => {
          expect(getTrigger()).toHaveFocus();
        });
        expect(initialFocusSpy).toHaveBeenCalledTimes(1);
      });
    });
  }

  describe('prop: finalFocus', () => {
    it('uses the latest finalFocus target without moving focus while open', async () => {
      const { user, setProps } = await render(
        <Test
          withPopupInputs
          popupProps={{ finalFocus: () => () => screen.getByTestId('outside-before') }}
        />,
      );
      await openPopup(user);
      await findClickableClose();
      const inside = screen.getByTestId('inside-1');
      await act(async () => inside.focus());
      expect(inside).toHaveFocus();

      await setProps({ popupProps: { finalFocus: ({ outside }: FocusTargets) => outside } });
      await act(() => waitSingleFrame());
      expect(inside).toHaveFocus();

      await closeWithPointer(user);

      await waitFor(() => {
        expect(screen.getByTestId('outside-target')).toHaveFocus();
      });
    });

    it('clears the keyboard close type before a programmatic close in the next keepMounted session', async () => {
      const finalFocus = vi.fn(() => true);
      let setProgrammaticOpen = (_open: boolean) => {};
      function ControlledTest() {
        const [open, setOpen] = React.useState(false);
        setProgrammaticOpen = setOpen;
        return (
          <Test
            withPopupInputs
            keepMounted
            open={open}
            onOpenChange={setOpen}
            popupProps={{ finalFocus: () => finalFocus }}
          />
        );
      }
      const { user } = await render(<ControlledTest />);
      const trigger = getTrigger();
      await openPopup(user);
      await findClickableClose();
      const popup = getPopup();
      await act(async () => screen.getByTestId('inside-1').focus());
      expect(screen.getByTestId('inside-1')).toHaveFocus();

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(finalFocus).toHaveBeenLastCalledWith('keyboard');
      expect(getPopup()).toBe(popup);
      expect(popup).toBeInaccessible();
      finalFocus.mockClear();

      await act(async () => setProgrammaticOpen(true));
      await findClickableClose();
      await act(async () => screen.getByTestId('inside-1').focus());
      expect(screen.getByTestId('inside-1')).toHaveFocus();
      await act(async () => setProgrammaticOpen(false));

      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(finalFocus).toHaveBeenLastCalledWith('');
      expect(finalFocus).not.toHaveBeenCalledWith('keyboard');
      expect(getPopup()).toBe(popup);
      expect(popup).toBeInaccessible();
    });

    it('focuses the trigger by default', async () => {
      const { user } = await render(<Test />);

      await openPopup(user);
      await closeWithPointer(user);

      await waitFor(() => {
        expect(getTrigger()).toHaveFocus();
      });
    });

    it('focuses the element of a ref', async () => {
      const { user } = await render(<Test popupProps={{ finalFocus: ({ outside }) => outside }} />);

      await openPopup(user);
      await closeWithPointer(user);

      await waitFor(() => {
        expect(screen.getByTestId('outside-target')).toHaveFocus();
      });
    });

    it.each([
      {
        name: 'an element',
        returns: ({ outside }: FocusTargets) => outside.current,
        getFocused: () => screen.getByTestId('outside-target'),
      },
      // `true` and `null` keep the default target, so the spy proves the function was consulted.
      { name: 'true', returns: () => true, getFocused: getTrigger },
      { name: 'null', returns: () => null, getFocused: getTrigger },
    ])(
      'focuses the right element when a function returns $name',
      async ({ returns, getFocused }) => {
        const finalFocusSpy = vi.fn();
        const { user } = await render(
          <Test
            popupProps={{
              finalFocus: (targets) => (closeType: InteractionType) => {
                finalFocusSpy(closeType);
                return returns(targets);
              },
            }}
          />,
        );

        await openPopup(user);
        await closeWithPointer(user);

        await waitFor(() => {
          expect(getFocused()).toHaveFocus();
        });
        expect(finalFocusSpy).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      { name: 'the first tabbable child', withChild: true },
      { name: 'the container itself when it has no tabbable children', withChild: false },
    ])('returns focus to $name', async ({ withChild }) => {
      const target = React.createRef<HTMLDivElement>();
      const { user } = await render(
        <div>
          {createComponent({
            'data-testid': 'popup',
            initialFocus: undefined,
            finalFocus: target,
            children: <input data-testid="inside-1" />,
          })}
          <div ref={target} tabIndex={withChild ? undefined : -1}>
            {withChild && <button type="button">Wrapper target</button>}
          </div>
        </div>,
      );

      await openPopup(user);
      await findClickableClose();
      await act(async () => screen.getByTestId('inside-1').focus());
      expect(screen.getByTestId('inside-1')).toHaveFocus();
      await closeWithPointer(user);

      await waitFor(() => {
        const expected = withChild
          ? screen.getByRole('button', { name: 'Wrapper target' })
          : target.current;
        expect(expected).toHaveFocus();
      });
    });

    it.each([
      { name: 'false', result: false },
      { name: 'undefined', result: undefined },
    ])('does not move focus when a function returns $name', async ({ result }) => {
      const { user } = await render(
        <Test withPopupInputs popupProps={{ finalFocus: () => () => result }} />,
      );

      await openPopup(user);
      await findClickableClose();
      await act(async () => screen.getByTestId('inside-1').focus());
      await closeWithPointer(user);
      await waitFor(() => {
        expectClosed();
      });
      await act(() => waitSingleFrame());

      expect(getTrigger()).not.toHaveFocus();
    });

    it('calls a function while the refs inside the popup are still set', async () => {
      const { user } = await render(
        <Test
          withPopupInputs
          popupProps={{
            finalFocus:
              ({ inside, outside }) =>
              () =>
                inside.current ? outside.current : true,
          }}
        />,
      );

      await openPopup(user);
      await closeWithPointer(user);

      await waitFor(() => {
        expect(screen.getByTestId('outside-target')).toHaveFocus();
      });
    });

    it.each([
      { name: 'shows', closeWith: 'keyboard', focusVisible: true },
      // The browser's own heuristics decide.
      { name: 'leaves', closeWith: 'pointer', focusVisible: undefined },
    ])(
      '$name the focus ring of the trigger it returns to after a $closeWith close',
      async ({ closeWith, focusVisible }) => {
        const { user } = await render(<Test withPopupInputs />);
        const trigger = getTrigger();
        await openPopup(user);
        await findClickableClose();
        await act(async () => screen.getByTestId('inside-1').focus());
        const focusSpy = vi.spyOn(trigger, 'focus');

        if (closeWith === 'keyboard') {
          await user.keyboard('[Escape]');
        } else {
          await closeWithPointer(user);
        }

        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
        expect(focusSpy.mock.lastCall?.[0]?.focusVisible).toBe(focusVisible);
      },
    );

    it('does not scroll the page to the trigger it returns focus to', async () => {
      const { user } = await render(<Test withPopupInputs />);
      const trigger = getTrigger();
      await openPopup(user);
      await findClickableClose();
      await act(async () => screen.getByTestId('inside-1').focus());
      const focusSpy = vi.spyOn(trigger, 'focus');

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(focusSpy.mock.lastCall?.[0]?.preventScroll).toBe(true);
    });

    it('does not move focus when `false`', async () => {
      const { user } = await render(<Test popupProps={{ finalFocus: false }} />);

      await openPopup(user);
      // Focus must have moved into the popup before the close for the result to mean anything.
      await waitFor(() => {
        expect(getPopup()).toContainElement(document.activeElement as HTMLElement);
      });
      await closeWithPointer(user);
      await waitFor(() => {
        expectClosed();
      });
      await act(() => waitSingleFrame());

      expect(getTrigger()).not.toHaveFocus();
      if (!alwaysMounted) {
        // The focused close control was removed, so focus falls back to the body.
        // eslint-disable-next-line vitest/no-conditional-expect -- a kept-mounted close control is not removed, so focus doesn't fall back
        expect(document.body).toHaveFocus();
      }
    });

    // Some browsers and assistive technology dispatch clicks as a `PointerEvent` with an empty
    // `pointerType`, so the close type comes from the press before it and the click count.
    it.each([
      {
        name: 'no click count after a mouse press',
        pointerType: 'mouse',
        detail: 0,
        closeType: 'keyboard',
      },
      {
        name: 'a click count after a touch press',
        pointerType: 'touch',
        detail: 1,
        closeType: 'touch',
      },
      { name: 'a click count after a pen press', pointerType: 'pen', detail: 1, closeType: 'pen' },
    ])(
      'passes the close type of a click without a pointer type and $name',
      async ({ pointerType, detail, closeType }) => {
        const finalFocusSpy = vi.fn();
        const { user } = await render(<Test popupProps={{ finalFocus: () => finalFocusSpy }} />);
        await openPopup(user);
        const close = await findClickableClose();

        fireEvent.pointerDown(close, { pointerType });
        fireEvent(
          close,
          new PointerEvent('click', { bubbles: true, cancelable: true, detail, pointerType: '' }),
        );

        await waitFor(() => {
          expect(finalFocusSpy).toHaveBeenCalledTimes(1);
        });
        expect(finalFocusSpy).toHaveBeenCalledWith(closeType);
      },
    );

    it('passes the close type to a function', async () => {
      const finalFocusSpy = vi.fn();

      const { user } = await render(
        <Test
          popupProps={{
            finalFocus:
              ({ outside }) =>
              (closeType: InteractionType) => {
                finalFocusSpy(closeType);
                return closeType === 'keyboard' ? outside.current : true;
              },
          }}
        />,
      );

      const trigger = getTrigger();

      await openPopup(user);
      // user-event's synthetic clicks carry no pointer type, so the mouse press is dispatched
      // directly.
      const close = await findClickableClose();
      fireEvent.pointerDown(close, { pointerType: 'mouse' });
      fireEvent.click(close, { detail: 1 });
      await waitFor(() => {
        expectClosed();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(finalFocusSpy).toHaveBeenNthCalledWith(1, mouseCloseType);

      await openPopup(user);
      await screen.findByText('Close');
      await act(() => waitSingleFrame());
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.getByTestId('outside-target')).toHaveFocus();
      });
      expect(finalFocusSpy).toHaveBeenNthCalledWith(2, 'keyboard');
      expect(finalFocusSpy).toHaveBeenCalledTimes(2);
    });
  });

  if (focusTrap !== undefined) {
    describe('Tab order', () => {
      async function renderOpen() {
        const view = await render(<Test withPopupInputs popupProps={{ initialFocus: false }} />);
        await openPopup(view.user);
        await findClickableClose();
        return view;
      }

      if (focusTrap) {
        it('wraps focus within the popup on Tab and Shift+Tab', async () => {
          const { user } = await renderOpen();
          const close = screen.getByText('Close');

          await act(async () => close.focus());
          await user.tab();
          expect(screen.getByTestId('inside-1')).toHaveFocus();

          await user.tab({ shift: true });
          expect(close).toHaveFocus();
        });

        it('wraps focus within the same frame as the Tab', async () => {
          const { user } = await renderOpen();
          const close = screen.getByText('Close');
          await act(async () => close.focus());
          const runFrames = holdFrames();

          try {
            await user.tab();
            expect(screen.getByTestId('inside-1')).toHaveFocus();
            await user.tab({ shift: true });
            expect(close).toHaveFocus();
          } finally {
            await runFrames();
          }
        });

        it('hides the content outside the popup from assistive technology while open', async () => {
          const { user } = await render(<Test />);
          const outside = screen.getByTestId('outside-target');
          expect(isHiddenFromAssistiveTechnology(outside)).toBe(false);

          await openPopup(user);
          await findClickableClose();
          expect(isHiddenFromAssistiveTechnology(outside)).toBe(true);

          await user.keyboard('[Escape]');
          await waitFor(() => {
            expectClosed();
          });
          expect(isHiddenFromAssistiveTechnology(outside)).toBe(false);
        });

        it.each([
          {
            name: 'content hidden before the popup opened',
            attribute: 'aria-hidden',
            value: 'true',
          },
          { name: 'content with aria-live="off"', attribute: 'aria-live', value: 'off' },
        ])('hides $name while open and restores it on close', async ({ attribute, value }) => {
          const { user } = await render(
            <div>
              <div data-testid="other" {...{ [attribute]: value }} />
              <Test />
            </div>,
          );
          const other = screen.getByTestId('other');
          const hiddenBefore = other.getAttribute('aria-hidden');

          await openPopup(user);
          await findClickableClose();
          expect(isHiddenFromAssistiveTechnology(other)).toBe(true);

          await user.keyboard('[Escape]');
          await waitFor(() => {
            expectClosed();
          });
          expect(other.getAttribute('aria-hidden')).toBe(hiddenBefore);
          expect(isHiddenFromAssistiveTechnology(screen.getByTestId('outside-target'))).toBe(false);
        });

        it('keeps live regions outside the popup exposed to assistive technology while open', async () => {
          await renderOpen();

          expect(isHiddenFromAssistiveTechnology(screen.getByTestId('outside-target'))).toBe(true);
          expect(isHiddenFromAssistiveTechnology(screen.getByTestId('live-region'))).toBe(false);
        });
      } else {
        it('keeps the content outside the popup exposed to assistive technology while open', async () => {
          await renderOpen();

          expect(isHiddenFromAssistiveTechnology(screen.getByTestId('outside-target'))).toBe(false);
        });

        it('keeps the popup content exposed to assistive technology while open', async () => {
          await renderOpen();

          expect(isHiddenFromAssistiveTechnology(getPopup())).toBe(false);
          expect(isHiddenFromAssistiveTechnology(screen.getByTestId('inside-1'))).toBe(false);
          expect(isHiddenFromAssistiveTechnology(screen.getByText('Close'))).toBe(false);
        });

        it('moves focus from the trigger into the popup on Tab', async () => {
          const { user } = await renderOpen();

          await act(async () => getTrigger().focus());
          await user.tab();

          expect(screen.getByTestId('inside-1')).toHaveFocus();
        });

        it('moves focus from the start of the popup back to the trigger on Shift+Tab', async () => {
          const { user } = await renderOpen();

          await act(async () => screen.getByTestId('inside-1').focus());
          await user.tab({ shift: true });

          expect(getTrigger()).toHaveFocus();
        });

        it('enters the popup from its end on Shift+Tab from the element after the trigger', async () => {
          const { user } = await renderOpen();
          const outside = screen.getByTestId('outside-target');

          await act(async () => screen.getByTestId('inside-1').focus());
          await act(async () => outside.focus());
          expect(outside).toHaveFocus();
          await user.tab({ shift: true });

          const controls = getPopup().querySelectorAll('input, button');
          expect(controls[controls.length - 1]).toHaveFocus();
        });

        it('skips the popup at the place it is portaled to on Tab', async () => {
          const { user } = await render(<Test withPopupInputs open />);
          await findClickableClose();
          const outside = screen.getByTestId('outside-target');

          await waitFor(() => {
            expect(getPopup()).toContainElement(document.activeElement as HTMLElement);
          });
          await act(async () => screen.getByTestId('inside-1').focus());
          await act(async () => outside.focus());
          expect(outside).toHaveFocus();
          await user.tab();

          expect(outside).not.toHaveFocus();
          expect(getPopup()).not.toContainElement(document.activeElement as HTMLElement);
        });

        it('closes and moves focus from the end of the popup to the element after the trigger on Tab', async () => {
          const { user } = await renderOpen();

          // List items aren't always tabbable, so start from the last input or button.
          const last = Array.from(getPopup().querySelectorAll('input, button')).at(
            -1,
          ) as HTMLElement;
          await act(async () => last.focus());
          expect(last).toHaveFocus();
          await user.tab();

          expect(screen.getByTestId('outside-target')).toHaveFocus();
          await waitFor(() => {
            expectClosed();
          });
        });
      }
    });
  }

  if (restoreFocus === 'tabbable') {
    describe('focus recovery to a tabbable element', () => {
      function RemovedOnClick(props: { tabIndex?: number }) {
        const [mounted, setMounted] = React.useState(true);
        return mounted ? (
          <button tabIndex={props.tabIndex} onClick={() => setMounted(false)}>
            Remove
          </button>
        ) : null;
      }

      async function renderAndFocusRemovable(removable: React.ReactElement) {
        const view = await render(
          <Test
            content={
              <React.Fragment>
                <input data-testid="inside-1" />
                {removable}
                <input data-testid="inside-2" />
              </React.Fragment>
            }
          />,
        );
        await openPopup(view.user);
        const remove = await screen.findByText('Remove');
        await waitFor(() => {
          expect(getComputedStyle(remove).pointerEvents).not.toBe('none');
        });
        await act(async () => screen.getByTestId('inside-1').focus());
        await act(async () => remove.focus());
        expect(remove).toHaveFocus();
        return { ...view, remove };
      }

      it.skipIf(isJSDOM)(
        'moves focus to the last tabbable element in the popup when the focused element inside it is removed',
        async () => {
          const { user, remove } = await renderAndFocusRemovable(<RemovedOnClick />);

          await user.click(remove);

          await waitFor(() => {
            expect(screen.getByTestId('inside-2')).toHaveFocus();
          });
        },
      );

      it.skipIf(isJSDOM)(
        'moves focus back to the tabbable element focused before a removed element that is not tabbable',
        async () => {
          const { user, remove } = await renderAndFocusRemovable(<RemovedOnClick tabIndex={-1} />);

          await user.click(remove);

          await waitFor(() => {
            expect(screen.getByTestId('inside-1')).toHaveFocus();
          });
        },
      );
    });
  }

  if (restoreFocus === 'popup') {
    describe('focus recovery', () => {
      function RemovedOnClick() {
        const [mounted, setMounted] = React.useState(true);
        return mounted ? <button onClick={() => setMounted(false)}>Remove</button> : null;
      }

      async function renderWithRemovable() {
        const view = await render(
          <Test
            content={
              <React.Fragment>
                <RemovedOnClick />
                <input data-testid="inside-1" />
              </React.Fragment>
            }
          />,
        );
        await openPopup(view.user);
        const remove = await screen.findByText('Remove');
        await waitFor(() => {
          expect(getComputedStyle(remove).pointerEvents).not.toBe('none');
        });
        await act(async () => remove.focus());
        expect(remove).toHaveFocus();
        return view;
      }

      it('leaves focus alone when a previously blurred control is removed', async () => {
        const { rerender } = await render(
          <Test open content={<input autoFocus data-testid="field" />} />,
        );
        const field = screen.getByTestId('field');
        await waitFor(() => expect(field).toHaveFocus());
        await act(async () => field.blur());
        expect(document.body).toHaveFocus();

        await rerender(<Test open />);

        expect(field).not.toBeInTheDocument();
        expect(document.body).toHaveFocus();
      });

      it('leaves focus alone on content updates after an outside input is removed', async () => {
        function App({ ready }: { ready: boolean }) {
          return (
            <React.Fragment>
              {!ready && <input autoFocus data-testid="field" />}
              <Test open popupProps={{ initialFocus: false }} content={ready && <p>Ready</p>} />
            </React.Fragment>
          );
        }

        const { rerender } = await render(<App ready={false} />);
        const field = screen.getByTestId('field');
        expect(field).toHaveFocus();

        await rerender(<App ready />);

        expect(field).not.toBeInTheDocument();
        expect(getPopup()).toHaveTextContent('Ready');
        expect(document.body).toHaveFocus();
      });

      it('does not retry recovery after focus moved elsewhere during removal', async () => {
        function App({ saved = false, children }: React.PropsWithChildren<{ saved?: boolean }>) {
          return (
            <React.Fragment>
              <Test open content={saved ? children : <input autoFocus data-testid="field" />} />
              {saved && <input autoFocus data-testid="next" />}
            </React.Fragment>
          );
        }

        const { rerender } = await render(<App />);
        await waitFor(() => expect(screen.getByTestId('field')).toHaveFocus());

        await rerender(<App saved />);
        const next = screen.getByTestId('next');
        expect(next).toHaveFocus();
        await act(async () => next.blur());
        expect(document.body).toHaveFocus();

        await rerender(<App saved>Synced</App>);
        expect(getPopup()).toHaveTextContent('Synced');
        expect(document.body).toHaveFocus();
      });

      // Focus moves to the popup right away and again on the next frame, as focus can be lost
      // twice when the removed element was the last one focused.
      it.skipIf(isJSDOM).each([
        {
          name: 'keeps focus that moved elsewhere before the next frame',
          moveFocus: () => screen.getByTestId('inside-1').focus(),
          getFocused: () => screen.getByTestId('inside-1'),
        },
        {
          name: 'moves focus to the popup again when it is lost again before the next frame',
          moveFocus: () => (document.activeElement as HTMLElement).blur(),
          getFocused: () => getPopup(),
        },
      ])('$name', async ({ moveFocus, getFocused }) => {
        await renderWithRemovable();
        // Lets a frame that the shared scheduler requested earlier run first, as it would otherwise
        // run the re-focus before the held frames do.
        await act(() => waitSingleFrame());
        const runFrames = holdFrames();
        fireEvent.click(screen.getByText('Remove'));
        await flushMicrotasks();
        expect(getPopup()).toHaveFocus();

        moveFocus();
        await runFrames();

        expect(getFocused()).toHaveFocus();
      });

      it.skipIf(isJSDOM)(
        'moves focus to the popup when the focused element inside it is removed',
        async () => {
          const { user } = await render(<Test content={<RemovedOnClick />} />);
          await openPopup(user);
          const remove = await screen.findByText('Remove');
          await waitFor(() => {
            expect(getComputedStyle(remove).pointerEvents).not.toBe('none');
          });

          await act(async () => remove.focus());
          expect(remove).toHaveFocus();
          await user.click(remove);

          await findClickableClose();
          const popup = getPopup();
          await waitFor(() => {
            expect(popup).toHaveFocus();
          });
        },
      );
    });
  }
}

// Holds the animation frames requested from now on until the test runs them.
function holdFrames() {
  const frames = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    lastId += 1;
    frames.set(lastId, callback);
    return lastId;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id);
  });
  return () =>
    act(async () => {
      vi.mocked(window.requestAnimationFrame).mockRestore();
      vi.mocked(window.cancelAnimationFrame).mockRestore();
      frames.forEach((callback) => callback(performance.now()));
    });
}

function isHiddenFromAssistiveTechnology(element: Element) {
  return element.closest('[aria-hidden="true"], [inert]') !== null;
}

interface FocusTargets {
  /**
   * An input rendered after the popup, outside of it.
   */
  outside: React.RefObject<HTMLInputElement | null>;
  /**
   * The second of two inputs rendered inside the popup.
   */
  inside: React.RefObject<HTMLInputElement | null>;
}

type FocusPropValue =
  | boolean
  | React.RefObject<HTMLElement | null>
  | ((interactionType: InteractionType) => boolean | HTMLElement | null | void)
  | undefined;

/**
 * A plain value, or a factory that builds the prop value from the test's focus targets.
 */
type PopupFocusPropFactory = boolean | undefined | ((targets: FocusTargets) => FocusPropValue);

interface PopupFocusProps {
  initialFocus?: PopupFocusPropFactory;
  finalFocus?: PopupFocusPropFactory;
}

export interface PopupFocusConformanceTestsConfig {
  /**
   * Render function returned from `createRenderer`.
   */
  render: ReturnType<typeof createRenderer>['render'];
  /**
   * Returns the popup tree. It must render a trigger labeled "Open", spread `initialFocus` and
   * `finalFocus` and `data-testid` on the popup, forward `open` to the root and `keepMounted` to
   * the portal, and render `children` followed by a control labeled "Close" that
   * closes the popup when clicked.
   */
  createComponent: (props: {
    'data-testid': string;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    keepMounted?: boolean;
    initialFocus: FocusPropValue;
    finalFocus: FocusPropValue;
    children: React.ReactNode;
  }) => React.JSX.Element;
  /**
   * Whether the popup accepts `initialFocus`.
   * @default true
   */
  initialFocus?: boolean;
  /**
   * What the popup focuses on open when `initialFocus` isn't set: its first tabbable element
   * (`'content'`), or the popup itself (`'popup'`).
   * @default 'content'
   */
  defaultInitialFocus?: 'content' | 'popup';
  /**
   * The role of the trigger. A `combobox` trigger must come before any other `combobox`; other
   * triggers must be labeled "Open".
   * @default 'button'
   */
  triggerRole?: 'button' | 'combobox' | 'menuitem';
  /**
   * Whether the popup stays mounted (inaccessible) after it closes.
   * @default false
   */
  alwaysMounted?: boolean;
  /**
   * The close type passed to a `finalFocus` function when the "Close" control is clicked with a
   * mouse. Only set it to document a popup whose close control doesn't report the pointer type.
   * @default 'mouse'
   */
  mouseCloseType?: InteractionType;
  /**
   * Whether Tab is trapped inside the open popup (`true`), or moves through it in the order of
   * the trigger (`false`). Leave it unset for popups whose content isn't in the Tab order.
   */
  focusTrap?: boolean;
  /**
   * Where focus goes when the focused element inside the popup is removed: the popup itself
   * (`'popup'`), or a tabbable element inside it (`'tabbable'`). Leave it unset to skip these tests.
   */
  restoreFocus?: 'popup' | 'tabbable';
  /**
   * How the trigger opens the popup: a click, or a right-click that opens a context menu.
   * @default 'click'
   */
  openWith?: 'click' | 'contextmenu';
  /**
   * Whether the implementation focuses immediately after a screen reader press.
   * Set to false only for an implementation with this known limitation.
   * @default true
   */
  immediateScreenReaderFocus?: boolean;
}
