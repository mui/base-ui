import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';
import { afterEach, expect, vi, describe, it } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { wait, waitSingleFrame, fireTouch } from '#test-utils';
import { createExpectPopupClosed, getPopup } from './popupConformanceTests';
import type { PopupTestConfig, RootProps } from './popupConformanceTests';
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
    getInsideTarget = () => getPopup()!,
    ignoresElementsAddedWhileOpen = false,
    opensAlongsideOtherInstances = true,
    stacksWithOtherInstances = true,
    triggerMouseAction,
    reportsTrigger = true,
    dismissesBeforeMount = true,
    swipeGesture = false,
  } = config;
  // A context menu that opens without a right-click ignores outside presses for a moment, so it's
  // opened the way users open it.
  const opensWithRightClick = triggerMouseAction === 'contextmenu';
  const getOutsideTarget = getCustomOutsideTarget ?? (() => screen.getByTestId('outside'));

  function Test(props: {
    root: RootProps;
    portal?: { container: HTMLElement | ShadowRoot | null };
  }) {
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
    let opened = !opensWithRightClick;
    const onOpenChange = vi.fn<NonNullable<RootProps['onOpenChange']>>((open, eventDetails) => {
      if (opened) {
        root.onOpenChange?.(open, eventDetails);
      }
    });
    const view = await render(
      <Test root={{ defaultOpen: !opensWithRightClick, ...root, onOpenChange }} />,
    );
    if (opensWithRightClick) {
      rightClick(screen.getByTestId('trigger'));
      await flushMicrotasks();
      onOpenChange.mockClear();
      opened = true;
    }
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

  const expectPopupClosed = createExpectPopupClosed(alwaysMounted);

  const pressEscape = () =>
    fireEvent.keyDown(activeElement(ownerDocument(getPopup())) ?? document.body, {
      key: 'Escape',
    });

  /** Presses Escape on the body, after focus settles, so only document listeners receive it. */
  async function pressEscapeWithNothingFocused() {
    // Let focus moves scheduled by an opening or closing popup run first, so they don't undo the
    // blur.
    await act(async () => {
      await waitSingleFrame();
      await waitSingleFrame();
    });
    await act(async () => {
      (activeElement(document) as HTMLElement | null)?.blur();
    });
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    // Focus returns to the trigger in a microtask after the close.
    await flushMicrotasks();
  }

  describe('Popup dismiss conformance', () => {
    describe('Escape key', () => {
      it('prevents the default action of the Escape key that closes it', async () => {
        const { onOpenChange } = await renderOpen();

        const notCanceled = pressEscape();

        expect(notCanceled).toBe(false);
        expectClosedWith(onOpenChange, REASONS.escapeKey);
        await waitFor(expectPopupClosed);
      });

      it('passes the Escape keydown to onOpenChange', async () => {
        const { onOpenChange } = await renderOpen();
        const event = new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        });

        fireEvent(activeElement(ownerDocument(getPopup())) ?? document.body, event);

        expectClosedWith(onOpenChange, REASONS.escapeKey);
        expect(onOpenChange.mock.calls[0][1].event).toBe(event);
      });

      it('closes on an Escape that reaches the document while nothing is focused', async () => {
        const { onOpenChange } = await renderOpen();

        await pressEscapeWithNothingFocused();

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

    it.skipIf(opensWithRightClick || !dismissesBeforeMount)(
      'reports an Escape while the portal has no container yet',
      async () => {
        const onOpenChange = vi.fn();
        await render(
          <Test root={{ defaultOpen: true, onOpenChange }} portal={{ container: null }} />,
        );
        expect(getPopup()).toBe(null);

        // A parent popup can have focus.
        fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

        expectClosedWith(onOpenChange, REASONS.escapeKey);
      },
    );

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

    it.skipIf(!opensAlongsideOtherInstances).each(OPENING_ORDERS)(
      'closes only the later of two instances opened in $order on an Escape that reaches the document while nothing is focused, and the earlier on the next',
      async ({ reversed }) => {
        const { onEarlierOpenChange, onLaterOpenChange } = await renderTwoOpen({ reversed });

        await pressEscapeWithNothingFocused();
        expectClosedWith(onLaterOpenChange, REASONS.escapeKey);
        expect(onEarlierOpenChange).not.toHaveBeenCalled();

        await pressEscapeWithNothingFocused();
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

      it('dismisses on an Escape after the composition ends', async () => {
        const { onOpenChange } = await renderOpen();
        const target = activeElement(ownerDocument(getPopup()))!;

        fireEvent.compositionStart(target);
        fireEvent.keyDown(target, { key: 'Escape', isComposing: true });
        fireEvent.compositionEnd(target);
        // The composition stays pending for up to 5ms after it ends.
        await act(() => wait(10));
        expect(onOpenChange).not.toHaveBeenCalled();

        pressEscape();

        expectClosedWith(onOpenChange, REASONS.escapeKey);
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

      function pressMouse(
        target: Element,
        init: { button?: number } = {},
        pointerType: 'mouse' | 'pen' = 'mouse',
      ) {
        fireEvent.pointerDown(target, { pointerType, button: 0, ...init });
        fireEvent.mouseDown(target, init);
      }

      // A pen follows the mouse policy, even where touch differs.
      const MOUSE_POINTER_TYPES = [{ pointerType: 'mouse' }, { pointerType: 'pen' }] as const;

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

        clickMouse(getInsideTarget());
        await flushMicrotasks();

        expect(onOpenChange).not.toHaveBeenCalled();
        expect(getPopup()).toBeVisible();
      });

      describe('same-origin iframes', () => {
        const frames: HTMLIFrameElement[] = [];

        afterEach(() => {
          frames.splice(0).forEach((frame) => frame.remove());
        });

        async function addFrame(parent: Element) {
          const frame = parent.ownerDocument.createElement('iframe');
          frames.push(frame);
          const loaded = new Promise((resolve) => {
            frame.addEventListener('load', resolve, { once: true });
          });
          parent.append(frame);
          await loaded;
          return frame;
        }

        function addFrameButton(frame: HTMLIFrameElement) {
          const doc = frame.contentDocument!;
          const button = doc.createElement('button');
          doc.body.append(button);
          return button;
        }

        it.skipIf(getCustomOutsideTarget !== undefined).each([
          { name: 'on the page before it opened', addWhileOpen: false },
          { name: 'added to the page while open', addWhileOpen: true },
        ])('closes on a click inside an iframe $name', async ({ addWhileOpen }) => {
          const frameBefore = addWhileOpen ? null : await addFrame(document.body);
          const { onOpenChange } = await renderOpen();
          const frame = frameBefore ?? (await addFrame(getOutsideTarget()));

          clickMouse(addFrameButton(frame));

          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it.skipIf(getCustomOutsideTarget !== undefined)(
          'closes on a click inside an iframe nested in another iframe',
          async () => {
            const { onOpenChange } = await renderOpen();
            const frame = await addFrame(getOutsideTarget());
            const nestedFrame = await addFrame(frame.contentDocument!.body);

            clickMouse(addFrameButton(nestedFrame));

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          },
        );

        it('stays open on a click inside an iframe that the popup contains', async () => {
          const { onOpenChange } = await renderOpen();
          const frame = await addFrame(getInsideTarget());

          clickMouse(addFrameButton(frame));
          await flushMicrotasks();

          expect(onOpenChange).not.toHaveBeenCalled();
          expect(getPopup()).toBeVisible();
        });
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

      it.skipIf(opensWithRightClick || getCustomOutsideTarget !== undefined)(
        'does not throw when an ancestor unmounts it during an outside press',
        async () => {
          const onError = vi.fn((event: ErrorEvent) => event.preventDefault());

          function App() {
            const [mounted, setMounted] = React.useState(true);
            const unmount = () => ReactDOM.flushSync(() => setMounted(false));
            return (
              <div
                onPointerDownCapture={mouse === 'sloppy' ? unmount : undefined}
                onClickCapture={mouse === 'sloppy' ? undefined : unmount}
              >
                {mounted && <Test root={{ defaultOpen: true }} />}
                <div data-testid="sibling" />
              </div>
            );
          }

          await render(<App />);
          expect(getPopup()).toBeVisible();
          window.addEventListener('error', onError);
          try {
            clickMouse(screen.getByTestId('sibling'));
          } finally {
            window.removeEventListener('error', onError);
          }

          expect(getPopup()).toBe(null);
          expect(onError).not.toHaveBeenCalled();
        },
      );

      it.skipIf(mouse !== 'intentional')(
        'closes on an outside press that moves its portal to another container',
        async () => {
          const onOpenChange = vi.fn();
          const containers = [document.createElement('div'), document.createElement('div')];
          document.body.append(...containers);

          function App() {
            const [index, setIndex] = React.useState(0);
            return (
              <div onPointerDown={() => ReactDOM.flushSync(() => setIndex(1))}>
                <Test
                  root={{ defaultOpen: true, onOpenChange }}
                  portal={{ container: containers[index] }}
                />
              </div>
            );
          }

          try {
            await render(<App />);
            expect(containers[0]).toContainElement(getPopup());

            fireEvent.pointerDown(getOutsideTarget(), { pointerType: 'mouse', button: 0 });
            expect(containers[1]).toContainElement(getPopup());
            // A backdrop moves along, so it's another element now.
            const outside = getOutsideTarget();
            fireEvent.mouseDown(outside);
            fireEvent.pointerUp(outside, { pointerType: 'mouse' });
            fireEvent.mouseUp(outside);
            fireEvent.click(outside, { detail: 1 });

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          } finally {
            containers.forEach((container) => container.remove());
          }
        },
      );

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
          clickMouse(getInsideTarget());
          await flushMicrotasks();

          expect(onOpenChange).not.toHaveBeenCalled();
          expect(getPopup()).toBeVisible();
        },
      );

      // Headless browsers draw no scrollbars, so these lay out a 10px wide one.
      const SCROLLBAR_LAYOUTS = {
        vertical: { clientWidth: 90, clientHeight: 100, scrollWidth: 90, scrollHeight: 300 },
        horizontal: { clientWidth: 100, clientHeight: 90, scrollWidth: 300, scrollHeight: 90 },
      };

      it.skipIf(getCustomOutsideTarget !== undefined).each([
        { name: 'stays open', on: 'a vertical scrollbar', layout: 'vertical', offset: [95, 50] },
        {
          name: 'stays open',
          on: 'a left vertical scrollbar in RTL',
          layout: 'vertical',
          direction: 'rtl',
          offset: [5, 50],
        },
        {
          name: 'stays open',
          on: 'a horizontal scrollbar',
          layout: 'horizontal',
          offset: [50, 95],
        },
        {
          name: 'closes',
          on: 'the right border of a clipped element',
          layout: 'vertical',
          overflow: 'hidden',
          offset: [95, 50],
        },
        {
          name: 'closes',
          on: 'the bottom border of an element with visible overflow',
          layout: 'horizontal',
          overflow: 'visible',
          offset: [50, 95],
        },
        { name: 'closes', on: 'the content beside a vertical scrollbar', layout: 'vertical' },
        {
          name: 'closes',
          on: 'the content beside a left vertical scrollbar in RTL',
          layout: 'vertical',
          direction: 'rtl',
        },
        { name: 'closes', on: 'the content above a horizontal scrollbar', layout: 'horizontal' },
        {
          name: 'closes',
          on: 'the border beside visible overflow',
          layout: 'vertical',
          overflow: 'visible',
          offset: [95, 50],
        },
      ] as Array<{
        name: string;
        on: string;
        layout: keyof typeof SCROLLBAR_LAYOUTS;
        direction?: 'ltr' | 'rtl';
        overflow?: string;
        offset?: [number, number];
      }>)(
        '$name on a press on $on outside the popup',
        async ({
          name,
          layout,
          overflow = 'auto',
          direction = 'ltr',
          offset: [offsetX, offsetY] = [50, 50],
        }) => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget() as HTMLElement;
          const { clientWidth, clientHeight, scrollWidth, scrollHeight } =
            SCROLLBAR_LAYOUTS[layout];
          outside.style.overflow = overflow;
          outside.style.direction = direction;
          Object.defineProperties(outside, {
            clientWidth: { value: clientWidth },
            offsetWidth: { value: 100 },
            clientHeight: { value: clientHeight },
            offsetHeight: { value: 100 },
            scrollWidth: { value: scrollWidth },
            scrollHeight: { value: scrollHeight },
          });
          const fire = (type: string, EventType: typeof MouseEvent, init: object = {}) => {
            const event = new EventType(type, { bubbles: true, cancelable: true, ...init });
            Object.defineProperties(event, {
              offsetX: { value: offsetX },
              offsetY: { value: offsetY },
            });
            fireEvent(outside, event);
          };
          const PointerEventType = typeof PointerEvent === 'undefined' ? MouseEvent : PointerEvent;

          fire('pointerdown', PointerEventType, { pointerType: 'mouse', button: 0 });
          fire('mousedown', MouseEvent);
          fire('pointerup', PointerEventType, { pointerType: 'mouse' });
          fire('mouseup', MouseEvent);
          fire('click', MouseEvent, { detail: 1 });

          expect(onOpenChange).toHaveBeenCalledTimes(name === 'closes' ? 1 : 0);
        },
      );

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
        const opensOnPress = triggerMouseAction !== 'hover';

        try {
          await render(
            <Test
              root={{ defaultOpen: !opensOnPress, onOpenChange }}
              portal={{ container: shadowRoot }}
            />,
            { container },
          );
          const trigger = shadowRoot.querySelector('[data-testid="trigger"]')!;
          if (opensWithRightClick) {
            rightClick(trigger);
          } else if (opensOnPress) {
            clickMouse(trigger);
          }
          await waitFor(() => {
            expect(shadowRoot.querySelector('[data-testid="popup"]')).not.toBe(null);
          });
          expect(shadowRoot.querySelector('[data-testid="popup"]')).toBeVisible();
          onOpenChange.mockClear();

          clickMouse(getTarget(shadowRoot));

          expectClosedWith(onOpenChange, REASONS.outsidePress);
          expect(onOpenChange.mock.calls[0][1].trigger).toBe(reportsTrigger ? trigger : undefined);
        } finally {
          await act(async () => host.remove());
        }
      });

      it.skipIf(swipeGesture)('registers its document touch listeners as passive', async () => {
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

        const notCanceled = fireTouch(outside, 'touchmove', {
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

      it.skipIf(!ignoresElementsAddedWhileOpen || getCustomOutsideTarget !== undefined)(
        'distinguishes new content in an existing page section from an injected widget',
        async () => {
          const { onOpenChange } = await renderOpen();
          const widget = document.body.appendChild(document.createElement('div'));
          try {
            const widgetContent = widget.appendChild(document.createElement('span'));
            const pageContent = getOutsideTarget().appendChild(document.createElement('span'));

            clickMouse(widgetContent);
            await flushMicrotasks();
            expect(onOpenChange).not.toHaveBeenCalled();
            expect(getPopup()).toBeVisible();

            clickMouse(pageContent);
            await flushMicrotasks();
            expectClosedWith(onOpenChange, REASONS.outsidePress);
          } finally {
            widget.remove();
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

      // A swipe gesture claims a touch that moves inside its popup.
      describe.skipIf(
        !opensAlongsideOtherInstances ||
          !stacksWithOtherInstances ||
          touch !== 'sloppy' ||
          swipeGesture,
      )('touch ownership in a shared portal container', () => {
        it.each(
          OPENING_ORDERS.flatMap(({ order, reversed }) =>
            [
              { phase: 'touchmove', distance: 12 },
              { phase: 'touchend', distance: 6 },
            ].flatMap(({ phase, distance }) => [
              {
                name: 'keeps both open',
                pressed: 'later' as const,
                phase,
                distance,
                closes: false,
                order,
                reversed,
              },
              {
                name: 'closes the later',
                pressed: 'earlier' as const,
                phase,
                distance,
                closes: true,
                order,
                reversed,
              },
            ]),
          ),
        )(
          '$name on a $phase inside the $pressed of two instances opened in $order',
          async ({ pressed, phase, distance, closes, reversed }) => {
            const view = await renderTwoOpen({ sharedContainer: true, reversed });
            const { onEarlierOpenChange, onLaterOpenChange } = view;
            const target = screen.getByTestId(view[pressed]);

            startTouch(target);
            const moved = moveTouch(target, distance);
            if (phase === 'touchend') {
              fireTouch(target, 'touchend', { touches: [], changedTouches: [moved] });
            }
            await flushMicrotasks();

            expect(onEarlierOpenChange).not.toHaveBeenCalled();
            expect(onLaterOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );
      });

      if (mouse === 'sloppy') {
        it.each(MOUSE_POINTER_TYPES)(
          'closes on the outside $pointerType press, before its click',
          async ({ pointerType }) => {
            const { onOpenChange } = await renderOpen();

            pressMouse(getOutsideTarget(), {}, pointerType);

            expectClosedWith(onOpenChange, REASONS.outsidePress);
          },
        );
      } else {
        it.each(MOUSE_POINTER_TYPES)(
          'closes on the click of an outside $pointerType press, not on the press',
          async ({ pointerType }) => {
            const { onOpenChange } = await renderOpen();
            const outside = getOutsideTarget();

            pressMouse(outside, {}, pointerType);
            expect(onOpenChange).not.toHaveBeenCalled();
            fireEvent.mouseUp(outside);
            const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
            fireEvent(outside, click);

            expectClosedWith(onOpenChange, REASONS.outsidePress);
            expect(onOpenChange.mock.calls[0][1].event).toBe(click);
          },
        );

        it('stays open when a press starts inside and is released outside', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(getInsideTarget());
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
          fireEvent.pointerUp(getInsideTarget(), { pointerType: 'mouse' });
          fireEvent.mouseUp(getInsideTarget());
          fireEvent.click(document.body, { detail: 1 });
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('ignores only the first outside click after a press is dragged out', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(getInsideTarget());
          fireEvent.mouseUp(outside);
          // Clicks inside neither close nor use up the ignored click.
          fireEvent.click(getInsideTarget());
          fireEvent.click(outside);
          expect(onOpenChange).not.toHaveBeenCalled();

          fireEvent.click(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('closes on a new outside press after a drag out that ended without a click', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();

          pressMouse(getInsideTarget());
          fireEvent.pointerUp(outside, { pointerType: 'mouse' });
          fireEvent.mouseUp(outside);
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(outside);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('closes on an outside click after a right-click inside the popup', async () => {
          const { onOpenChange } = await renderOpen();
          const inside = getInsideTarget();

          // On macOS the native context menu opens on the press and takes its release.
          fireEvent.pointerDown(inside, { pointerType: 'mouse', button: 2 });
          fireEvent.mouseDown(inside, { button: 2 });
          fireEvent.contextMenu(inside, { button: 2 });
          await flushMicrotasks();
          expect(onOpenChange).not.toHaveBeenCalled();

          clickMouse(getOutsideTarget());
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
              clickMouse(getInsideTarget());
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
            getInsideTarget().addEventListener('pointerdown', (event) => event.preventDefault());
            pressMouse(getInsideTarget());
            return view;
          }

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

              await act(() => wait(0));
              fireEvent.click(outside);
              expectClosedWith(onOpenChange, REASONS.outsidePress);
            },
          );

          it('closes on the next outside click when no click follows the release', async () => {
            const { onOpenChange } = await renderWithPreventedPress();
            const outside = getOutsideTarget();
            fireEvent.pointerUp(outside, { pointerType: 'mouse' });
            fireEvent.mouseUp(outside);
            await act(() => wait(0));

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
          fireTouch(outside, 'touchend', { touches: [], changedTouches: [point] });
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
          fireTouch(outside, 'touchend', { touches: [], changedTouches: [point] });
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

        it('stays open on the rest of the tap that opened it', async () => {
          const onOpenChange = vi.fn();

          function OpenOnPress() {
            const [open, setOpen] = React.useState(false);
            return (
              <React.Fragment>
                <button data-testid="opener" onPointerDown={() => setOpen(true)} />
                <Test root={{ open, onOpenChange }} />
              </React.Fragment>
            );
          }

          await render(<OpenOnPress />);
          const opener = screen.getByTestId('opener');
          fireEvent.pointerDown(opener, { pointerType: 'touch', button: 0 });
          expect(getPopup()).toBeVisible();
          const point = startTouch(opener);
          fireEvent.pointerUp(opener, { pointerType: 'touch' });
          fireTouch(opener, 'touchend', { touches: [], changedTouches: [point] });
          // The popup now covers the opener.
          const outside = getOutsideTarget();
          fireEvent.mouseDown(outside);
          fireEvent.mouseUp(outside);
          fireEvent(
            outside,
            new PointerEvent('click', { bubbles: true, pointerType: 'touch', detail: 1 }),
          );
          expect(onOpenChange).not.toHaveBeenCalled();

          tapOutside();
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
            fireTouch(outside, 'touchcancel', { touches: [], changedTouches: [point] });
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
            fireTouch(outside, 'touchend', { touches: [], changedTouches: [moved] });

            expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );

        // A context menu reopened without a right-click ignores outside presses for a moment.
        it.skipIf(opensWithRightClick).each([{ distance: 6 }, { distance: 12 }])(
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
            fireTouch(outside, 'touchend', { touches: [], changedTouches: [moved] });
            expect(onOpenChange).not.toHaveBeenCalled();

            // A backdrop target is replaced when the popup reopens.
            const reopenedOutside = getOutsideTarget();
            startTouch(reopenedOutside);
            moveTouch(reopenedOutside, 12);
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
          fireTouch(outside, 'touchend', { touches: [], changedTouches: [start] });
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

        it.each([
          { name: 'closes', heldFor: 999, closes: true },
          { name: 'stays open', heldFor: 1000, closes: false },
        ])(
          '$name when an outside touch that moved 7 px ends after $heldFor ms',
          async ({ heldFor, closes }) => {
            const { onOpenChange } = await renderOpen();
            const outside = getOutsideTarget();
            vi.useFakeTimers();

            try {
              startTouch(outside);
              const moved = moveTouch(outside, 7);
              vi.advanceTimersByTime(heldFor);
              expect(onOpenChange).not.toHaveBeenCalled();
              fireTouch(outside, 'touchend', { touches: [], changedTouches: [moved] });
            } finally {
              vi.useRealTimers();
            }

            expect(onOpenChange).toHaveBeenCalledTimes(closes ? 1 : 0);
          },
        );

        it('stays open when a second finger moves while the first one rests outside', async () => {
          const { onOpenChange } = await renderOpen();
          const outside = getOutsideTarget();
          const first = startTouch(outside);
          const second = { identifier: 2, target: outside, clientX: 100, clientY: 0 };
          fireTouch(outside, 'touchstart', { touches: [first, second], changedTouches: [second] });

          const moved = { ...second, clientX: 140 };
          fireTouch(outside, 'touchmove', { touches: [first, moved], changedTouches: [moved] });
          fireTouch(outside, 'touchend', { touches: [first], changedTouches: [moved] });
          fireTouch(outside, 'touchend', { touches: [], changedTouches: [first] });
          expect(onOpenChange).not.toHaveBeenCalled();

          startTouch(outside);
          moveTouch(outside, 12);
          expectClosedWith(onOpenChange, REASONS.outsidePress);
        });

        it('stays open when a touch that starts inside the popup moves away', async () => {
          const { onOpenChange } = await renderOpen();
          const inside = getInsideTarget();

          startTouch(inside);
          moveTouch(inside, 12);

          expect(onOpenChange).not.toHaveBeenCalled();
        });
      }
    });
  });
}

function rightClick(target: Element) {
  fireEvent.contextMenu(target, { button: 2, clientX: 10, clientY: 10 });
}

function createTouch(target: Element, clientX: number) {
  return { identifier: 1, target, clientX, clientY: 0 };
}

function startTouch(target: Element) {
  const start = createTouch(target, 0);
  fireTouch(target, 'touchstart', { touches: [start], changedTouches: [start] });
  return start;
}

function moveTouch(target: Element, distance: number) {
  const moved = createTouch(target, distance);
  fireTouch(target, 'touchmove', { touches: [moved], changedTouches: [moved] });
  return moved;
}

type OpenChangeSpy = ReturnType<typeof vi.fn>;

export interface PopupDismissTestConfig extends Pick<
  PopupTestConfig,
  'createComponent' | 'render' | 'alwaysMounted' | 'triggerMouseAction' | 'reportsTrigger'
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
   * The element a press inside the popup lands on.
   * @default the element receiving the `popup` props
   */
  getInsideTarget?: () => Element;
  /**
   * Whether a press on an element added to the page while the popup is open, such as a
   * third-party widget, is ignored.
   * @default false
   */
  ignoresElementsAddedWhileOpen?: boolean;
  /**
   * Whether a touch that moves inside the popup drives a swipe gesture, which claims the move
   * rather than dismissing other popups, and cancels its scrolling through a document listener
   * that isn't passive.
   * @default false
   */
  swipeGesture?: boolean;
  /**
   * Whether Escape dismisses an open popup whose portal hasn't rendered it yet.
   * @default true
   */
  dismissesBeforeMount?: boolean;
  /**
   * Whether an instance can open while another one is open.
   * @default true
   */
  opensAlongsideOtherInstances?: boolean;
  /**
   * Whether a press can reach the earlier of two open instances, closing only the later one.
   * A backdrop of the later instance that covers the earlier one prevents this.
   * @default true
   */
  stacksWithOtherInstances?: boolean;
}
