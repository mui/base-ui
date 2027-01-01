import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen } from '@mui/internal-test-utils';
import { enterWithMouse, isJSDOM } from '#test-utils';
import type { BaseUIChangeEventDetails } from '../src/internals/createBaseUIEventDetails';
import type { DetachedTriggersTestConfig } from './detachedTriggersConformanceTests';
import type { createRenderer } from './createRenderer';

type Parts = Required<
  Pick<DetachedTriggersTestConfig, 'Root' | 'Trigger' | 'Positioner' | 'Portal' | 'Popup'>
>;

type Config = Pick<ReturnType<typeof createRenderer>, 'render' | 'clock'> & {
  parts: Parts;
  directClose?: { name: string; rootProps: object }[];
  triggerProps?: { href: string } | { openOnHover: true };
  openWith: 'focus' | 'press';
};

type TriggerId = 'a' | 'b' | 'c';

/**
 * What the parent does with a request to open the popup or move it to another trigger. A number
 * accepts it after that many milliseconds, unless there's another request before.
 */
type Response = 'accept' | 'cancel' | 'ignore' | number;

interface ParentState {
  open: boolean;
  triggerId: TriggerId;
  /**
   * Changing it replaces the elements of all triggers.
   */
  triggersKey: number;
  /**
   * Changing it replaces the elements that the triggers render, but not the triggers.
   */
  elementsKey: number;
  /**
   * Changing it replaces the popup's element.
   */
  popupKey: number;
}

interface SetupOptions {
  rootProps?: object;
  /**
   * The props that the parent controls. The others are left to the popup.
   */
  controlled?: 'none' | 'triggerId' | 'both';
  /**
   * Trigger ids that the parent doesn't respond to with 'accept'.
   */
  responses?: Partial<Record<TriggerId, Response>>;
  gap?: number;
  firstDelay?: number;
  secondDelay?: number;
  openDelay?: number;
  keepMounted?: boolean;
  /**
   * Whether the popup stays mounted after it closes, as in an exit animation.
   */
  exiting?: boolean;
  /**
   * Whether a delayed response still applies after the next request.
   */
  queueResponses?: boolean;
}

const rejections = [
  { name: 'onOpenChange cancels B', controlled: 'none', responses: { b: 'cancel' } },
  { name: 'triggerId stays on A', controlled: 'triggerId', responses: { b: 'ignore' } },
  {
    name: 'controlled open and triggerId ignore B',
    controlled: 'both',
    responses: { b: 'ignore' },
  },
] as const;

const cancelSecond = rejections[0];
const ignoreSecond = rejections[2];

