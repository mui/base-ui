import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';
import { expect, vi, describe, it } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { waitSingleFrame } from '#test-utils';
import type { PopupTestConfig } from './popupConformanceTests';
import { REASONS } from '../src/internals/reasons';

type PressType = 'intentional' | 'sloppy';

const OPENING_ORDERS = [
  { order: 'declaration order', reversed: false },
  { order: 'reverse declaration order', reversed: true },
];

/**
 * Escape and outside-press dismissal of a popup, through its public parts.
 * Accepts the same `createComponent` as `popupConformanceTests`.
 */
export function popupDismissConformanceTests(config: PopupDismissTestConfig) {
  const {
    createComponent,
    render,
    alwaysMounted,
    outsidePressEvent,
    getOutsideTarget: getCustomOutsideTarget,
    ignoresElementsAddedWhileOpen = false,
    opensAlongsideOtherInstances = true,
    stacksWithOtherInstances = true,
    triggerMouseAction,
  } = config;
  const getOutsideTarget = getCustomOutsideTarget ?? (() => screen.getByTestId('outside'));

  function Test(props: { root: RootProps; portal?: { container: ShadowRoot } }) {
    return (
      <div>
        {createComponent({
          root: props.root,
          portal: props.portal,
          trigger: { 'data-testid': 'trigger' },
          popup: { 'data-testid': 'popup' },
        })}
        {/* Not focusable, so pressing it doesn't move focus out of the popup. */}
        <div data-testid="outside" style={{ overflowY: 'auto' }}>
          Outside
        </div>
      </div>
    );
  }

  async function renderOpen(root: RootProps = {}) {
    const onOpenChange = vi.fn(root.onOpenChange);
    const view = await render(<Test root={{ defaultOpen: true, ...root, onOpenChange }} />);
    expect(getPopup()).toBeVisible();
    return { ...view, onOpenChange };
  }

  // Opens one instance, then another above it. `reversed` opens the later-declared one first.
  async function renderTwoOpen({ sharedContainer = false, reversed = false } = {}) {
    const onOpenChange = { first: vi.fn(), second: vi.fn() };
    const [earlier, later] = reversed
      ? (['second', 'first'] as const)
      : (['first', 'second'] as const);
    let openLater = () => {};

    function Layers() {
      const container = React.useRef<HTMLDivElement>(null);
      const [open, setOpen] = React.useState({ [earlier]: true, [later]: false });
      openLater = () => setOpen((prev) => ({ ...prev, [later]: true }));
      const instance = (id: 'first' | 'second') =>
        createComponent({
          root: {
            open: open[id],
            onOpenChange: (nextOpen, eventDetails) => {
              onOpenChange[id](nextOpen, eventDetails);
              setOpen((prev) => ({ ...prev, [id]: nextOpen }));
            },
          },
          portal: sharedContainer ? { container } : undefined,
          popup: { 'data-testid': id },
        });
      return (
        <div ref={container}>
          {instance('first')}
          {instance('second')}
        </div>
      );
    }

    await render(<Layers />);
    expect(screen.getByTestId(earlier)).toBeVisible();
    await act(async () => openLater());
    expect(screen.getByTestId(later)).toBeVisible();
    // In browsers, its dismissal starts once the positioner has settled.
    await act(() => waitSingleFrame());
    return {
      earlier,
      later,
      onEarlierOpenChange: onOpenChange[earlier],
      onLaterOpenChange: onOpenChange[later],
    };
  }

  const expectClosedWith = (onOpenChange: OpenChangeSpy, reason: string) => {
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason }));
  };

  // Popups that stay mounted after opening are hidden instead of removed when they close.
  const expectPopupClosed = () => {
    if (alwaysMounted) {
      expect(getPopup()).toBeInaccessible();
    } else {
      expect(getPopup()).toBe(null);
    }
  };

  const pressEscape = () =>
    fireEvent.keyDown(activeElement(ownerDocument(getPopup())) ?? document.body, {
      key: 'Escape',
    });

  describe('Popup dismiss conformance', () => {
    describe('Escape key', () => {
      it('prevents the default action of the Escape key that closes it', async () => {
        const { onOpenChange } = await renderOpen();

        const notCanceled = pressEscape();

        expect(notCanceled).toBe(false);
        expectClosedWith(onOpenChange, REASONS.escapeKey);
        await waitFor(expectPopupClosed);
      });

      it('keeps the default action of an Escape key whose close is canceled', async () => {
        const { onOpenChange } = await renderOpen({
          onOpenChange: (open, eventDetails) => eventDetails.cancel(),
        });

        const notCanceled = pressEscape();
        await flushMicrotasks();

        expectClosedWith(onOpenChange, REASONS.escapeKey);
        expect(notCanceled).toBe(true);
        expect(getPopup()).toBeVisible();
      });
    });

    it.skipIf(!opensAlongsideOtherInstances).each(OPENING_ORDERS)(
      'closes only the later of two instances opened in $order on Escape, and the earlier on the next',
      async ({ reversed }) => {
        const { onEarlierOpenChange, onLaterOpenChange } = await renderTwoOpen({ reversed });

        fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
        expectClosedWith(onLaterOpenChange, REASONS.escapeKey);
        expect(onEarlierOpenChange).not.toHaveBeenCalled();
        await flushMicrotasks();

        fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
        expectClosedWith(onEarlierOpenChange, REASONS.escapeKey);
      },
    );

    describe('IME composition', () => {
      it('dismisses after a composition is dropped without compositionend', async () => {
        const { user, onOpenChange } = await renderOpen();

        fireEvent.compositionStart(getPopup()!);
        await user.keyboard('[Escape]');

        expectClosedWith(onOpenChange, REASONS.escapeKey);
        await waitFor(expectPopupClosed);
      });

      it.each([
        { name: 'isComposing', isComposing: true, keyCode: 27 },
        { name: 'keyCode 229', isComposing: false, keyCode: 229 },
      ])('preserves the popup for an IME Escape identified by $name', async (event) => {
        const { onOpenChange } = await renderOpen();
        const popup = getPopup()!;

        fireEvent.keyDown(activeElement(ownerDocument(popup))!, {
          key: 'Escape',
          isComposing: event.isComposing,
          keyCode: event.keyCode,
        });
        await flushMicrotasks();

        expect(popup).toBeVisible();
        expect(onOpenChange).not.toHaveBeenCalled();
      });

      it.each([
        // Safari fires `compositionend` right before the `keydown` that ends the composition.
        {
          name: 'preserves a reopened popup when the composition ends right before the Escape',
          endWhileClosed: false,
          closes: false,
        },
        {
          name: 'dismisses a reopened popup when the composition ended while it was closed',
          endWhileClosed: true,
          closes: true,
        },
      ])('$name', async ({ endWhileClosed, closes }) => {
        const onOpenChange = vi.fn();
        const renderRoot = (open: boolean) => <Test root={{ open, onOpenChange }} />;
        const { rerender } = await render(renderRoot(true));

        fireEvent.compositionStart(document.body);
        await rerender(renderRoot(false));
        if (endWhileClosed) {
          fireEvent.compositionEnd(document.body);
        }
        await rerender(renderRoot(true));
        expect(getPopup()).toBeVisible();
        if (!endWhileClosed) {
          fireEvent.compositionEnd(document.body);
        }

        pressEscape();
        await flushMicrotasks();

        expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
      });
    });

    describe('outside press', () => {
      if (outsidePressEvent === false) {
        it('stays open on an outside click', async () => {
          const { user, onOpenChange } = await renderOpen();

          await user.click(getOutsideTarget());

          expect(onOpenChange).not.toHaveBeenCalled();
          expect(getPopup()).toBeVisible();
        });
        return;
      }

      const { mouse, touch } = outsidePressEvent;

      function pressMouse(target: Element, init: { button?: number } = {}) {
        fireEvent.pointerDown(target, { pointerType: 'mouse', button: 0, ...init });
        fireEvent.mouseDown(target, init);
      }

      function clickMouse(target: Element) {
        pressMouse(target);
        fireEvent.pointerUp(target, { pointerType: 'mouse' });
        fireEvent.mouseUp(target);
        fireEvent.click(target, { detail: 1 });
      }

      it('closes on an outside click', async () => {
        const { user, onOpenChange } = await renderOpen();

        await user.click(getOutsideTarget());

        expectClosedWith(onOpenChange, REASONS.outsidePress);
      });

      it('stays open on a click inside the popup', async () => {
        const { onOpenChange } = await renderOpen();

        clickMouse(getPopup()!);
        await flushMicrotasks();

        expect(onOpenChange).not.toHaveBeenCalled();
        expect(getPopup()).toBeVisible();
      });

      it('closes on an outside press that a listener on its target stops', async () => {
        const { onOpenChange } = await renderOpen();
        const outside = getOutsideTarget();
        const stop = (event: Event) => event.stopPropagation();
        ['pointerdown', 'mousedown', 'click'].forEach((type) => {
          outside.addEventListener(type, stop);
        });

        clickMouse(outside);

        expectClosedWith(onOpenChange, REASONS.outsidePress);
      });

      it.skipIf(mouse !== 'intentional')(
        'stays open on a click inside after an outside click is stopped before its target',
        async () => {
          const { onOpenChange } = await renderOpen();
          // Another document capture listener, like a drag library's after a drop, stops the click
          // after the popup has seen it but before it reaches its target.
          document.addEventListener('click', (event) => event.stopPropagation(), {
            capture: true,
            once: true,
          });
          clickMouse(document.body);
          await flushMicrotasks();
          expect(onOpenChange).not.toHaveBeenCalled();

          // This click bubbles to the body, where the stopped click was headed.
          clickMouse(getPopup()!);
          await flushMicrotasks();

          expect(onOpenChange).not.toHaveBeenCalled();
          expect(getPopup()).toBeVisible();
        },
      );

      it.skipIf(getCustomOutsideTarget !== undefined).each([
        { name: 'stays open', on: 'the scrollbar', offsetX: 95, closes: false },
        { name: 'closes', on: 'the content', offsetX: 50, closes: true },
      ])('$name on a press on $on of a scrolling outside element', async ({ offsetX, closes }) => {
        const { onOpenChange } = await renderOpen();
        const outside = getOutsideTarget();
        // Headless browsers draw no scrollbars, so this lays out a 10px wide vertical one.
        Object.defineProperties(outside, {
          clientWidth: { value: 90 },
          offsetWidth: { value: 100 },
          clientHeight: { value: 100 },
          scrollHeight: { value: 300 },
        });
        const fire = (type: string, EventType: typeof MouseEvent, init: object = {}) => {
          const event = new EventType(type, { bubbles: true, cancelable: true, ...init });
          Object.defineProperty(event, 'offsetX', { value: offsetX });
          fireEvent(outside, event);
        };
        const PointerEventType = typeof PointerEvent === 'undefined' ? MouseEvent : PointerEvent;

        fire('pointerdown', PointerEventType, { pointerType: 'mouse', button: 0 });
        fire('mousedown', MouseEvent);
        fire('pointerup', PointerEventType, { pointerType: 'mouse' });
        fire('mouseup', MouseEvent);
        fire('click', MouseEvent, { detail: 1 });

        expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
      });

      it.skipIf(getCustomOutsideTarget !== undefined).each([
        {
          name: 'another element in the same shadow root',
          getTarget: (shadowRoot: ShadowRoot) =>
            shadowRoot.querySelector('[data-testid="outside"]')!,
        },
        { name: 'the page outside the shadow root', getTarget: () => document.body },
      ])('closes on a press on $name when rendered in a shadow root', async ({ getTarget }) => {
        const host = document.body.appendChild(document.createElement('div'));
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const container = shadowRoot.appendChild(document.createElement('div'));
        const onOpenChange = vi.fn();
        // Pressing the trigger makes it the active one, which the dismissal reports.
        const opensOnPress = triggerMouseAction === 'click';

        try {
          await render(
            <Test
              root={{ defaultOpen: !opensOnPress, onOpenChange }}
              portal={{ container: shadowRoot }}
            />,
            { container },
          );
          const trigger = shadowRoot.querySelector('[data-testid="trigger"]')!;
          if (opensOnPress) {
            clickMouse(trigger);
          }
          await waitFor(() => {
            expect(shadowRoot.querySelector('[data-testid="popup"]')).not.toBe(null);
          });
          expect(shadowRoot.querySelector('[data-testid="popup"]')).toBeVisible();
          onOpenChange.mockClear();

          clickMouse(getTarget(shadowRoot));

          expectClosedWith(onOpenChange, REASONS.outsidePress);
          expect(onOpenChange.mock.calls[0][1].trigger).toBe(trigger);
        } finally {
          await act(async () => host.remove());
        }
      });

      it('registers its document touch listeners as passive', async () => {
        const addEventListener = vi.spyOn(document, 'addEventListener');
        await renderOpen();

        const touchListeners = addEventListener.mock.calls.filter(([type]) =>
          type.startsWith('touch'),
        );
        expect(new Set(touchListeners.map(([type]) => type))).toEqual(
          new Set(['touchstart', 'touchmove', 'touchend']),
        );
        // A non-passive document listener makes the browser wait for it before scrolling.
        expect(
          touchListeners.filter(
            ([, , options]) => !(typeof options === 'object' && options.passive),
          ),
        ).toEqual([]);
      });

      it('does not cancel the default action of an outside touchmove', async () => {
        await renderOpen();
        const outside = getOutsideTarget();
        startTouch(outside);
        const moved = createTouch(outside, 12);

        const notCanceled = fireEvent.touchMove(outside, {
          cancelable: true,
          touches: [moved],
          changedTouches: [moved],
        });

        expect(notCanceled).toBe(true);
      });

      it.skipIf(!ignoresElementsAddedWhileOpen)(
        'stays open on a click on an element added to the page while open',
        async () => {
          const { user, onOpenChange } = await renderOpen();
          const added = document.createElement('div');
          document.body.append(added);

          try {
            await user.click(added);
            expect(onOpenChange).not.toHaveBeenCalled();
          } finally {
            added.remove();
          }
        },
      );

      it.skipIf(!opensAlongsideOtherInstances || !stacksWithOtherInstances).each(
        OPENING_ORDERS.flatMap(({ order, reversed }) => [
          {
            name: 'keeps both open',
            pressed: 'later' as const,
            closesLater: false,
            order,
            reversed,
          },
          {
            name: 'closes the later',
            pressed: 'earlier' as const,
            closesLater: true,
            order,
            reversed,
          },
        ]),
      )(
        '$name on a press inside the $pressed of two instances opened in $order',
        async ({ pressed, closesLater, reversed }) => {
          const view = await renderTwoOpen({ reversed });

          clickMouse(screen.getByTestId(view[pressed]));
          await flushMicrotasks();

          expect(view.onEarlierOpenChange).not.toHaveBeenCalled();
          expect(view.onLaterOpenChange).toHaveBeenCalledTimes(closesLater ? 1 : 0);
        },
      );

      describe.skipIf(
        !opensAlongsideOtherInstances || !stacksWithOtherInstances || touch !== 'sloppy',
      )('touch ownership in a shared portal container', () => {
        it.each(
          OPENING_ORDERS.flatMap(({ order, reversed }) => [
            {
              pressed: 'later' as const,
              phase: 'touchmove',
              distance: 12,
              closes: false,
              order,
              reversed,
            },
            {
              pressed: 'earlier' as const,
              phase: 'touchmove',
              distance: 12,
              closes: true,
              order,
              reversed,
            },
            {
              pressed: 'later' as const,
              phase: 'touchend',
              distance: 6,
              closes: false,
              order,
              reversed,
            },
            {
              pressed: 'earlier' as const,
              phase: 'touchend',
              distance: 6,
              closes: true,
              order,
              reversed,
            },
          ]),
        )(
          'closes only the later on $phase inside the $pressed of two instances opened in $order',
          async ({ pressed, phase, distance, closes, reversed }) => {
            const view = await renderTwoOpen({ sharedContainer: true, reversed });
            const { onEarlierOpenChange, onLaterOpenChange } = view;
            const target = screen.getByTestId(view[pressed]);

            startTouch(target);
            const moved = moveTouch(target, distance);
            if (phase === 'touchend') {
              fireEvent.touchEnd(target, { touches: [], changedTouches: [moved] });
            }
            await flushMicrotasks();

            expect(onEarlierOpenChange).not.toHaveBeenCalled();
            expect(onLaterOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );
      });

      if (mouse === 'sloppy') {
        it('closes on the outside mouse press, before its click', async () => {
          const { onOpenChange } = await renderOpen();

          pressMouse(getOutsideTarget());

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });
      } else {
        it('closes on the click of an outside mouse press, not on the press', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(outside);
          expect(onOpenChange).not.toHaveBeenCalled();
          fireEvent.mouseUp(outside);
          fireEvent.click(outside, { detail: 1 });

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('stays open when a press starts inside and is released outside', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(getPopup()!);
          fireEvent.pointerUp(outside, { pointerType: 'mouse' });
          fireEvent.mouseUp(outside);
          // The browser fires the click on the common ancestor of the press and release targets.
          fireEvent.click(document.body, { detail: 1 });
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('stays open when a press starts outside and is released inside', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(outside);
          fireEvent.pointerUp(getPopup()!, { pointerType: 'mouse' });
          fireEvent.mouseUp(getPopup()!);
          fireEvent.click(document.body, { detail: 1 });
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('ignores only the first outside click after a press is dragged out', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(getPopup()!);
          fireEvent.mouseUp(outside);
          // Clicks inside neither close nor use up the ignored click.
          fireEvent.click(getPopup()!);
          fireEvent.click(outside);
          expect(onOpenChange).not.toHaveBeenCalled();

          fireEvent.click(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('stays open on the rest of the press that opened it', async () => {
          const onOpenChange = vi.fn();

          function OpenOnPress() {
            const [open, setOpen] = React.useState(false);
            return (
              <React.Fragment>
                <button data-testid="opener" onPointerDown={() => setOpen(true)} />
                <Test
                  root={{
                    open,
                    onOpenChange: (nextOpen, eventDetails) => {
                      onOpenChange(nextOpen, eventDetails);
                      setOpen(nextOpen);
                    },
                  }}
                />
              </React.Fragment>
            );
          }

          await render(<OpenOnPress />);
          const opener = screen.getByTestId('opener');
          fireEvent.pointerDown(opener, { pointerType: 'mouse', button: 0 });
          expect(getPopup()).toBeVisible();
          // The compatibility mouse events of the press arrive after the popup opened.
          fireEvent.mouseDown(opener);
          fireEvent.mouseUp(opener);
          fireEvent.click(opener, { detail: 1 });
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(getOutsideTarget());
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it.each([
          { name: 'a keyboard', pointerType: undefined, pressInsideFirst: false },
          // Android assistive technology reports a pointer type with no press behind it.
          { name: 'an assistive technology', pointerType: 'mouse', pressInsideFirst: false },
          { name: 'a scripted', pointerType: undefined, pressInsideFirst: true },
        ])(
          'closes on $name outside click without a press',
          async ({ pointerType, pressInsideFirst }) => {
            const { onOpenChange } = await renderOpen();
            if (pressInsideFirst) {
              clickMouse(getPopup()!);
            }
            const click = new MouseEvent('click', { bubbles: true, detail: 0 });
            if (pointerType) {
              Object.defineProperty(click, 'pointerType', { value: pointerType });
            }

            fireEvent(getOutsideTarget(), click);

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          },
        );

        it('closes on an outside click whose press had only a pointerdown', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          fireEvent.pointerDown(outside, { pointerType: 'mouse', button: 0 });
          fireEvent.click(outside, { detail: 1 });

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        describe('after a press inside whose default is prevented', () => {
          // Such as a scrubber, which may lock the pointer so that no click follows.
          async function renderWithPreventedPress() {
            const view = await renderOpen();
            getPopup()!.addEventListener('pointerdown', (event) => event.preventDefault());
            pressMouse(getPopup()!);
            return view;
          }

          const waitTick = () =>
            act(async () => {
              await new Promise((resolve) => {
                setTimeout(resolve, 0);
              });
            });

          it.each([
            {
              name: 'released',
              end: (target: Element) => {
                fireEvent.pointerUp(target, { pointerType: 'mouse' });
                fireEvent.mouseUp(target);
              },
            },
            {
              name: 'canceled',
              end: (target: Element) => fireEvent.pointerCancel(target, { pointerType: 'mouse' }),
            },
          ])(
            'ignores only an outside click right after the press is $name outside',
            async ({ end }) => {
              const { onOpenChange } = await renderWithPreventedPress();
              const outside = getOutsideTarget();
              end(outside);

              fireEvent.click(outside);
              expect(onOpenChange).not.toHaveBeenCalled();

              await waitTick();
              fireEvent.click(outside);
              expectClosedWith(onOpenChange, REASONS.outsidePress);
            },
          );

          it('closes on the next outside click when no click follows the release', async () => {
            const { onOpenChange } = await renderWithPreventedPress();
            const outside = getOutsideTarget();
            fireEvent.pointerUp(outside, { pointerType: 'mouse' });
            fireEvent.mouseUp(outside);
            await waitTick();

            // A click without a press of its own, which a new press would not explain away.
            fireEvent.click(outside);

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          });
        });

        it.each([
          // The trailing click of a press that began before the popup opened, such as a menu
          // item activated by drag-release.
          { name: 'no press', press: () => {} },
          {
            name: 'a secondary-button press',
            press: (target: Element) => pressMouse(target, { button: 2 }),
          },
          {
            name: 'a canceled press',
            press: (target: Element) => {
              pressMouse(target);
              fireEvent.pointerCancel(target, { pointerType: 'mouse' });
            },
          },
        ])('stays open on an outside click after $name while open', async ({ press }) => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          press(outside);
          fireEvent.click(outside, { detail: 1 });
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });
      }

      if (touch === 'intentional') {
        function tapOutside() {
          const outside = getOutsideTarget();
          fireEvent.pointerDown(outside, { pointerType: 'touch', button: 0 });
          const point = startTouch(outside);
          fireEvent.pointerUp(outside, { pointerType: 'touch' });
          fireEvent.touchEnd(outside, { touches: [], changedTouches: [point] });
          fireEvent.mouseDown(outside);
          fireEvent.mouseUp(outside);
          fireEvent(
            outside,
            new PointerEvent('click', {
              bubbles: true,
              cancelable: true,
              pointerType: 'touch',
              detail: 1,
            }),
          );
        }

        it('closes on the click after an outside tap, not on its touch or compatibility mouse events', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();
          fireEvent.pointerDown(outside, { pointerType: 'touch', button: 0 });
          const point = startTouch(outside);
          fireEvent.pointerUp(outside, { pointerType: 'touch' });
          fireEvent.touchEnd(outside, { touches: [], changedTouches: [point] });
          fireEvent.mouseDown(outside);
          fireEvent.mouseUp(outside);
          expect(onOpenChange).not.toHaveBeenCalled();
          expect(getPopup()).toBeVisible();

          fireEvent(
            outside,
            new PointerEvent('click', {
              bubbles: true,
              cancelable: true,
              pointerType: 'touch',
              detail: 1,
            }),
          );

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it.each([
          { name: 'scrolls', distance: 12 },
          { name: 'is canceled', distance: 0 },
        ])(
          'stays open when an outside touch $name, then dismisses on a fresh tap',
          async ({ distance }) => {
            const { onOpenChange } = await renderOpen();
            const outside = getOutsideTarget();
            fireEvent.pointerDown(outside, { pointerType: 'touch', button: 0 });
            startTouch(outside);
            const point = moveTouch(outside, distance);
            fireEvent.pointerCancel(outside, { pointerType: 'touch' });
            fireEvent.touchCancel(outside, { touches: [], changedTouches: [point] });
            await flushMicrotasks();
            expect(onOpenChange).not.toHaveBeenCalled();
            expect(getPopup()).toBeVisible();

            tapOutside();

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          },
        );
      }

      if (touch === 'sloppy') {
        it('closes as soon as an outside touch moves more than 10px', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          startTouch(outside);
          moveTouch(outside, 6);
          expect(onOpenChange).not.toHaveBeenCalled();
          moveTouch(outside, 12);

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it.each([
          { name: 'closes', distance: 6, closes: true },
          { name: 'stays open', distance: 4, closes: false },
        ])(
          '$name when an outside touch that moved $distance px ends',
          async ({ distance, closes }) => {
            const { onOpenChange } = await renderOpen();
            const outside = getOutsideTarget();

            startTouch(outside);
            const moved = moveTouch(outside, distance);
            expect(onOpenChange).not.toHaveBeenCalled();
            fireEvent.touchEnd(outside, { touches: [], changedTouches: [moved] });

            expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );

        it.each([{ distance: 6 }, { distance: 12 }])(
          'ignores a touch that began before the popup reopened and moves $distance px',
          async ({ distance }) => {
            const onOpenChange = vi.fn();
            const renderRoot = (open: boolean) => <Test root={{ open, onOpenChange }} />;
            const { rerender } = await render(renderRoot(true));
            const outside = getOutsideTarget();
            startTouch(outside);
            await rerender(renderRoot(false));
            await rerender(renderRoot(true));
            expect(getPopup()).toBeVisible();

            const moved = moveTouch(outside, distance);
            fireEvent.touchEnd(outside, { touches: [], changedTouches: [moved] });
            expect(onOpenChange).not.toHaveBeenCalled();

            startTouch(outside);
            moveTouch(outside, 12);
            expectClosedWith(onOpenChange, REASONS.outsidePress);
          },
        );

        it('closes on the mouse event that follows an outside tap, not on its pointerdown', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          // A touch that turns into a scroll starts the same way, so this must not close.
          fireEvent.pointerDown(outside, { pointerType: 'touch', button: 0 });
          const start = startTouch(outside);
          expect(onOpenChange).not.toHaveBeenCalled();
          fireEvent.touchEnd(outside, { touches: [], changedTouches: [start] });
          fireEvent.mouseDown(outside);

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it.each([
          { name: 'closes', heldFor: 999, closes: true },
          { name: 'stays open', heldFor: 1000, closes: false },
        ])(
          '$name on a mouse event $heldFor ms into an outside touch that has not ended',
          async ({ heldFor, closes }) => {
            const { onOpenChange } = await renderOpen();
            const outside = getOutsideTarget();
            vi.useFakeTimers();

            try {
              startTouch(outside);
              vi.advanceTimersByTime(heldFor);
              fireEvent.mouseDown(outside);
            } finally {
              vi.useRealTimers();
            }

            expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );

        it('stays open when a touch that starts inside the popup moves away', async () => {
          const { onOpenChange } = await renderOpen();
          const popup = getPopup()!;

          startTouch(popup);
          moveTouch(popup, 12);

          expect(onOpenChange).not.toHaveBeenCalled();
        });
      }
    });
  });
}

function createTouch(target: Element, clientX: number) {
  const init = { identifier: 1, target, clientX, clientY: 0 };
  return typeof Touch === 'undefined' ? init : new Touch(init);
}

function startTouch(target: Element) {
  const start = createTouch(target, 0);
  fireEvent.touchStart(target, { touches: [start], changedTouches: [start] });
  return start;
}

function moveTouch(target: Element, distance: number) {
  const moved = createTouch(target, distance);
  fireEvent.touchMove(target, { touches: [moved], changedTouches: [moved] });
  return moved;
}

function getPopup() {
  return screen.queryByTestId('popup');
}

type OpenChangeSpy = ReturnType<typeof vi.fn>;

interface RootProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (
    open: boolean,
    eventDetails: { reason: string; cancel: () => void; preventUnmountOnClose: () => void },
  ) => void;
}

export interface PopupDismissTestConfig extends Pick<
  PopupTestConfig,
  'createComponent' | 'render' | 'alwaysMounted' | 'triggerMouseAction'
> {
  /**
   * How a mouse and a touch press outside the popup dismiss it, or `false` when they don't.
   * `sloppy` dismisses on the press; `intentional` waits for a click whose press began while open.
   */
  outsidePressEvent: { mouse: PressType; touch: PressType } | false;
  /**
   * The element a press outside the popup lands on.
   * @default an unfocusable element rendered after the component
   */
  getOutsideTarget?: () => Element;
  /**
   * Whether a press on an element added to the page while the popup is open, such as a
   * third-party widget, is ignored.
   * @default false
   */
  ignoresElementsAddedWhileOpen?: boolean;
  /**
   * Whether an instance can open while another one is open.
   * @default true
   */
  opensAlongsideOtherInstances?: boolean;
  /**
   * Whether two instances can be open at once without a modal layer, so a press inside the later
   * one keeps the earlier one open.
   * @default true
   */
  stacksWithOtherInstances?: boolean;
}
