import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { expect, vi, describe, it } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { UserEvent } from '@testing-library/user-event';
import type { createRenderer } from '#test-utils';
import { isJSDOM } from '#test-utils';
import { REASONS } from '../src/internals/reasons';
import { waitSingleFrame } from './wait';
import { waitForPositioned } from './waitForPositioned';

/**
 * Behavior shared by every popup that supports multiple triggers and detached triggers
 * (`handle` + `createHandle()`).
 *
 * Each multi-trigger scenario runs in two modes:
 * - `contained`: the triggers are children of the Root and no handle is involved, so they register
 *   through the Root's context.
 * - `detached`: the triggers are rendered outside the Root and connected to it with a handle, so they
 *   register through the handle's store.
 *
 * Handle-only behavior (imperative methods, root ownership, reparenting) runs in `detached` mode
 * only. The handle's store bookkeeping is unit tested in `popupHandle.test.ts`; the cases here are
 * the ones that depend on React rendering.
 */
export function detachedTriggersConformanceTests(config: DetachedTriggersTestConfig) {
  const {
    render,
    createHandle,
    Root,
    Trigger,
    Portal,
    Positioner,
    Popup,
    Viewport,
    Close,
    triggerProps,
    openInteractions,
    ariaExpanded,
    throwOnMissingTrigger,
  } = config;

  const primaryInteraction = openInteractions[0];
  // Switching the active trigger must keep the popup mounted. Hover-opened popups close on
  // `mouseleave` before the next trigger is entered, so they switch with focus instead.
  const switchInteraction: OpenInteraction = openInteractions.includes('focus')
    ? 'focus'
    : primaryInteraction;

  function Fixture(props: FixtureProps) {
    const {
      mode,
      handle,
      triggerCount = 2,
      rootProps,
      rootMounted = true,
      rootFirst = false,
      nesting = 0,
      positionerProps,
      withViewport = false,
      triggerProps: fixtureTriggerProps,
      triggerOverrides,
    } = props;
    const detached = mode === 'detached';

    let triggers: React.ReactNode = Array.from({ length: triggerCount }, (_, index) => {
      const number = index + 1;
      return (
        <Trigger
          key={number}
          {...triggerProps}
          {...fixtureTriggerProps}
          {...(detached ? { handle } : {})}
          id={`trigger-${number}`}
          data-testid={`trigger-${number}`}
          payload={number}
          {...triggerOverrides?.[index]}
        >
          {`Trigger ${number}`}
        </Trigger>
      );
    });

    for (let level = 0; level < nesting; level += 1) {
      triggers = <div>{triggers}</div>;
    }

    function renderPopup(payload: unknown) {
      let content: React.ReactNode = <span data-testid="content">{String(payload)}</span>;
      if (withViewport && Viewport) {
        content = <Viewport>{content}</Viewport>;
      }

      const popup = (
        <Popup data-testid="popup">
          {content}
          {Close && <Close>Close popup</Close>}
        </Popup>
      );

      return (
        <Portal>
          {Positioner ? (
            <Positioner data-testid="positioner" {...positionerProps}>
              {popup}
            </Positioner>
          ) : (
            popup
          )}
        </Portal>
      );
    }

    const root = rootMounted ? (
      <Root {...(detached ? { handle } : {})} {...rootProps}>
        {({ payload }: { payload: unknown }) => (
          <React.Fragment>
            {!detached && triggers}
            <span data-testid="root-payload">
              {payload === undefined ? 'No payload' : String(payload)}
            </span>
            {renderPopup(payload)}
          </React.Fragment>
        )}
      </Root>
    ) : null;

    if (!detached) {
      return root;
    }

    return rootFirst ? (
      <React.Fragment>
        {root}
        {triggers}
      </React.Fragment>
    ) : (
      <React.Fragment>
        {triggers}
        {root}
      </React.Fragment>
    );
  }

  function getTrigger(number: number) {
    return screen.getByTestId(`trigger-${number}`);
  }

  async function openWith(interaction: OpenInteraction, user: UserEvent, trigger: HTMLElement) {
    if (interaction === 'click') {
      await user.click(trigger);
    } else if (interaction === 'hover') {
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
    } else {
      await act(async () => trigger.focus());
    }
  }

  async function closeWith(interaction: OpenInteraction, user: UserEvent, trigger: HTMLElement) {
    if (interaction === 'click') {
      if (Close) {
        await user.click(screen.getByText('Close popup'));
      } else {
        await user.keyboard('{Escape}');
      }
    } else if (interaction === 'hover') {
      fireEvent.mouseLeave(trigger);
    } else {
      await act(async () => trigger.blur());
    }
  }

  async function switchTrigger(
    interaction: OpenInteraction,
    user: UserEvent,
    from: HTMLElement,
    to: HTMLElement,
  ) {
    if (interaction === 'hover') {
      fireEvent.mouseLeave(from);
      fireEvent.mouseEnter(to);
      fireEvent.mouseMove(to);
    } else {
      await openWith(interaction, user, to);
    }
  }

  async function waitForPopupOpen() {
    await waitFor(() => {
      expect(screen.getByTestId('popup')).toBeVisible();
    });
  }

  async function waitForPopupClosed() {
    await waitFor(() => {
      expect(screen.queryByTestId('popup')).toBe(null);
    });
  }

  async function waitForContent(text: string) {
    await waitFor(() => {
      expect(screen.getByTestId('content').textContent).toBe(text);
    });
  }

  /**
   * Asserts that only the trigger with the given number is marked as the popup's active trigger
   * (or that none is, when `activeNumber` is `null`).
   */
  function expectActiveTrigger(activeNumber: number | null, triggerCount = 2) {
    const popupId = activeNumber === null ? null : screen.getByTestId('popup').id;

    for (let number = 1; number <= triggerCount; number += 1) {
      const trigger = getTrigger(number);
      const active = number === activeNumber;

      if (active) {
        expect(trigger).toHaveAttribute('data-popup-open');
      } else {
        expect(trigger).not.toHaveAttribute('data-popup-open');
      }

      if (ariaExpanded) {
        expect(trigger).toHaveAttribute('aria-expanded', String(active));
        if (active) {
          expect(popupId).not.toBe('');
          expect(trigger).toHaveAttribute('aria-controls', popupId);
        } else if (popupId !== null) {
          expect(trigger).not.toHaveAttribute('aria-controls');
        }
      }
    }
  }

  function countWarnings(consoleWarn: { mock: { calls: unknown[][] } }, text: string) {
    return consoleWarn.mock.calls.filter(
      ([message]) => typeof message === 'string' && message.includes(text),
    ).length;
  }

  describe('detached triggers conformance', () => {
    describe('inline payloads inside a function-child Root', () => {
      function InlinePayload(props: {
        createPayload: () => { getLabel: () => string };
        handle?: unknown;
        onRender?: () => void;
      }) {
        const { createPayload, handle, onRender } = props;
        const handleProps = handle ? { handle } : {};

        return (
          <Root {...handleProps} open triggerId="trigger">
            {({ payload }: { payload: { getLabel: () => string } | undefined }) => {
              onRender?.();
              return (
                <React.Fragment>
                  <Trigger
                    {...triggerProps}
                    {...handleProps}
                    id="trigger"
                    payload={createPayload()}
                  >
                    Trigger
                  </Trigger>
                  <span data-testid="root-payload">{payload?.getLabel()}</span>
                </React.Fragment>
              );
            }}
          </Root>
        );
      }

      function getRootPayload() {
        return screen.getByTestId('root-payload').textContent;
      }

      // The labels are read through stable functions, so only the payload's own shape differs.
      const labels: Record<string, () => string> = { a: () => 'a', b: () => 'b' };
      const shapes = [
        { shape: 'flat', create: (label: string) => ({ getLabel: labels[label] }) },
        {
          shape: 'nested',
          create: (label: string) => ({ getLabel: labels[label], nested: { label } }),
        },
        { shape: 'function', create: (label: string) => ({ getLabel: () => label }) },
        {
          shape: 'class instance',
          create: (label: string) => ({ getLabel: labels[label], map: new Map([[label, label]]) }),
        },
      ];

      it.each(shapes)('settles and delivers changes of a $shape payload', async ({ create }) => {
        const { setProps } = await render(<InlinePayload createPayload={() => create('a')} />);
        expect(getRootPayload()).toBe('a');

        await setProps({ createPayload: () => create('b') });
        expect(getRootPayload()).toBe('b');
      });

      it('settles when the trigger is connected to its own Root with a handle', async () => {
        await render(
          <InlinePayload createPayload={() => ({ getLabel: () => 'a' })} handle={createHandle()} />,
        );
        expect(getRootPayload()).toBe('a');
      });

      it.skipIf(isJSDOM)('opens with and switches between triggers', async () => {
        const { user } = await render(
          <Root>
            {({ payload }: { payload: { getLabel: () => string } | undefined }) => (
              <React.Fragment>
                {[1, 2].map((number) => (
                  <Trigger
                    key={number}
                    {...triggerProps}
                    data-testid={`trigger-${number}`}
                    payload={{ getLabel: () => String(number) }}
                  >
                    {`Trigger ${number}`}
                  </Trigger>
                ))}
                <Portal>
                  {Positioner ? (
                    <Positioner>
                      <Popup data-testid="popup">{payload?.getLabel()}</Popup>
                    </Positioner>
                  ) : (
                    <Popup data-testid="popup">{payload?.getLabel()}</Popup>
                  )}
                </Portal>
              </React.Fragment>
            )}
          </Root>,
        );

        await openWith(primaryInteraction, user, getTrigger(1));
        await waitFor(() => {
          expect(screen.getByTestId('popup').textContent).toBe('1');
        });
        expectActiveTrigger(1);

        await switchTrigger(primaryInteraction, user, getTrigger(1), getTrigger(2));
        await waitFor(() => {
          expect(screen.getByTestId('popup').textContent).toBe('2');
        });
        expectActiveTrigger(2);
      });

      it('renders the Root once more for an update that keeps an equal payload', async () => {
        const onRender = vi.fn();
        const { setProps } = await render(
          <InlinePayload createPayload={() => ({ getLabel: labels.a })} onRender={onRender} />,
          { strict: false },
        );
        expect(getRootPayload()).toBe('a');

        onRender.mockClear();
        await setProps({ createPayload: () => ({ getLabel: labels.a }) });
        expect(onRender).toHaveBeenCalledTimes(2);
      });

      it.each([
        { when: 'with the trigger', withPayload: false },
        { when: 'once the payload arrives', withPayload: true },
      ])('delivers a change from a layout effect that mounts $when', async ({ withPayload }) => {
        function Content(props: { onMount: () => void }) {
          const { onMount } = props;
          useIsoLayoutEffect(() => onMount(), [onMount]);
          return null;
        }

        function App() {
          const [label, setLabel] = React.useState('a');
          const handleMount = React.useCallback(() => setLabel('b'), []);

          return (
            <Root open triggerId="trigger">
              {({ payload }: { payload: { getLabel: () => string } | undefined }) => (
                <React.Fragment>
                  <Trigger {...triggerProps} id="trigger" payload={{ getLabel: () => label }}>
                    Trigger
                  </Trigger>
                  <span data-testid="root-payload">{payload?.getLabel()}</span>
                  {(!withPayload || payload) && <Content onMount={handleMount} />}
                </React.Fragment>
              )}
            </Root>
          );
        }

        await render(<App />);
        expect(getRootPayload()).toBe('b');
      });

      it('delivers every change of a detached trigger made in the same task', async () => {
        const handle = createHandle();
        let updateLabel: (label: string) => void = () => {};

        function DetachedTrigger() {
          const [label, setLabel] = React.useState('a');
          updateLabel = (nextLabel) => ReactDOM.flushSync(() => setLabel(nextLabel));
          return (
            <Trigger
              {...triggerProps}
              handle={handle}
              id="trigger"
              payload={{ getLabel: () => label }}
            >
              Trigger
            </Trigger>
          );
        }

        await render(
          <React.Fragment>
            <DetachedTrigger />
            <Root handle={handle} open triggerId="trigger">
              {({ payload }: { payload: { getLabel: () => string } | undefined }) => (
                <span data-testid="root-payload">{payload?.getLabel()}</span>
              )}
            </Root>
          </React.Fragment>,
        );
        expect(getRootPayload()).toBe('a');

        const seen: Array<string | null> = [];
        await act(async () => {
          for (const label of ['b', 'c', 'd', 'e', 'f']) {
            updateLabel(label);
            seen.push(getRootPayload());
          }
        });
        expect(seen).toEqual(['b', 'c', 'd', 'e', 'f']);
      });
    });

    describe.each([{ mode: 'contained' as const }, { mode: 'detached' as const }])(
      '$mode triggers',
      ({ mode }) => {
        // In `contained` mode the handle is never passed to the parts.
        const getHandle = () => (mode === 'detached' ? createHandle() : undefined);

        describe.skipIf(isJSDOM)('multiple triggers', () => {
          it.each(openInteractions.map((interaction) => ({ interaction })))(
            'opens with any trigger on $interaction and marks only that trigger as active',
            async ({ interaction }) => {
              const { user } = await render(
                <Fixture mode={mode} handle={getHandle()} triggerCount={3} />,
              );

              expect(screen.queryByTestId('popup')).toBe(null);
              expectActiveTrigger(null, 3);

              for (const number of [1, 2, 3]) {
                const trigger = getTrigger(number);

                // eslint-disable-next-line no-await-in-loop
                await openWith(interaction, user, trigger);
                // eslint-disable-next-line no-await-in-loop
                await waitForPopupOpen();
                expectActiveTrigger(number, 3);

                // eslint-disable-next-line no-await-in-loop
                await closeWith(interaction, user, trigger);
                // eslint-disable-next-line no-await-in-loop
                await waitForPopupClosed();
                expectActiveTrigger(null, 3);
              }
            },
          );

          it('sets the payload of the active trigger and renders content based on it', async () => {
            const { user } = await render(<Fixture mode={mode} handle={getHandle()} />);

            await openWith(primaryInteraction, user, getTrigger(1));
            await waitForContent('1');
            expect(screen.getByTestId('root-payload').textContent).toBe('1');

            await switchTrigger(primaryInteraction, user, getTrigger(1), getTrigger(2));
            await waitForContent('2');
            expect(screen.getByTestId('root-payload').textContent).toBe('2');
            expectActiveTrigger(2);
          });

          it('reports the trigger the popup was opened from for an Escape close', async () => {
            const onOpenChange = vi.fn();
            const { user } = await render(
              <Fixture mode={mode} handle={getHandle()} rootProps={{ onOpenChange }} />,
            );

            await openWith(primaryInteraction, user, getTrigger(2));
            await waitForPopupOpen();
            expectActiveTrigger(2);
            await user.keyboard('[Escape]');
            await waitForPopupClosed();

            expect(onOpenChange).toHaveBeenLastCalledWith(
              false,
              expect.objectContaining({ reason: REASONS.escapeKey, trigger: getTrigger(2) }),
            );
          });

          it('reports no trigger for a close once the trigger the popup was opened from has unmounted', async () => {
            const onOpenChange = vi.fn();
            const handle = getHandle();
            const { user, setProps } = await render(
              <Fixture mode={mode} handle={handle} rootProps={{ onOpenChange }} />,
            );

            await openWith(primaryInteraction, user, getTrigger(2));
            await waitForPopupOpen();
            await setProps({ triggerCount: 1 });
            // Some popups close as their active trigger unmounts; the others close on Escape.
            await user.keyboard('[Escape]');
            await waitForPopupClosed();

            expect(onOpenChange).toHaveBeenLastCalledWith(
              false,
              expect.objectContaining({ trigger: undefined }),
            );
          });

          it('reuses the popup DOM nodes when switching triggers', async () => {
            const { user } = await render(<Fixture mode={mode} handle={getHandle()} />);

            await openWith(switchInteraction, user, getTrigger(1));
            await waitForContent('1');
            const popupElement = screen.getByTestId('popup');
            const positionerElement = screen.queryByTestId('positioner');

            await switchTrigger(switchInteraction, user, getTrigger(1), getTrigger(2));
            await waitForContent('2');
            expect(screen.getByTestId('popup')).toBe(popupElement);
            expect(screen.queryByTestId('positioner')).toBe(positionerElement);
          });

          it('marks the trigger matching a controlled `triggerId` as active', async () => {
            await render(
              <Fixture
                mode={mode}
                handle={getHandle()}
                rootProps={{ open: true, triggerId: 'trigger-2' }}
              />,
            );

            await waitForPopupOpen();
            expect(screen.getByTestId('content').textContent).toBe('2');
            expectActiveTrigger(2);
          });

          it.skipIf(!Positioner)(
            'stays with a controlled `triggerId` when another trigger is used',
            async () => {
              const onOpenChange = vi.fn();
              const { user } = await render(
                <Fixture
                  mode={mode}
                  handle={getHandle()}
                  rootProps={{ open: true, triggerId: 'trigger-1', onOpenChange }}
                  // Far enough apart that moving to the other trigger shows.
                  triggerProps={{ style: { width: 200 } }}
                />,
              );
              await waitForPopupOpen();
              const getLeft = () => screen.getByTestId('positioner').getBoundingClientRect().left;
              await waitForPositioned(screen.getByTestId('positioner'));
              const left = getLeft();

              await openWith(switchInteraction, user, getTrigger(2));
              await waitFor(() => {
                expect(onOpenChange).toHaveBeenCalled();
              });
              await act(async () => {
                await waitSingleFrame();
                await waitSingleFrame();
              });

              expect(getLeft()).toBe(left);
              expectActiveTrigger(1);
            },
          );

          // The focus manager restarts for the new trigger without closing, so the return
          // focus queued for the previous trigger must not run.
          it.skipIf(!Close)(
            'keeps focus in the popup when a controlled `triggerId` moves it to another trigger',
            async () => {
              const handle = getHandle();
              const { setProps } = await render(
                <Fixture
                  mode={mode}
                  handle={handle}
                  rootProps={{ open: true, triggerId: 'trigger-1' }}
                />,
              );
              await waitForContent('1');
              const close = screen.getByText('Close popup');
              await act(async () => close.focus());
              expect(close).toHaveFocus();

              await setProps({ mode, handle, rootProps: { open: true, triggerId: 'trigger-2' } });
              await waitForContent('2');
              await flushMicrotasks();

              expect(close).toHaveFocus();
            },
          );

          it('associates a controlled `triggerId` with a trigger whose `render` element sets the `id`', async () => {
            await render(
              <Fixture
                mode={mode}
                handle={getHandle()}
                rootProps={{ open: true, triggerId: 'rendered-2' }}
                triggerOverrides={['rendered-1', 'rendered-2'].map((id) => ({
                  id: undefined,
                  render: <button type="button" id={id} />,
                }))}
              />,
            );

            await waitForPopupOpen();
            expect(getTrigger(2)).toHaveAttribute('id', 'rendered-2');
            expect(screen.getByTestId('content').textContent).toBe('2');
            expectActiveTrigger(2);
          });

          it('claims a lone trigger whose `render` element clears the `id`', async () => {
            const { user } = await render(
              <Fixture
                mode={mode}
                handle={getHandle()}
                triggerCount={1}
                triggerOverrides={[{ render: <button type="button" id={undefined} /> }]}
              />,
            );

            await openWith(primaryInteraction, user, getTrigger(1));
            await waitForContent('1');
            expectActiveTrigger(1, 1);
          });

          it('opens initially with the payload of a non-first `defaultTriggerId`', async () => {
            await render(
              <Fixture
                mode={mode}
                handle={getHandle()}
                triggerCount={3}
                rootProps={{ defaultOpen: true, defaultTriggerId: 'trigger-2' }}
              />,
            );

            await waitForContent('2');
            expectActiveTrigger(2, 3);
          });

          it('allows controlling the open state and active trigger programmatically', async () => {
            const handle = getHandle();

            function Controlled() {
              const [open, setOpen] = React.useState(false);
              const [triggerId, setTriggerId] = React.useState<string | null>(null);

              return (
                <div style={{ margin: 50 }}>
                  <Fixture
                    mode={mode}
                    handle={handle}
                    rootProps={{
                      open,
                      triggerId,
                      onOpenChange: (
                        nextOpen: boolean,
                        details: { trigger: Element | undefined },
                      ) => {
                        setTriggerId(details.trigger?.id ?? null);
                        setOpen(nextOpen);
                      },
                    }}
                    positionerProps={{ side: 'bottom', align: 'start' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(true);
                      setTriggerId('trigger-1');
                    }}
                  >
                    Open Trigger 1
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(true);
                      setTriggerId('trigger-2');
                    }}
                  >
                    Open Trigger 2
                  </button>
                  <button type="button" onClick={() => setOpen(false)}>
                    Close externally
                  </button>
                </div>
              );
            }

            const { user } = await render(<Controlled />);

            // Queried up front: a modal popup hides the rest of the page from the accessibility tree.
            const openTrigger1 = screen.getByRole('button', { name: 'Open Trigger 1' });
            const openTrigger2 = screen.getByRole('button', { name: 'Open Trigger 2' });
            const closeExternally = screen.getByRole('button', { name: 'Close externally' });

            await user.click(openTrigger1);
            await waitForContent('1');
            expectActiveTrigger(1);
            await expectPositionerAlignedWith(getTrigger(1));

            await user.click(openTrigger2);
            await waitForContent('2');
            expectActiveTrigger(2);
            await expectPositionerAlignedWith(getTrigger(2));

            if (Close) {
              await user.click(screen.getByText('Close popup'));
              await waitForPopupClosed();
              // Focus returns to the element that opened the popup.
              await waitFor(() => {
                // eslint-disable-next-line vitest/no-conditional-expect -- only popups with a Close part can be closed from inside
                expect(openTrigger2).toHaveFocus();
              });
            } else {
              await user.click(closeExternally);
              await waitForPopupClosed();
            }
            expectActiveTrigger(null);
          });

          it('keeps the trigger a controlled `triggerId` moved the popup to while it closes', async () => {
            const handle = getHandle();
            let moveToTrigger2 = () => {};

            function Controlled() {
              const [open, setOpen] = React.useState(false);
              const [triggerId, setTriggerId] = React.useState<string | null>(null);
              moveToTrigger2 = () => setTriggerId('trigger-2');

              return (
                <div style={{ margin: 50 }}>
                  <Fixture
                    mode={mode}
                    handle={handle}
                    rootProps={{
                      open,
                      triggerId,
                      onOpenChange: (
                        nextOpen: boolean,
                        details: { preventUnmountOnClose: () => void },
                      ) => {
                        if (!nextOpen) {
                          // Keeps the closed popup mounted, so its content and position can be checked.
                          details.preventUnmountOnClose();
                          setTriggerId(null);
                        }
                        setOpen(nextOpen);
                      },
                    }}
                    positionerProps={{ side: 'bottom', align: 'start' }}
                  />
                </div>
              );
            }

            const { user } = await render(<Controlled />);

            await openWith(primaryInteraction, user, getTrigger(1));
            await waitForContent('1');
            await act(async () => {
              moveToTrigger2();
            });
            await waitForContent('2');
            expectActiveTrigger(2);

            await user.keyboard('[Escape]');
            await waitFor(() => {
              expect(getTrigger(2)).not.toHaveAttribute('data-popup-open');
            });
            await flushMicrotasks();

            expect(screen.getByTestId('content').textContent).toBe('2');
            await expectPositionerAlignedWith(getTrigger(2));
          });

          if (Viewport) {
            it('does not leave an inline scale style on the popup after switching triggers', async () => {
              globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

              try {
                const onOpenChange = vi.fn();
                const { user } = await render(
                  <Fixture
                    mode={mode}
                    handle={getHandle()}
                    rootProps={{ onOpenChange }}
                    withViewport
                  />,
                );

                await openWith(switchInteraction, user, getTrigger(1));
                await waitForContent('1');

                await switchTrigger(switchInteraction, user, getTrigger(1), getTrigger(2));
                await waitForContent('2');

                // The trigger changed while the popup stayed open, rather than closing and reopening.
                expect(onOpenChange).toHaveBeenCalled();
                expect(onOpenChange.mock.calls.map(([open]) => open)).not.toContain(false);
                // An inline scale would override CSS transitions on the popup.
                expect(screen.getByTestId('popup').style.scale).toBe('');
              } finally {
                globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
              }
            });
          }
        });
      },
    );

    describe('detached triggers', () => {
      describe('imperative actions on the handle', () => {
        it('opens by trigger id with its payload and closes', async () => {
          const handle = createHandle();
          await render(<Fixture mode="detached" handle={handle} />);

          expect(screen.queryByTestId('popup')).toBe(null);
          expect(handle.isOpen).toBe(false);

          await act(async () => handle.open('trigger-2'));
          await waitForContent('2');
          expect(handle.isOpen).toBe(true);
          expectActiveTrigger(2);

          await act(async () => handle.close());
          await waitForPopupClosed();
          expect(handle.isOpen).toBe(false);
          expectActiveTrigger(null);
        });

        it('stays unmounted when opened and closed in the same batch', async () => {
          const handle = createHandle();
          const onOpenChange = vi.fn();
          const onOpenChangeComplete = vi.fn();
          await render(
            <Fixture
              mode="detached"
              handle={handle}
              rootProps={{ onOpenChange, onOpenChangeComplete }}
            />,
          );

          await act(async () => {
            handle.open('trigger-2');
            handle.close();
          });
          expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
          expect(screen.queryByTestId('popup')).toBe(null);
          expect(onOpenChangeComplete).not.toHaveBeenCalled();

          await act(async () => handle.open('trigger-1'));
          await waitForContent('1');
          expectActiveTrigger(1);
        });

        if (throwOnMissingTrigger) {
          it('throws when opened with an unregistered trigger id', async () => {
            const handle = createHandle();
            await render(<Fixture mode="detached" handle={handle} />);

            expect(() => handle.open('missing')).toThrow(
              'was called with the trigger id "missing", but no matching trigger is registered',
            );
            expect(handle.isOpen).toBe(false);
          });
        } else {
          it('opens unassociated with a warning when opened with an unregistered trigger id', async () => {
            const handle = createHandle();
            await render(<Fixture mode="detached" handle={handle} />);

            const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            try {
              await act(async () => handle.open('missing'));
              expect(countWarnings(consoleWarn, 'No trigger found with id "missing"')).toBe(1);
            } finally {
              consoleWarn.mockRestore();
            }

            await waitForPopupOpen();
            expect(handle.isOpen).toBe(true);
            expectActiveTrigger(null);
          });
        }
      });

      describe('root ownership', () => {
        it('ignores imperative calls while no root is attached and follows the root across remounts', async () => {
          const handle = createHandle();
          const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});

          try {
            handle.open('trigger-1');
            handle.close();
            expect(handle.isOpen).toBe(false);
            expect(countWarnings(consoleWarn, 'no root using this handle is mounted')).toBe(2);

            const { setProps } = await render(
              <Fixture mode="detached" handle={handle} rootMounted />,
            );
            expect(screen.queryByTestId('popup')).toBe(null);
            expect(screen.getByTestId('root-payload').textContent).toBe('No payload');

            await act(async () => handle.open('trigger-1'));
            await waitForContent('1');
            expect(handle.isOpen).toBe(true);

            // Unmounting the root while open detaches it from the handle.
            await setProps({ rootMounted: false });
            expect(handle.isOpen).toBe(false);
            expect(screen.queryByTestId('popup')).toBe(null);

            consoleWarn.mockClear();
            handle.open('trigger-1');
            handle.close();
            expect(handle.isOpen).toBe(false);
            expect(countWarnings(consoleWarn, 'no root using this handle is mounted')).toBe(2);

            // A remounted root starts closed, without the previous payload, and is controllable.
            await setProps({ rootMounted: true });
            expect(screen.queryByTestId('popup')).toBe(null);
            expect(screen.getByTestId('root-payload').textContent).toBe('No payload');

            await act(async () => handle.open('trigger-2'));
            await waitForContent('2');
            expect(handle.isOpen).toBe(true);
          } finally {
            consoleWarn.mockRestore();
          }
        });

        it.skipIf(!openInteractions.includes('hover'))(
          'drops a hover open pending when the root mounts and opens on the next hover',
          async () => {
            const delay = 50;
            const { setProps } = await render(
              <Fixture
                mode="detached"
                handle={createHandle()}
                rootMounted={false}
                triggerProps={{ delay }}
              />,
            );
            const trigger = getTrigger(1);

            fireEvent.mouseEnter(trigger);
            fireEvent.mouseMove(trigger);
            await setProps({ rootMounted: true });

            await act(async () => {
              await new Promise((resolve) => {
                setTimeout(resolve, delay * 2);
              });
            });
            expect(screen.queryByTestId('popup')).toBe(null);

            fireEvent.mouseLeave(trigger);
            fireEvent.mouseEnter(trigger);
            fireEvent.mouseMove(trigger);
            await waitForContent('1');
            expectActiveTrigger(1);
          },
        );

        it('registers a detached trigger declared after the root', async () => {
          const { user } = await render(
            <Fixture mode="detached" handle={createHandle()} rootFirst />,
          );

          await openWith(primaryInteraction, user, getTrigger(2));
          await waitForContent('2');
          expectActiveTrigger(2);
        });

        it('resolves a trigger still registered to the previous root during a transient overlap', async () => {
          const handle = createHandle();
          const openErrors: unknown[] = [];
          const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});

          function OpenOnMount() {
            React.useLayoutEffect(() => {
              try {
                handle.open('trigger-2');
              } catch (error) {
                openErrors.push(error);
              }
            }, []);
            return null;
          }

          function renderRoot(key: string) {
            return (
              <Root key={key} handle={handle}>
                <Portal>
                  {Positioner ? (
                    <Positioner>
                      <Popup>{key}</Popup>
                    </Positioner>
                  ) : (
                    <Popup>{key}</Popup>
                  )}
                </Portal>
              </Root>
            );
          }

          function App({ phase }: { phase: 'outgoing' | 'overlap' | 'incoming' }) {
            return (
              <React.Fragment>
                {[1, 2].map((number) => (
                  <Trigger
                    key={number}
                    {...triggerProps}
                    handle={handle}
                    id={`trigger-${number}`}
                    data-testid={`trigger-${number}`}
                  >
                    {`Trigger ${number}`}
                  </Trigger>
                ))}
                {(phase === 'outgoing' || phase === 'overlap') && renderRoot('outgoing')}
                {(phase === 'overlap' || phase === 'incoming') && (
                  <React.Fragment>
                    {renderRoot('incoming')}
                    <OpenOnMount />
                  </React.Fragment>
                )}
              </React.Fragment>
            );
          }

          try {
            // The detached trigger settles into the outgoing root's store (it is no longer in the
            // fallback map). The incoming root then attaches while the outgoing one is still
            // mounted, and a layout effect in that same commit opens by trigger id, before the
            // trigger has migrated to the incoming root's store.
            const { setProps } = await render(<App phase="outgoing" />);
            await setProps({ phase: 'overlap' });

            expect(openErrors).toEqual([]);
            expect(countWarnings(consoleWarn, 'No trigger found')).toBe(0);
            expect(handle.isOpen).toBe(true);
            expect(getTrigger(2)).toHaveAttribute('data-popup-open');
            expect(getTrigger(1)).not.toHaveAttribute('data-popup-open');

            // Completing the handoff (the outgoing root unmounts) keeps the popup open and
            // associated.
            await setProps({ phase: 'incoming' });
            expect(handle.isOpen).toBe(true);
            expect(getTrigger(2)).toHaveAttribute('data-popup-open');
            expect(getTrigger(1)).not.toHaveAttribute('data-popup-open');
          } finally {
            consoleWarn.mockRestore();
          }
        });
      });

      describe.skipIf(isJSDOM)('reparenting', () => {
        async function expectOpensAndCloses(user: UserEvent) {
          await openWith(primaryInteraction, user, getTrigger(1));
          await waitForPopupOpen();
          expectActiveTrigger(1, 1);
          await closeWith(primaryInteraction, user, getTrigger(1));
          await waitForPopupClosed();
        }

        it.each([
          { name: 'when wrappers are removed', nestings: [3, 2, 1, 0], recreateHandle: false },
          { name: 'when wrappers are added', nestings: [0, 1, 2, 3], recreateHandle: false },
          {
            name: 'during Fast Refresh-like handle recreation',
            nestings: [1, 1, 1],
            recreateHandle: true,
          },
          {
            name: 'when reparented during Fast Refresh-like handle recreation',
            nestings: [3, 2, 1, 0],
            recreateHandle: true,
          },
        ])('keeps a detached trigger working $name', async ({ nestings, recreateHandle }) => {
          const [initialNesting, ...nextNestings] = nestings;
          const { user, setProps } = await render(
            <Fixture
              mode="detached"
              handle={createHandle()}
              triggerCount={1}
              nesting={initialNesting}
            />,
          );

          await expectOpensAndCloses(user);

          for (const nesting of nextNestings) {
            // eslint-disable-next-line no-await-in-loop
            await setProps(recreateHandle ? { nesting, handle: createHandle() } : { nesting });
            // eslint-disable-next-line no-await-in-loop
            await expectOpensAndCloses(user);
          }
        });
      });
    });
  });

  async function expectPositionerAlignedWith(trigger: HTMLElement) {
    if (!Positioner) {
      return;
    }

    await waitFor(() => {
      expect(
        Math.abs(
          screen.getByTestId('positioner').getBoundingClientRect().left -
            trigger.getBoundingClientRect().left,
        ),
      ).toBeLessThanOrEqual(1);
    });
  }
}