// A short trigger above a wider one with the popup to their right. The same trip across B
// should close a hover-opened popup and leave a focus- or press-opened one alone.
export function popupHoverConformanceTests({
  render,
  clock,
  parts,
  directClose = [],
  triggerProps,
  openWith,
}: Config) {
  const { Root, Trigger, Positioner, Portal, Popup } = parts;

  describe.skipIf(isJSDOM)('hover across triggers', () => {
    clock.withFakeTimers();

    async function setup(options: SetupOptions = {}) {
      const {
        controlled = 'none',
        gap = 10,
        firstDelay = 0,
        secondDelay = 0,
        openDelay = 0,
        keepMounted = false,
        exiting = false,
        queueResponses = false,
      } = options;

      if (exiting) {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      }

      const responses = { ...options.responses };
      const changes = vi.fn();
      let updateParent!: React.Dispatch<React.SetStateAction<ParentState>>;

      const style = {
        position: 'fixed',
        left: 300,
        height: 20,
        pointerEvents: 'none',
        boxSizing: 'border-box',
      } as const;
      const Element = triggerProps && 'href' in triggerProps ? 'a' : 'button';
      let pendingResponse: ReturnType<typeof setTimeout> | undefined;

      function Example() {
        const [parent, setParent] = React.useState<ParentState>({
          open: false,
          triggerId: 'a',
          triggersKey: 0,
          elementsKey: 0,
          popupKey: 0,
        });

        updateParent = setParent;

        const common = {
          ...triggerProps,
          delay: openDelay,
          render: (props: object) => <Element {...props} key={parent.elementsKey} />,
        };

        function onOpenChange(open: boolean, details: BaseUIChangeEventDetails<string>) {
          const triggerId = details.trigger?.id as TriggerId;
          const response = (open && responses[triggerId]) || 'accept';

          changes(open, details.reason, triggerId);

          if (!queueResponses) {
            clearTimeout(pendingResponse);
          }

          function accept() {
            setParent((prev) => ({ ...prev, open, triggerId: open ? triggerId : prev.triggerId }));
          }

          if (response === 'cancel') {
            details.cancel();
          } else if (response === 'accept') {
            accept();
          } else if (response !== 'ignore') {
            pendingResponse = setTimeout(accept, response);
          }
        }

        return (
          <Root
            {...options.rootProps}
            open={controlled === 'both' ? parent.open : undefined}
            triggerId={controlled === 'none' ? undefined : parent.triggerId}
            onOpenChange={onOpenChange}
          >
            <React.Fragment key={parent.triggersKey}>
              <Trigger
                {...common}
                id="a"
                closeDelay={firstDelay}
                style={{ ...style, top: 270 - gap, width: 80 }}
              >
                A
              </Trigger>
              <Trigger
                {...common}
                id="b"
                closeDelay={secondDelay}
                style={{ ...style, top: 290, width: 130 }}
              >
                B
              </Trigger>
              <Trigger {...common} id="c" style={{ ...style, top: 180, width: 80 }}>
                C
              </Trigger>
            </React.Fragment>
            {exiting && (
              <style>
                {`@keyframes exit { to { opacity: 0.9 } } .exiting[data-ending-style] { animation: exit 60s }`}
              </style>
            )}
            <Portal keepMounted={keepMounted}>
              <Positioner
                data-testid="positioner"
                side="right"
                align="start"
                sideOffset={24}
                collisionAvoidance={{ side: 'none', align: 'none', fallbackAxisSide: 'none' }}
              >
                <Popup
                  key={parent.popupKey}
                  className={exiting ? 'exiting' : undefined}
                  style={{ width: 250, height: 150 }}
                >
                  Content
                </Popup>
              </Positioner>
            </Portal>
          </Root>
        );
      }

      // Strict Mode clears the hover timers when the popup mounts, which hides closes that users see.
      await render(<Example />, { strict: false });

      const trigger = {
        get a() {
          return screen.getByText('A');
        },
        get b() {
          return screen.getByText('B');
        },
        get c() {
          return screen.getByText('C');
        },
      };

      /** Changes the parent's state without an event from the popup. */
      async function setParent(state: Partial<ParentState>) {
        await act(async () => updateParent((prev) => ({ ...prev, ...state })));
        await advance(16);
      }

      async function openWithoutHover(element: HTMLElement) {
        await act(async () => element.focus());

        if (openWith === 'press') {
          // Keyboard activation produces a click with no click count.
          fireEvent.click(element, { detail: 0 });
        }

        await advance(50);
      }

      async function hoverFirst() {
        enterWithMouse(trigger.a, { clientX: 350, clientY: 274 });
        await advance(16);
      }

      async function crossSecond() {
        fireEvent.mouseLeave(trigger.a, {
          relatedTarget: gap ? document.body : trigger.b,
          clientX: 362,
          clientY: gap ? 284 : 290,
        });

        if (gap) {
          await move(document.body, 362, 284);
        }

        await hoverSecond();
      }

      async function hoverSecond() {
        enterWithMouse(trigger.b, { clientX: 376, clientY: 297 });
        await advance(16);
        await move(trigger.b, 388, 306);
      }

      async function leaveSecond() {
        fireEvent.mouseLeave(trigger.b, {
          relatedTarget: document.body,
          clientX: 402,
          clientY: 319,
        });
        await move(document.body, 402, 319);
      }

      return {
        trigger,
        responses,
        setParent,
        changes,
        openWithoutHover,
        hoverFirst,
        crossSecond,
        hoverSecond,
        leaveSecond,
      };
    }

    async function advance(ms: number) {
      clock.tick(ms);
      await flushMicrotasks();
    }

    async function move(element: Element, clientX: number, clientY: number) {
      fireEvent.mouseMove(element, { clientX, clientY });
      await advance(16);
    }

    async function moveAway() {
      await move(document.body, 380, 420);
      await move(document.body, 200, 560);
    }

    it.each(rejections)(
      'closes hover-opened A when $name and the pointer leaves both',
      async (options) => {
        const { trigger, hoverFirst, crossSecond, leaveSecond, changes } = await setup(options);

        await hoverFirst();
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await crossSecond();
        expect(changes).toHaveBeenCalledWith(true, 'trigger-hover', 'b');
        expect(trigger.b).not.toHaveAttribute('data-popup-open');
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(screen.getByTestId('positioner').getBoundingClientRect().top).toBe(260);

        await leaveSecond();
        await moveAway();
        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');
      },
    );

    it.each(rejections)(
      `keeps A open from ${openWith} when $name and the pointer leaves B`,
      async (options) => {
        const { trigger, changes, openWithoutHover, hoverSecond, leaveSecond } =
          await setup(options);

        await openWithoutHover(trigger.a);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(changes).toHaveBeenCalledWith(true, `trigger-${openWith}`, 'a');

        await hoverSecond();
        expect(changes).toHaveBeenCalledWith(true, 'trigger-hover', 'b');
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(trigger.b).not.toHaveAttribute('data-popup-open');
        changes.mockClear();

        await leaveSecond();
        await moveAway();
        await advance(500);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(screen.getByTestId('positioner')).toBeVisible();
        expect(changes).not.toHaveBeenCalled();
      },
    );

    // Leaving the trigger that focus is on closes a popup that hover opened, so crossing B does too.
    it(`${openWith === 'focus' ? 'closes' : 'keeps'} A when hover opened it before ${openWith} and the pointer leaves it and B`, async () => {
      const { trigger, changes, hoverFirst, openWithoutHover, crossSecond, leaveSecond } =
        await setup(cancelSecond);

      await hoverFirst();
      expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'a');

      await openWithoutHover(trigger.a);
      expect(changes).toHaveBeenLastCalledWith(true, `trigger-${openWith}`, 'a');

      await crossSecond();
      expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'b');
      expect(trigger.a).toHaveAttribute('data-popup-open');

      await leaveSecond();
      await moveAway();
      await advance(500);
      expect(trigger.a.hasAttribute('data-popup-open')).toBe(openWith === 'press');
    });

    it.skipIf(openWith === 'press')(
      'closes A opened from focus once the pointer enters and leaves it',
      async () => {
        const { trigger, openWithoutHover, hoverFirst } = await setup({ firstDelay: 300 });

        await openWithoutHover(trigger.a);
        await hoverFirst();
        fireEvent.mouseLeave(trigger.a, {
          relatedTarget: document.body,
          clientX: 340,
          clientY: 255,
        });
        await move(document.body, 200, 100);
        await advance(100);
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await advance(400);
        expect(screen.queryByTestId('positioner')).toBe(null);
      },
    );

    async function leaveFirst() {
      fireEvent.mouseLeave(screen.getByText('A'), {
        relatedTarget: document.body,
        clientX: 340,
        clientY: 255,
      });
      await move(document.body, 200, 100);
    }

    /**
     * Leaves hover-opened A through B, which touches it and is refused. The popup should close, but
     * it stays open without a pending close.
     */
    async function leaveThroughRefusedB(options: SetupOptions) {
      const result = await setup({ ...options, gap: 0, firstDelay: 300, secondDelay: 300 });

      await result.hoverFirst();
      expect(result.trigger.a).toHaveAttribute('data-popup-open');

      await result.crossSecond();
      expect(result.changes).toHaveBeenCalledWith(true, 'trigger-hover', 'b');

      await result.leaveSecond();
      await moveAway();
      // Longer than the close delay, but soon enough for a press to keep the popup open.
      await advance(310);
      expect(result.trigger.a).toHaveAttribute('data-popup-open');

      return result;
    }

    describe('after the pointer leaves through a refused trigger that touches A', () => {
      it.each([
        { name: 'A', id: 'a' },
        { name: 'C', id: 'c' },
      ] as const)(`keeps the popup open when ${openWith} opens $name`, async ({ id }) => {
        const { trigger, changes, openWithoutHover } = await leaveThroughRefusedB(cancelSecond);

        await openWithoutHover(trigger[id]);
        expect(changes).toHaveBeenCalledWith(true, `trigger-${openWith}`, id);
        changes.mockClear();

        await advance(500);
        expect(trigger[id]).toHaveAttribute('data-popup-open');
        expect(screen.getByTestId('positioner')).toBeVisible();
        expect(changes).not.toHaveBeenCalled();
      });

      it.each([
        { name: 'moves to C', changes: [{ triggerId: 'c' }], active: 'c' },
        {
          name: 'moves to C and back to A',
          changes: [{ triggerId: 'c' }, { triggerId: 'a' }],
          active: 'a',
        },
        {
          name: 'closes and opens again',
          changes: [{ open: false }, { open: true }],
          active: 'a',
        },
        {
          name: 'closes, gets new triggers and opens again',
          changes: [{ open: false }, { triggersKey: 1 }, { open: true }],
          active: 'a',
        },
      ] as const)('keeps the popup open when it $name', async (row) => {
        const { trigger, changes, setParent } = await leaveThroughRefusedB(ignoreSecond);
        changes.mockClear();

        for (const change of row.changes) {
          // eslint-disable-next-line no-await-in-loop
          await setParent(change);
        }

        expect(trigger[row.active]).toHaveAttribute('data-popup-open');

        await advance(500);
        expect(trigger[row.active]).toHaveAttribute('data-popup-open');
        expect(screen.getByTestId('positioner')).toBeVisible();
        expect(changes).not.toHaveBeenCalled();
      });
    });

    describe.each([
      { name: 'an unmounted popup', keepMounted: false, exiting: false },
      { name: 'a keepMounted popup', keepMounted: true, exiting: false },
      { name: 'a popup that is still exiting', keepMounted: false, exiting: true },
    ])('opening $name', ({ keepMounted, exiting }) => {
      it.each([
        { name: openWith, byParent: false },
        { name: 'the parent', byParent: true },
        { name: 'the parent (previously hover-opened)', byParent: true, previousHover: true },
      ])(
        'keeps A open from $name after a hover too short to open it',
        async ({ byParent, previousHover }) => {
          const { trigger, changes, setParent, hoverFirst, openWithoutHover } = await setup({
            controlled: 'both',
            keepMounted,
            exiting,
            openDelay: 300,
            firstDelay: 1000,
          });

          if (previousHover) {
            await hoverFirst();
            await advance(300);
            await leaveFirst();
          } else {
            await setParent({ open: true });
          }
          expect(trigger.a).toHaveAttribute('data-popup-open');
          await setParent({ open: false });
          changes.mockClear();
          expect(trigger.a).not.toHaveAttribute('data-popup-open');

          await hoverFirst();
          await leaveFirst();
          expect(changes).not.toHaveBeenCalled();

          if (byParent) {
            await setParent({ open: true });
          } else {
            await openWithoutHover(trigger.a);
            // Preview Card also waits for the open delay on focus.
            await advance(300);
          }

          expect(trigger.a).toHaveAttribute('data-popup-open');
          changes.mockClear();

          await advance(1500);
          expect(trigger.a).toHaveAttribute('data-popup-open');
          expect(changes).not.toHaveBeenCalled();
        },
      );

      it.each([
        { name: 'hover', hover: true },
        { name: openWith, hover: false },
      ])(
        'keeps A open when the pointer leaves it after the parent closes it from $name, then opens it',
        async ({ hover }) => {
          const { trigger, changes, setParent, hoverFirst, openWithoutHover } = await setup({
            controlled: 'both',
            firstDelay: 300,
            keepMounted,
            exiting,
          });

          if (hover) {
            await hoverFirst();
          } else {
            await openWithoutHover(trigger.a);
          }
          expect(trigger.a).toHaveAttribute('data-popup-open');

          await setParent({ open: false });
          expect(trigger.a).not.toHaveAttribute('data-popup-open');
          await leaveFirst();
          await setParent({ open: true });
          expect(trigger.a).toHaveAttribute('data-popup-open');
          changes.mockClear();

          await advance(500);
          expect(trigger.a).toHaveAttribute('data-popup-open');
          expect(changes).not.toHaveBeenCalled();
        },
      );

      it('keeps A open when the pointer leaves the popup after the parent closes it from hover, then opens it', async () => {
        const { trigger, changes, setParent, hoverFirst } = await setup({
          controlled: 'both',
          keepMounted,
          exiting,
        });

        await hoverFirst();
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await setParent({ open: false });
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        await setParent({ open: true });
        expect(trigger.a).toHaveAttribute('data-popup-open');
        changes.mockClear();

        const positioner = screen.getByTestId('positioner');
        enterWithMouse(positioner, { clientX: 500, clientY: 320 });
        fireEvent.mouseLeave(positioner, {
          relatedTarget: document.body,
          clientX: 200,
          clientY: 450,
        });
        await moveAway();
        await advance(500);

        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(changes).not.toHaveBeenCalled();
      });

      describe('during the close delay', () => {
        async function setupPendingClose() {
          const result = await setup({
            controlled: 'both',
            firstDelay: 300,
            keepMounted,
            exiting,
          });

          await result.hoverFirst();
          await leaveFirst();
          expect(result.trigger.a).toHaveAttribute('data-popup-open');
          result.changes.mockClear();

          return result;
        }

        it('closes A when the parent does nothing', async () => {
          const { trigger, changes } = await setupPendingClose();

          await advance(500);
          expect(trigger.a).not.toHaveAttribute('data-popup-open');
          expect(changes.mock.calls).toEqual([[false, 'trigger-hover', 'a']]);
        });

        it.each([
          { name: 'closes and opens the popup', updates: [{ open: false }, { open: true }] },
          {
            name: 'closes the popup, replaces the triggers and opens it',
            updates: [{ open: false }, { triggersKey: 1 }, { open: true }],
          },
        ])('drops the pending close when the parent $name', async ({ updates }) => {
          const { trigger, changes, setParent } = await setupPendingClose();

          for (const update of updates) {
            // eslint-disable-next-line no-await-in-loop
            await setParent(update);
          }
          expect(trigger.a).toHaveAttribute('data-popup-open');

          await advance(500);
          expect(trigger.a).toHaveAttribute('data-popup-open');
          expect(changes).not.toHaveBeenCalled();
        });
      });

      it.each([
        { name: 'ignored a hover on A', hover: 'ignore', changes: [{ open: true }] },
        {
          name: 'ignored a hover on A that was open before',
          openedBefore: true,
          hover: 'ignore',
          changes: [{ open: true }],
        },
        {
          name: 'closed and opened A after a hover',
          hover: 'accept',
          changes: [{ open: false }, { open: true }],
        },
        {
          name: 'moved the popup to C and back to A',
          hover: 'accept',
          changes: [{ triggerId: 'c' }, { triggerId: 'a' }],
        },
        {
          name: 'ignored a hover on A and replaced the triggers',
          hover: 'ignore',
          changes: [{ triggersKey: 1 }, { open: true }],
        },
      ] as const)('keeps A open when it $name before the pointer leaves B', async (row) => {
        const { trigger, changes, setParent, hoverFirst, hoverSecond, leaveSecond } = await setup({
          controlled: 'both',
          responses: { a: row.hover, b: 'ignore' },
          firstDelay: 1000,
          keepMounted,
          exiting,
        });

        if ('openedBefore' in row) {
          await setParent({ open: true });
          await setParent({ open: false });
        }

        await hoverFirst();
        expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'a');

        fireEvent.mouseLeave(trigger.a, {
          relatedTarget: document.body,
          clientX: 340,
          clientY: 255,
        });
        await move(document.body, 200, 100);

        for (const change of row.changes) {
          // eslint-disable-next-line no-await-in-loop
          await setParent(change);
        }

        expect(trigger.a).toHaveAttribute('data-popup-open');

        await hoverSecond();
        expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'b');
        changes.mockClear();

        await leaveSecond();
        await moveAway();
        await advance(1500);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(screen.getByTestId('positioner')).toBeVisible();
        expect(changes).not.toHaveBeenCalled();
      });
    });

    describe('changes from the parent', () => {
      it(`closes on trigger leave after the parent reopens A following ${openWith}`, async () => {
        const { trigger, changes, setParent, hoverFirst, openWithoutHover } = await setup({
          controlled: 'both',
        });

        await openWithoutHover(trigger.a);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await setParent({ open: false });
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        await setParent({ open: true });
        await hoverFirst();
        expect(trigger.a).toHaveAttribute('data-popup-open');
        changes.mockClear();

        await leaveFirst();
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        expect(changes.mock.calls).toEqual([[false, 'trigger-hover', 'a']]);
      });

      it('respects the hover delay during a parent-driven exit after an earlier hover close', async () => {
        const { trigger, setParent, hoverFirst } = await setup({
          controlled: 'both',
          exiting: true,
          openDelay: 100,
        });

        await hoverFirst();
        await advance(100);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await leaveFirst();
        expect(trigger.a).not.toHaveAttribute('data-popup-open');

        await setParent({ open: true });
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await setParent({ open: false });
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        await hoverFirst();
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        await advance(100);
        expect(trigger.a).toHaveAttribute('data-popup-open');
      });

      it.each([
        { name: 'after unmount', exiting: false },
        { name: 'during exit', exiting: true },
      ])(`reopens A on hover $name after ${openWith} opened it`, async ({ exiting }) => {
        const { trigger, changes, setParent, hoverFirst, openWithoutHover } = await setup({
          controlled: 'both',
          openDelay: 100,
          exiting,
        });

        await openWithoutHover(trigger.a);
        // Preview Card also waits for the open delay on focus.
        await advance(100);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await setParent({ open: false });
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        const popup = screen.queryByText('Content');
        expect(popup !== null).toBe(exiting);

        await hoverFirst();
        if (popup) {
          // Finish the old popup's exit while the new hover delay is still running.
          await act(async () => {
            popup.getAnimations().forEach((animation) => animation.finish());
          });
          await advance(32);
        }
        expect(screen.queryByText('Content')).toBe(null);
        await advance(100);
        expect(trigger.a).toHaveAttribute('data-popup-open');
        expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'a');
      });

      it('keeps the popup open when it accepts C later, after the pointer left through B', async () => {
        const { trigger, responses, changes, openWithoutHover } =
          await leaveThroughRefusedB(ignoreSecond);
        responses.c = 100;

        await openWithoutHover(trigger.c);
        expect(changes).toHaveBeenLastCalledWith(true, `trigger-${openWith}`, 'c');
        expect(trigger.a).toHaveAttribute('data-popup-open');
        changes.mockClear();

        await advance(60);
        expect(trigger.c).toHaveAttribute('data-popup-open');

        await advance(500);
        expect(trigger.c).toHaveAttribute('data-popup-open');
        expect(changes).not.toHaveBeenCalled();
      });

      it('still closes A after replacing its element during the close delay', async () => {
        const { trigger, changes, setParent, hoverFirst } = await setup({ firstDelay: 300 });

        await hoverFirst();
        await leaveFirst();
        const element = trigger.a;
        await setParent({ elementsKey: 1 });
        expect(trigger.a).not.toBe(element);
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');
      });

      it('closes when it moves the popup to C during the close delay', async () => {
        const { trigger, changes, setParent, hoverFirst } = await setup({
          controlled: 'both',
          firstDelay: 300,
        });

        await hoverFirst();
        await leaveFirst();
        await setParent({ triggerId: 'c' });
        expect(trigger.c).toHaveAttribute('data-popup-open');
        changes.mockClear();

        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes.mock.calls).toEqual([[false, 'trigger-hover', 'c']]);
      });

      // Preview Card doesn't detect rest, so it only opens when the pointer enters a trigger.
      describe.skipIf(triggerProps && 'href' in triggerProps)('closing', () => {
        async function moveOver(element: HTMLElement) {
          fireEvent.mouseMove(element, { clientX: 350, clientY: 275, movementX: 5 });
          await advance(150);
        }

        it('opens A again when the pointer moves over it after the parent closes it', async () => {
          const { trigger, setParent, hoverFirst } = await setup({
            controlled: 'both',
            openDelay: 100,
          });

          await hoverFirst();
          await moveOver(trigger.a);
          expect(trigger.a).toHaveAttribute('data-popup-open');

          await setParent({ open: false });
          expect(trigger.a).not.toHaveAttribute('data-popup-open');

          await moveOver(trigger.a);
          expect(trigger.a).toHaveAttribute('data-popup-open');
        });

        it.each([{ name: 'a' }, { name: 'b' }] as const)(
          'opens $name when the pointer enters it before the parent closes the popup',
          async ({ name }) => {
            const { trigger, setParent, hoverFirst, hoverSecond, changes, responses } = await setup(
              {
                controlled: 'both',
                openDelay: 100,
                firstDelay: 300,
              },
            );

            await hoverFirst();
            await moveOver(trigger.a);
            expect(trigger.a).toHaveAttribute('data-popup-open');

            // Ignores requests until the pointer is back on a trigger.
            responses.a = 'ignore';
            responses.b = 'ignore';
            fireEvent.mouseLeave(trigger.a, {
              relatedTarget: document.body,
              clientX: 200,
              clientY: 280,
            });

            if (name === 'a') {
              await hoverFirst();
            } else {
              await hoverSecond();
            }
            expect(trigger.a).toHaveAttribute('data-popup-open');

            await setParent({ open: false });
            expect(trigger[name]).not.toHaveAttribute('data-popup-open');

            responses.a = 'accept';
            responses.b = 'accept';
            changes.mockClear();
            await moveOver(trigger[name]);
            expect(trigger[name]).toHaveAttribute('data-popup-open');
            expect(changes).toHaveBeenCalledTimes(1);
          },
        );
      });

      it.each([
        { name: 'after the pointer left', ignoreB: false },
        { name: `after ignoring the ${openWith} request from B`, ignoreB: true },
      ])('closes A after the close delay when the parent accepts A $name', async ({ ignoreB }) => {
        const { trigger, changes, hoverFirst, openWithoutHover } = await setup({
          controlled: 'both',
          responses: { a: 150, b: 'ignore' },
          queueResponses: true,
          firstDelay: 300,
        });

        await hoverFirst();
        expect(changes.mock.calls).toEqual([[true, 'trigger-hover', 'a']]);
        await leaveFirst();
        if (ignoreB) {
          await openWithoutHover(trigger.b);
        }
        expect(changes.mock.calls).toEqual([
          [true, 'trigger-hover', 'a'],
          ...(ignoreB ? [[true, `trigger-${openWith}`, 'b']] : []),
        ]);
        expect(trigger.a).not.toHaveAttribute('data-popup-open');

        await advance(150);
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await advance(500);
        expect(trigger.a).not.toHaveAttribute('data-popup-open');
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');
      });

      it('does not open A later when the pointer leaves before that', async () => {
        const { trigger, responses, changes, hoverFirst } = await setup({ controlled: 'both' });

        await hoverFirst();
        expect(trigger.a).toHaveAttribute('data-popup-open');
        await leaveFirst();
        expect(screen.queryByTestId('positioner')).toBe(null);

        responses.a = 300;
        await hoverFirst();
        expect(changes).toHaveBeenLastCalledWith(true, 'trigger-hover', 'a');
        await leaveFirst();
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');

        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
      });

      it('still closes B when it accepts B while the pointer travels to the popup', async () => {
        const { trigger, changes, hoverFirst, crossSecond, leaveSecond } = await setup({
          controlled: 'both',
          responses: { b: 40 },
        });

        await hoverFirst();
        await crossSecond();
        await leaveSecond();
        await move(document.body, 420, 332);
        expect(trigger.b).toHaveAttribute('data-popup-open');

        await moveAway();
        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'b');
      });

      describe.each([
        { name: 'hover', hover: true },
        { name: openWith, hover: false },
      ])('when A opened by $name', ({ hover }) => {
        async function requestB() {
          const app = await setup({
            controlled: 'both',
            responses: { b: 150 },
            gap: 0,
            firstDelay: 300,
            secondDelay: 300,
          });
          const { trigger, changes } = app;

          if (hover) {
            await app.hoverFirst();
            await app.crossSecond();
          } else {
            await app.openWithoutHover(trigger.a);
            await app.hoverSecond();
          }
          expect(changes).toHaveBeenCalledWith(true, 'trigger-hover', 'b');
          expect(trigger.a).toHaveAttribute('data-popup-open');

          return app;
        }

        it('closes B when it takes over after the pointer returned to A and left', async () => {
          const { trigger, changes, hoverFirst } = await requestB();

          fireEvent.mouseLeave(trigger.b, { relatedTarget: trigger.a, clientX: 350, clientY: 285 });
          await hoverFirst();
          await leaveFirst();
          expect(trigger.a).toHaveAttribute('data-popup-open');

          await advance(100);
          expect(trigger.b).toHaveAttribute('data-popup-open');

          await advance(500);
          expect(screen.queryByTestId('positioner')).toBe(null);
          expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'b');
        });

        it('keeps B open when the pointer reaches the popup before B takes over', async () => {
          const { trigger, changes, leaveSecond } = await requestB();
          await leaveSecond();
          await moveAway();
          const popup = screen.getByTestId('positioner');
          enterWithMouse(popup, { clientX: 500, clientY: 320 });
          await advance(150);
          expect(trigger.b).toHaveAttribute('data-popup-open');

          await advance(500);
          expect(trigger.b).toHaveAttribute('data-popup-open');
          fireEvent.mouseLeave(popup, { relatedTarget: document.body, clientX: 200, clientY: 450 });
          await moveAway();
          await advance(500);
          expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'b');
        });
      });

      it('still closes B when it accepts A and then B after the pointer left both', async () => {
        const { trigger, changes, hoverFirst, crossSecond } = await setup({
          controlled: 'both',
          responses: { a: 100, b: 100 },
          queueResponses: true,
          gap: 0,
        });

        enterWithMouse(trigger.c, { clientX: 350, clientY: 190 });
        await advance(16);
        expect(trigger.c).toHaveAttribute('data-popup-open');

        fireEvent.mouseLeave(trigger.c, {
          relatedTarget: trigger.a,
          clientX: 350,
          clientY: 201,
        });
        await hoverFirst();
        await crossSecond();
        const positioner = screen.getByTestId('positioner');
        fireEvent.mouseLeave(trigger.b, { relatedTarget: positioner, clientX: 420, clientY: 310 });
        enterWithMouse(positioner, { clientX: 500, clientY: 310 });
        expect(trigger.c).toHaveAttribute('data-popup-open');

        await advance(60);
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await advance(300);
        expect(trigger.b).toHaveAttribute('data-popup-open');

        fireEvent.mouseLeave(screen.getByTestId('positioner'), {
          relatedTarget: document.body,
          clientX: 500,
          clientY: 445,
        });
        await moveAway();
        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'b');
      });

      it('still closes A after it replaces the popup while the pointer travels to it', async () => {
        const { trigger, changes, setParent, hoverFirst } = await setup();

        await hoverFirst();
        fireEvent.mouseLeave(trigger.a, {
          relatedTarget: document.body,
          clientX: 381,
          clientY: 270,
        });
        await move(document.body, 385, 270);
        await setParent({ popupKey: 1 });
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await moveAway();
        await advance(500);
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');
      });
    });

    it.each([
      { name: 'the parent', byParent: true },
      { name: openWith, byParent: false },
    ])('keeps A open when $name reopens it during the exit animation', async ({ byParent }) => {
      const { trigger, changes, setParent, hoverFirst, openWithoutHover } = await setup({
        controlled: 'both',
        exiting: true,
      });

      await hoverFirst();
      expect(trigger.a).toHaveAttribute('data-popup-open');
      await setParent({ open: false });
      expect(trigger.a).not.toHaveAttribute('data-popup-open');

      // Stops where the safe polygon gives the pointer 40ms to go on to the popup.
      fireEvent.mouseLeave(trigger.a, {
        relatedTarget: document.body,
        clientX: 352,
        clientY: 281,
      });
      if (byParent) {
        await setParent({ open: true });
      } else {
        await openWithoutHover(trigger.a);
      }
      expect(trigger.a).toHaveAttribute('data-popup-open');
      changes.mockClear();

      await advance(100);
      expect(trigger.a).toHaveAttribute('data-popup-open');
      expect(changes).not.toHaveBeenCalled();
    });

    it('keeps A open when the pointer returns from a trigger of another popup that closed it', async () => {
      const changes = vi.fn();

      function Example() {
        const [active, setActive] = React.useState<string | null>(null);

        return ['A', 'B'].map((name, index) => (
          <Root
            key={name}
            open={active === name}
            onOpenChange={(open: boolean, details: BaseUIChangeEventDetails<string>) => {
              changes(name, open, details.reason);
              setActive((prev) => {
                if (open) {
                  return name;
                }
                return prev === name ? null : prev;
              });
            }}
          >
            <Trigger
              {...triggerProps}
              delay={0}
              closeDelay={0}
              style={{ position: 'fixed', left: 300, top: 260 + index * 20, width: 80, height: 20 }}
            >
              {name}
            </Trigger>
            <Portal>
              <Positioner side="right" align="start" sideOffset={24}>
                <Popup style={{ width: 250, height: 150 }}>Content</Popup>
              </Positioner>
            </Portal>
          </Root>
        ));
      }

      await render(<Example />, { strict: false });
      const a = screen.getByText('A');
      const b = screen.getByText('B');

      enterWithMouse(a, { clientX: 350, clientY: 274 });
      await advance(16);
      expect(a).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(a, { relatedTarget: b, clientX: 352, clientY: 281 });
      enterWithMouse(b, { clientX: 352, clientY: 281 });
      await advance(16);
      expect(a).not.toHaveAttribute('data-popup-open');
      expect(b).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(b, { relatedTarget: a, clientX: 352, clientY: 279 });
      enterWithMouse(a, { clientX: 352, clientY: 279 });
      await move(a, 352, 278);
      expect(a).toHaveAttribute('data-popup-open');
      expect(b).not.toHaveAttribute('data-popup-open');

      // Longer than the safe polygon waits for the pointer to reach the popup.
      await advance(100);
      expect(a).toHaveAttribute('data-popup-open');
      expect(changes.mock.calls).toEqual([
        ['A', true, 'trigger-hover'],
        ['B', true, 'trigger-hover'],
        ['A', true, 'trigger-hover'],
      ]);
    });

    it(`keeps A open from ${openWith} when the pointer returns from the popup`, async () => {
      const { trigger, changes, hoverFirst, openWithoutHover } = await setup();

      await hoverFirst();
      fireEvent.mouseLeave(trigger.a, {
        relatedTarget: document.body,
        clientX: 381,
        clientY: 270,
      });
      await move(document.body, 385, 270);

      const positioner = screen.getByTestId('positioner');
      enterWithMouse(positioner, { clientX: 410, clientY: 270 });
      await move(positioner, 410, 270);

      await openWithoutHover(trigger.a);
      expect(changes).toHaveBeenLastCalledWith(true, `trigger-${openWith}`, 'a');
      changes.mockClear();

      fireEvent.mouseLeave(positioner, {
        relatedTarget: document.body,
        clientX: 400,
        clientY: 270,
      });
      await move(document.body, 390, 270);
      expect(trigger.a).toHaveAttribute('data-popup-open');

      await hoverFirst();
      expect(trigger.a).toHaveAttribute('data-popup-open');
      expect(changes).not.toHaveBeenCalled();
    });

    describe.each(directClose)('with $name', ({ rootProps }) => {
      it('uses the close delay of B when it takes over after the pointer left it', async () => {
        const { trigger, hoverFirst, crossSecond, leaveSecond } = await setup({
          controlled: 'both',
          responses: { b: 150 },
          gap: 0,
          rootProps,
          firstDelay: 300,
          secondDelay: 900,
        });

        await hoverFirst();
        await crossSecond();
        await leaveSecond();
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await advance(600);
        expect(trigger.b).toHaveAttribute('data-popup-open');

        await advance(400);
        expect(screen.queryByTestId('positioner')).toBe(null);
      });

      it('closes A when hovering B opened it there and the pointer leaves B', async () => {
        const { trigger, changes, hoverSecond, leaveSecond } = await setup({
          controlled: 'triggerId',
          responses: { b: 'ignore' },
          rootProps,
        });

        await hoverSecond();
        expect(changes.mock.calls).toEqual([[true, 'trigger-hover', 'b']]);
        expect(trigger.a).toHaveAttribute('data-popup-open');

        await leaveSecond();
        expect(screen.queryByTestId('positioner')).toBe(null);
        expect(changes).toHaveBeenLastCalledWith(false, 'trigger-hover', 'a');
      });
    });
  });
}