type OpenInteraction = 'click' | 'hover' | 'focus';

// Parts of different components have unrelated prop types; the suite only passes props that every
// tested component accepts.
type AnyComponent = React.JSXElementConstructor<any>;

export interface DetachedTriggersTestHandle {
  open(triggerId: string): void;
  close(): void;
  readonly isOpen: boolean;
}

export interface DetachedTriggersTestConfig {
  /**
   * Render function returned from `createRenderer`.
   */
  render: ReturnType<typeof createRenderer>['render'];
  /**
   * Creates a new handle for the tested component, e.g. `Popover.createHandle`.
   */
  createHandle: () => DetachedTriggersTestHandle;
  Root: AnyComponent;
  Trigger: AnyComponent;
  Portal: AnyComponent;
  /**
   * Omit for popups that are not anchored to their trigger.
   */
  Positioner?: AnyComponent;
  Popup: AnyComponent;
  /**
   * Enables the inline scale check after switching triggers.
   */
  Viewport?: AnyComponent;
  /**
   * When provided, click-opened popups are closed with it, and the programmatic test checks that
   * focus returns to the element that opened the popup.
   */
  Close?: AnyComponent;
  /**
   * Props applied to every trigger, e.g. `{ href: '#', delay: 0 }`.
   */
  triggerProps?: Record<string, unknown>;
  /**
   * Interactions that open the popup from a trigger. The first one is the primary interaction.
   */
  openInteractions: readonly [OpenInteraction, ...OpenInteraction[]];
  /**
   * Whether triggers expose `aria-expanded` and `aria-controls`.
   */
  ariaExpanded: boolean;
  /**
   * Whether `handle.open()` throws for an unregistered trigger id (anchored popups) instead of
   * opening unassociated with a warning (Dialog).
   */
  throwOnMissingTrigger: boolean;
}

interface FixtureProps {
  mode: 'contained' | 'detached';
  handle?: DetachedTriggersTestHandle | undefined;
  triggerCount?: number;
  rootProps?: Record<string, unknown>;
  rootMounted?: boolean;
  /**
   * Renders the detached triggers after the Root.
   */
  rootFirst?: boolean;
  /**
   * Number of wrapper elements around the triggers.
   */
  nesting?: number;
  positionerProps?: Record<string, unknown>;
  withViewport?: boolean;
  /**
   * Props applied to every trigger, over the config's `triggerProps`.
   */
  triggerProps?: Record<string, unknown>;
  /**
   * Props for each trigger by position, over the default `id`, `payload` and `handle`.
   */
  triggerOverrides?: ReadonlyArray<Record<string, unknown>>;
}
