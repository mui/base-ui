import { beforeAll, expect, vi, describe, beforeEach, it, afterEach, onTestFinished } from 'vitest';
import type { CDPSession } from '@vitest/browser-playwright';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import { act, fireEvent, screen, waitFor, flushMicrotasks } from '@mui/internal-test-utils';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import {
  createRenderer,
  dialogRootSharedTests,
  isJSDOM,
  popupConformanceTests,
  wait,
  popupDismissConformanceTests,
  fireTouch,
  resetBrowserPointer,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';
import { NumberField } from '@base-ui/react/number-field';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { platform } from '@base-ui/utils/platform';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { REASONS } from '../../internals/reasons';
import { useDialogRootContext } from './DialogRootContext';
import { DialogStore } from '../store/DialogStore';
import { DialogInteractions } from './useDialogRoot';

describe('<Dialog.Root />', () => {
  beforeAll(resetBrowserPointer);

  const { render } = createRenderer();

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Dialog.Root {...props.root}>
        <Dialog.Trigger {...props.trigger}>Open dialog</Dialog.Trigger>
        <Dialog.Portal {...props.portal}>
          <Dialog.Popup {...props.popup}>Dialog</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'dialog',
    modal: true,
  };

  it('exposes a newly opened, already mounted modal above an existing modal', async () => {
    function App() {
      const [secondOpen, setSecondOpen] = React.useState(false);

      return (
        <React.Fragment>
          <Dialog.Root defaultOpen>
            <Dialog.Portal data-testid="first-portal">
              <Dialog.Popup>
                <Dialog.Title>First modal</Dialog.Title>
                <button type="button" onClick={() => setSecondOpen(true)}>
                  Open second modal
                </button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Dialog.Root open={secondOpen} onOpenChange={setSecondOpen}>
            <Dialog.Portal keepMounted data-testid="second-portal">
              <Dialog.Popup data-testid="second-popup">
                <Dialog.Title>Second modal</Dialog.Title>
                <Dialog.Close>Close second modal</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    const { user } = await render(<App />);
    const secondPortal = screen.getByTestId('second-portal');
    expect(secondPortal).toHaveAttribute('aria-hidden', 'true');
    expect(secondPortal).toHaveAttribute('data-base-ui-inert');

    await user.click(screen.getByRole('button', { name: 'Open second modal' }));

    expect(screen.getByTestId('second-popup')).toHaveAttribute('data-open');
    expect(secondPortal).not.toHaveAttribute('aria-hidden');
    expect(secondPortal).not.toHaveAttribute('data-base-ui-inert');
    expect(screen.getByTestId('first-portal')).toHaveAttribute('aria-hidden', 'true');

    await user.click(screen.getByRole('button', { name: 'Close second modal' }));

    expect(screen.getByRole('dialog', { name: 'First modal' })).toBeVisible();
  });

  it.skipIf(isJSDOM)('exposes a modal reopened during its exit transition', async () => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

    function App() {
      const [firstOpen, setFirstOpen] = React.useState(true);
      const [secondOpen, setSecondOpen] = React.useState(false);

      return (
        <React.Fragment>
          <style>{`
            [data-testid="transition-popup"] { opacity: 1; transition: opacity 10s; }
            [data-testid="transition-popup"][data-ending-style] { opacity: 0; }
          `}</style>
          <Dialog.Root open={firstOpen} onOpenChange={setFirstOpen}>
            <Dialog.Portal data-testid="transition-portal">
              <Dialog.Popup data-testid="transition-popup">
                <Dialog.Title>First modal</Dialog.Title>
                <button
                  type="button"
                  onClick={() => {
                    setFirstOpen(false);
                    setSecondOpen(true);
                  }}
                >
                  Switch modals
                </button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Dialog.Root open={secondOpen} onOpenChange={setSecondOpen}>
            <Dialog.Portal>
              <Dialog.Popup>
                <Dialog.Title>Second modal</Dialog.Title>
                <button type="button" onClick={() => setFirstOpen(true)}>
                  Reopen first modal
                </button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    const { user } = await render(<App />);
    const firstPortal = screen.getByTestId('transition-portal');
    await user.click(screen.getByRole('button', { name: 'Switch modals' }));
    expect(screen.getByTestId('transition-popup')).toHaveAttribute('data-ending-style');
    expect(firstPortal).toHaveAttribute('aria-hidden', 'true');

    await user.click(screen.getByRole('button', { name: 'Reopen first modal' }));
    expect(screen.getByTestId('transition-portal')).toBe(firstPortal);
    expect(screen.getByRole('dialog', { name: 'First modal' })).toHaveAttribute('data-open');
    expect(firstPortal).not.toHaveAttribute('data-base-ui-inert');
  });

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'intentional', touch: 'intentional' },
    // A modal dialog only closes on presses that land on its backdrop.
    getOutsideTarget: () => document.querySelector('[role="presentation"]')!,
    stacksWithOtherInstances: false,
  });

  describe.each([
    {
      name: 'modal={false}',
      modal: false,
      outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
    },
    // Pressing outside removes `aria-hidden` from the page right away, so it doesn't wait for a click.
    {
      name: 'modal="trap-focus"',
      modal: 'trap-focus',
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
    },
  ] as const)('$name', ({ modal, outsidePressEvent }) => {
    popupDismissConformanceTests({
      ...popupConfig,
      createComponent: (props) => (
        <Dialog.Root {...props.root} modal={modal}>
          <Dialog.Trigger {...props.trigger}>Open dialog</Dialog.Trigger>
          <Dialog.Portal {...props.portal}>
            <Dialog.Popup {...props.popup}>Dialog</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ),
      outsidePressEvent,
      ignoresElementsAddedWhileOpen: true,
    });
  });

  it.skipIf(isJSDOM || !platform.engine.blink)(
    'ignores a native click whose pointerdown opened the dialog',
    async () => {
      const { cdp } = await import('vitest/browser');
      const openChangeSpy = vi.fn();
      const documentClicks: MouseEvent[] = [];

      function App() {
        const [open, setOpen] = React.useState(false);

        return (
          <React.Fragment>
            <button type="button" onPointerDown={() => setOpen(true)}>
              Open
            </button>
            <Dialog.Root
              open={open}
              onOpenChange={(nextOpen, eventDetails) => {
                openChangeSpy(nextOpen, eventDetails.reason);
                setOpen(nextOpen);
              }}
            >
              <Dialog.Portal>
                <Dialog.Backdrop data-testid="backdrop" style={{ position: 'fixed', inset: 0 }} />
                <Dialog.Popup data-testid="popup">Dialog</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const openButton = screen.getByRole('button', { name: 'Open' });
      const frame = window.frameElement as HTMLIFrameElement | null;
      const frameRect = frame?.getBoundingClientRect();
      const buttonRect = openButton.getBoundingClientRect();
      const buttonCenter = {
        x:
          (frameRect?.left ?? 0) +
          (frame?.clientLeft ?? 0) +
          buttonRect.left +
          buttonRect.width / 2,
        y: (frameRect?.top ?? 0) + (frame?.clientTop ?? 0) + buttonRect.top + buttonRect.height / 2,
      };
      const session = cdp() as CDPSession;

      function recordClick(event: MouseEvent) {
        documentClicks.push(event);
      }

      document.addEventListener('click', recordClick, true);

      try {
        await act(async () => {
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            ...buttonCenter,
          });
          await session.send('Input.dispatchMouseEvent', {
            type: 'mousePressed',
            ...buttonCenter,
            button: 'left',
            buttons: 1,
            clickCount: 1,
          });
        });

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).not.toBe(null);
        });

        await act(async () => {
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            ...buttonCenter,
            button: 'left',
            buttons: 0,
            clickCount: 1,
          });
        });

        // The browser synthesizes the gesture's click asynchronously after
        // the release; wait for it instead of sleeping a fixed amount.
        await waitFor(() => {
          expect(documentClicks.some((event) => event.isTrusted)).toBe(true);
        });

        const trustedClick = documentClicks.find((event) => event.isTrusted);
        expect(trustedClick?.target).not.toBe(openButton);
        // The click must land outside the popup subtree so it is evaluated as
        // an outside press; a click inside the popup would be ignored for a
        // different reason and stop covering the press-observed guard.
        expect(screen.getByTestId('popup').contains(trustedClick?.target as Node)).toBe(false);
        expect(screen.queryByTestId('popup')).not.toBe(null);
        expect(openChangeSpy).not.toHaveBeenCalledWith(false, REASONS.outsidePress);

        // The guard must only suppress the gesture that opened the dialog. A
        // fresh press observed while open still dismisses — without this the
        // suite would stay green if the press were never recorded for trusted
        // input at all.
        await act(async () => {
          await session.send('Input.dispatchMouseEvent', {
            type: 'mousePressed',
            ...buttonCenter,
            button: 'left',
            buttons: 1,
            clickCount: 1,
          });
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            ...buttonCenter,
            button: 'left',
            buttons: 0,
            clickCount: 1,
          });
        });

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });
        expect(openChangeSpy).toHaveBeenCalledWith(false, REASONS.outsidePress);
      } finally {
        document.removeEventListener('click', recordClick, true);
      }
    },
  );

  dialogRootSharedTests({ parts: Dialog, popupRole: 'dialog', render });

  it('reports nested drawer counts before passive effects', async () => {
    const childStore = new DialogStore(
      {
        open: true,
        mounted: true,
        modal: false,
        disablePointerDismissal: false,
      },
      undefined,
    );
    const parentStore = new DialogStore(undefined, undefined);
    let mountPassiveEffectFlushed = false;
    let teardownPassiveEffectFlushed = false;
    let mountedBeforePassiveEffect: boolean | null = null;
    let unmountedBeforePassiveEffect: boolean | null = null;
    let phase: 'mount' | 'teardown' = 'mount';

    Object.assign(parentStore.context, {
      onNestedDialogOpen(dialogCount: number, drawerCount: number) {
        if (drawerCount > 0 && mountedBeforePassiveEffect === null) {
          mountedBeforePassiveEffect = !mountPassiveEffectFlushed;
        }
        if (
          phase === 'teardown' &&
          dialogCount === 0 &&
          drawerCount === 0 &&
          unmountedBeforePassiveEffect === null
        ) {
          unmountedBeforePassiveEffect = !teardownPassiveEffectFlushed;
        }
      },
    });

    function PassiveEffectBoundary() {
      useIsoLayoutEffect(
        () => () => {
          teardownPassiveEffectFlushed = false;
        },
        [],
      );

      React.useEffect(() => {
        mountPassiveEffectFlushed = true;
        return () => {
          teardownPassiveEffectFlushed = true;
        };
      }, []);

      return null;
    }

    const { unmount } = await render(
      <React.Fragment>
        <PassiveEffectBoundary />
        <DialogInteractions store={childStore} parentContext={parentStore.context} isDrawer />
      </React.Fragment>,
    );

    expect(mountedBeforePassiveEffect).toBe(true);

    phase = 'teardown';
    await act(async () => {
      unmount();
    });

    expect(unmountedBeforePassiveEffect).toBe(true);
  });

  it('keeps trigger ownership when another trigger mounts while open', async () => {
    function Test() {
      const [showSecondTrigger, setShowSecondTrigger] = React.useState(false);

      return (
        <Dialog.Root modal={false}>
          <Dialog.Trigger id="trigger-1">Trigger 1</Dialog.Trigger>
          {showSecondTrigger && <Dialog.Trigger id="trigger-2">Trigger 2</Dialog.Trigger>}
          <Dialog.Portal>
            <Dialog.Popup>
              <button onClick={() => setShowSecondTrigger(true)}>Mount trigger 2</button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }

    const { user } = await render(<Test />);
    const trigger1 = screen.getByRole('button', { name: 'Trigger 1' });

    await user.click(trigger1);

    const popup = await screen.findByRole('dialog');
    const trigger1Controls = trigger1.getAttribute('aria-controls');

    expect(trigger1Controls).toBe(popup.getAttribute('id'));

    await user.click(screen.getByRole('button', { name: 'Mount trigger 2' }));

    const trigger2 = screen.getByRole('button', { name: 'Trigger 2' });
    expect(trigger1).toHaveAttribute('aria-expanded', 'true');
    expect(trigger1.getAttribute('aria-controls')).toBe(trigger1Controls);
    expect(trigger2).toHaveAttribute('aria-expanded', 'false');
    expect(trigger2).not.toHaveAttribute('aria-controls');
  });

  describe.for([
    { name: 'contained triggers', Component: ContainedTriggerDialog },
    { name: 'detached triggers', Component: DetachedTriggerDialog },
    { name: 'multiple detached triggers', Component: MultipleDetachedTriggersDialog },
  ])('when using $name', ({ Component: TestDialog }) => {
    it('rewires dismiss interactions after closing and reopening', async () => {
      const { user } = await render(<TestDialog rootProps={{ modal: false }} />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBe(null);
      });

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBe(null);
      });

      fireEvent.click(document.body);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
    });

    it('ARIA attributes', async () => {
      await render(
        <TestDialog
          rootProps={{ modal: false, open: true }}
          popupProps={{
            children: (
              <React.Fragment>
                <Dialog.Title>title text</Dialog.Title>
                <Dialog.Description>description text</Dialog.Description>
              </React.Fragment>
            ),
          }}
          includeBackdrop
        />,
      );

      const popup = screen.queryByRole('dialog');
      expect(popup).not.toBe(null);

      expect(screen.getByText('title text').getAttribute('id')).toBe(
        popup?.getAttribute('aria-labelledby'),
      );
      expect(screen.getByText('description text').getAttribute('id')).toBe(
        popup?.getAttribute('aria-describedby'),
      );
    });

    it('keeps accessible names and descriptions in sync when label parts change', async () => {
      function DynamicLabels() {
        const [phase, setPhase] = React.useState(0);

        return (
          <React.Fragment>
            {phase < 2 && <Dialog.Title key={`title-${phase}`}>Title {phase + 1}</Dialog.Title>}
            {phase < 2 && (
              <Dialog.Description key={`description-${phase}`}>
                Description {phase + 1}
              </Dialog.Description>
            )}
            <button onClick={() => setPhase((value) => value + 1)}>Change labels</button>
          </React.Fragment>
        );
      }

      const { user } = await render(
        <TestDialog
          rootProps={{ modal: false, open: true }}
          popupProps={{ children: <DynamicLabels /> }}
        />,
      );

      const popup = screen.getByRole('dialog');
      const firstTitleId = screen.getByText('Title 1').getAttribute('id');
      const firstDescriptionId = screen.getByText('Description 1').getAttribute('id');

      expect(popup.getAttribute('aria-labelledby')).toBe(firstTitleId);
      expect(popup.getAttribute('aria-describedby')).toBe(firstDescriptionId);

      await user.click(screen.getByRole('button', { name: 'Change labels' }));

      const secondTitleId = screen.getByText('Title 2').getAttribute('id');
      const secondDescriptionId = screen.getByText('Description 2').getAttribute('id');

      await waitFor(() => {
        expect(popup.getAttribute('aria-labelledby')).toBe(secondTitleId);
      });
      await waitFor(() => {
        expect(popup.getAttribute('aria-describedby')).toBe(secondDescriptionId);
      });
      expect(secondTitleId).not.toBe(firstTitleId);
      expect(secondDescriptionId).not.toBe(firstDescriptionId);

      await user.click(screen.getByRole('button', { name: 'Change labels' }));

      await waitFor(() => {
        expect(popup).not.toHaveAttribute('aria-labelledby');
      });
      await waitFor(() => {
        expect(popup).not.toHaveAttribute('aria-describedby');
      });
    });

    describe('prop: onOpenChange', () => {
      it('reports no trigger when closing with an initial trigger id that is not mounted', async () => {
        const handleOpenChange = vi.fn();
        const actionsRef = React.createRef<Dialog.Root.Actions>();

        await render(
          <Dialog.Root
            actionsRef={actionsRef}
            defaultOpen
            defaultTriggerId="missing-trigger"
            modal={false}
            onOpenChange={handleOpenChange}
          >
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>,
        );

        await act(async () => {
          actionsRef.current?.close();
        });

        expect(handleOpenChange.mock.calls.length).toBe(1);
        expect(handleOpenChange.mock.calls[0][0]).toBe(false);
        expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.imperativeAction);
        expect(handleOpenChange.mock.calls[0][1].trigger).toBe(undefined);
      });

      it('calls onOpenChange with the reason for change when user clicks backdrop while the modal dialog is open', async () => {
        const handleOpenChange = vi.fn();

        const { user } = await render(
          <TestDialog rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange }} />,
        );

        await user.click(screen.getByRole('presentation', { hidden: true }));

        expect(handleOpenChange.mock.calls.length).toBe(1);
        expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
      });

      it('calls onOpenChange with the reason for change when user clicks outside while the non-modal dialog is open', async () => {
        const handleOpenChange = vi.fn();

        const { user } = await render(
          <TestDialog
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: false }}
          />,
        );

        await user.click(document.body);

        expect(handleOpenChange.mock.calls.length).toBe(1);
        expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
      });

      describe.skipIf(isJSDOM)('clicks on user backdrop', () => {
        it('detects clicks on user backdrop', async () => {
          const handleOpenChange = vi.fn();

          const { user } = await render(
            <TestDialog
              rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange }}
              popupProps={{ style: { position: 'fixed', zIndex: 10 } }}
              includeBackdrop
            />,
          );

          await user.click(screen.getByTestId('backdrop'));

          expect(handleOpenChange.mock.calls.length).toBe(1);
          expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
        });

        it('does not change open state on non-main button clicks', async () => {
          const handleOpenChange = vi.fn();

          const { user } = await render(
            <TestDialog
              rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange }}
              includeBackdrop
            />,
          );

          const backdrop = screen.getByTestId('backdrop');
          await user.pointer([{ target: backdrop }, { keys: '[MouseRight]', target: backdrop }]);

          expect(handleOpenChange.mock.calls.length).toBe(0);
        });
      });

      it('emits a single internal openchange when closing on Escape', async () => {
        const handleInternalOpenChange = vi.fn();
        const { user } = await render(
          <TestDialog
            rootProps={{ defaultOpen: true }}
            popupProps={{
              children: (
                <React.Fragment>
                  <DialogOpenChangeSpy onOpenChange={handleInternalOpenChange} />
                  <p>Dialog content</p>
                  <Dialog.Close>Close</Dialog.Close>
                </React.Fragment>
              ),
            }}
          />,
        );

        await user.keyboard('[Escape]');
        await flushMicrotasks();

        expect(handleInternalOpenChange.mock.calls.length).toBe(1);
        expect(handleInternalOpenChange.mock.calls[0][0]).toMatchObject({
          open: false,
          reason: REASONS.escapeKey,
        });
      });

      it('does not emit internal openchange when an Escape close is canceled', async () => {
        const handleInternalOpenChange = vi.fn();
        const { user } = await render(
          <TestDialog
            rootProps={{
              defaultOpen: true,
              onOpenChange: (nextOpen, eventDetails) => {
                if (!nextOpen) {
                  eventDetails.cancel();
                }
              },
            }}
            popupProps={{
              children: (
                <React.Fragment>
                  <DialogOpenChangeSpy onOpenChange={handleInternalOpenChange} />
                  <p>Dialog content</p>
                  <Dialog.Close>Close</Dialog.Close>
                </React.Fragment>
              ),
            }}
          />,
        );

        await user.keyboard('[Escape]');
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(handleInternalOpenChange.mock.calls.length).toBe(0);
      });
    });

    describe('prop: disablePointerDismissal', () => {
      it('uses the latest pointer dismissal setting without reopening', async () => {
        const onOpenChange = vi.fn();
        function App({ blocked }: { blocked: boolean }) {
          return (
            <div data-testid="outside">
              <TestDialog
                rootProps={{
                  defaultOpen: true,
                  modal: false,
                  disablePointerDismissal: blocked,
                  onOpenChange,
                }}
              />
            </div>
          );
        }

        const { setProps, user } = await render(<App blocked={false} />);
        const popup = screen.getByRole('dialog');
        const outside = screen.getByTestId('outside');
        await setProps({ blocked: true });
        await user.click(outside);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(popup).toBeVisible();

        await setProps({ blocked: false });
        await user.click(outside);
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
          false,
          expect.objectContaining({ reason: 'outside-press' }),
        );
      });

      it.each([
        { disablePointerDismissal: true, expectDismissed: false, outcome: 'does not close' },
        { disablePointerDismissal: false, expectDismissed: true, outcome: 'closes' },
        { disablePointerDismissal: undefined, expectDismissed: true, outcome: 'closes' },
      ])(
        '$outcome the dialog when clicking outside if disablePointerDismissal=$disablePointerDismissal',
        async ({ disablePointerDismissal, expectDismissed }) => {
          const handleOpenChange = vi.fn();

          await render(
            <div data-testid="outside">
              <TestDialog
                rootProps={{
                  defaultOpen: true,
                  onOpenChange: handleOpenChange,
                  disablePointerDismissal,
                  modal: false,
                }}
              />
            </div>,
          );

          const outside = screen.getByTestId('outside');

          fireEvent.mouseDown(outside);
          fireEvent.click(outside);
          expect(handleOpenChange.mock.calls.length === 1).toBe(expectDismissed);
          expect(screen.queryByRole('dialog') === null).toBe(expectDismissed);
        },
      );

      it.each([
        { disablePointerDismissal: true, expectDismissed: false, outcome: 'does not close' },
        { disablePointerDismissal: false, expectDismissed: true, outcome: 'closes' },
      ])(
        '$outcome a non-modal dialog when Tab moves focus out of it if disablePointerDismissal=$disablePointerDismissal',
        async ({ disablePointerDismissal, expectDismissed }) => {
          const { user } = await render(
            <React.Fragment>
              <TestDialog rootProps={{ modal: false, disablePointerDismissal }} />
              <button>After</button>
            </React.Fragment>,
          );

          await user.click(screen.getByTestId('trigger'));
          const close = await screen.findByRole('button', { name: 'Close' });
          await waitFor(() => expect(close).toHaveFocus());

          await user.tab();
          await flushMicrotasks();

          expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
          expect(screen.queryByRole('dialog') === null).toBe(expectDismissed);
        },
      );
    });

    describe('outside press event with backdrops', () => {
      it('uses intentional outside press with user backdrop (mouse): closes on click, not on mousedown', async () => {
        const handleOpenChange = vi.fn();

        await render(
          <TestDialog
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: false }}
            includeBackdrop
          />,
        );

        const backdrop = screen.getByTestId('backdrop');

        fireEvent.mouseDown(backdrop);
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(handleOpenChange.mock.calls.length).toBe(0);

        fireEvent.click(backdrop);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(handleOpenChange.mock.calls.length).toBe(1);
      });

      it('closing via intentional outside press with user backdrop (modal=true): works when portaled into a shadow DOM', async () => {
        const handleOpenChange = vi.fn();

        const container = document.body.appendChild(document.createElement('div'));
        const shadowRoot = container.attachShadow({ mode: 'open' });

        await render(
          <TestDialog
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: true }}
            portalProps={{ container: shadowRoot }}
            includeBackdrop
          />,
        );

        const backdrop = shadowRoot.querySelector('[data-testid="backdrop"]') as HTMLElement;

        fireEvent.click(backdrop);
        await waitFor(() => {
          expect(shadowRoot.querySelector('[role="dialog"]')).toBe(null);
        });
        expect(handleOpenChange.mock.calls.length).toBe(1);
      });

      it('hides the page around the shadow root it is portaled into while open', async () => {
        const host = document.body.appendChild(document.createElement('div'));
        const shadowRoot = host.attachShadow({ mode: 'open' });
        onTestFinished(() => host.remove());

        const { user } = await render(
          <div>
            <button data-testid="other">Other</button>
            <Dialog.Root>
              <Dialog.Trigger>Open</Dialog.Trigger>
              <Dialog.Portal container={shadowRoot}>
                <Dialog.Popup>
                  <Dialog.Title>Settings</Dialog.Title>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>,
        );
        const other = screen.getByTestId('other');
        const getPopup = () => shadowRoot.querySelector('[role="dialog"]');
        expect(other).not.toBeInaccessible();

        await user.click(screen.getByText('Open'));
        await waitFor(() => {
          expect(getPopup()).not.toBe(null);
        });
        await waitFor(() => {
          expect(other).toBeInaccessible();
        });
        expect(host).not.toBeInaccessible();
        expect(getPopup()!.closest('[aria-hidden]')).toBe(null);

        await user.keyboard('{Escape}');
        await waitFor(() => {
          expect(getPopup()).toBe(null);
        });
        expect(other).not.toBeInaccessible();
      });

      it('closing via outside press: works when clicking another element inside the same shadow root', async () => {
        const handleOpenChange = vi.fn();

        const host = document.body.appendChild(document.createElement('div'));
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const container = document.createElement('div');
        shadowRoot.appendChild(container);

        try {
          await render(
            <React.Fragment>
              <button data-testid="outside">Outside</button>
              <TestDialog
                rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: false }}
                portalProps={{ container: shadowRoot }}
              />
            </React.Fragment>,
            { container },
          );

          const outsideButton = shadowRoot.querySelector('[data-testid="outside"]') as HTMLElement;

          fireEvent.click(outsideButton);

          await waitFor(() => {
            expect(shadowRoot.querySelector('[role="dialog"]')).toBe(null);
          });

          expect(handleOpenChange.mock.calls.length).toBe(1);
          expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
        } finally {
          await act(async () => {
            host.remove();
          });
        }
      });

      it('closes when the outside press targets the document', async () => {
        const handleOpenChange = vi.fn();

        await render(
          <TestDialog
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: true }}
          />,
        );

        fireEvent.click(document);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(handleOpenChange.mock.calls.length).toBe(1);
        expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
      });

      it('suppresses only the click of a press that starts inside and ends on the document', async () => {
        const handleOpenChange = vi.fn();

        await render(
          <TestDialog
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: true }}
          />,
        );

        const popup = screen.getByTestId('dialog-popup');

        fireEvent.pointerDown(popup, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseDown(popup, { button: 0 });
        fireEvent.pointerUp(document, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseUp(document, { button: 0 });
        fireEvent.click(document);
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(handleOpenChange.mock.calls.length).toBe(0);

        fireEvent.pointerDown(document, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseDown(document, { button: 0 });
        fireEvent.pointerUp(document, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseUp(document, { button: 0 });
        fireEvent.click(document);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
      });

      it('closing via outside press: works when clicking outside the shadow root', async () => {
        const handleOpenChange = vi.fn();

        const host = document.body.appendChild(document.createElement('div'));
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const container = document.createElement('div');
        shadowRoot.appendChild(container);

        try {
          await render(
            <TestDialog
              rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: false }}
              portalProps={{ container: shadowRoot }}
            />,
            { container },
          );

          fireEvent.click(document.body);

          await waitFor(() => {
            expect(shadowRoot.querySelector('[role="dialog"]')).toBe(null);
          });

          expect(handleOpenChange.mock.calls.length).toBe(1);
          expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
        } finally {
          await act(async () => {
            host.remove();
          });
        }
      });

      it('closing via outside press: works for a modal dialog when clicking outside the shadow root', async () => {
        const handleOpenChange = vi.fn();

        const host = document.body.appendChild(document.createElement('div'));
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const container = document.createElement('div');
        shadowRoot.appendChild(container);

        try {
          await render(
            <TestDialog
              rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: true }}
              portalProps={{ container: shadowRoot }}
            />,
            { container },
          );

          fireEvent.click(document.body);

          await waitFor(() => {
            expect(shadowRoot.querySelector('[role="dialog"]')).toBe(null);
          });

          expect(handleOpenChange.mock.calls.length).toBe(1);
          expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
        } finally {
          await act(async () => {
            host.remove();
          });
        }
      });
    });

    it.skipIf(isJSDOM)('waits for the exit transition to finish before unmounting', async () => {
      const css = `
    .dialog {
      opacity: 0;
      transition: opacity 200ms;
    }
    .dialog[data-open] {
      opacity: 1;
    }
  `;

      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const notifyTransitionEnd = vi.fn();

      function TransitionTest(props: { open: boolean }) {
        return (
          <React.Fragment>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: css }} />
            <TestDialog
              rootProps={{ open: props.open, modal: false }}
              portalProps={{ keepMounted: true }}
              popupProps={{
                className: 'dialog',
                onTransitionEnd: notifyTransitionEnd,
                children: null,
              }}
            />
          </React.Fragment>
        );
      }

      const { setProps } = await render(<TransitionTest open />);

      await setProps({ open: false });
      expect(screen.queryByRole('dialog')).not.toBe(null);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });

      expect(notifyTransitionEnd.mock.calls.length).toBe(1);
    });

    describe('prop: modal', () => {
      it('makes other interactive elements on the page inert when a modal dialog is open', async () => {
        await render(<TestDialog rootProps={{ defaultOpen: true, modal: true }} />);

        expect(screen.getByRole('presentation', { hidden: true })).not.toBe(null);
      });

      it('does not make other interactive elements on the page inert when a non-modal dialog is open', async () => {
        await render(<TestDialog rootProps={{ defaultOpen: true, modal: false }} />);

        expect(screen.queryByRole('presentation')).toBe(null);
      });

      it('should render an internal backdrop when `true`', async () => {
        const { user } = await render(
          <div>
            <TestDialog rootProps={{ modal: true }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const popup = screen.getByRole('dialog');

        // focus guard -> internal backdrop
        expect(popup.previousElementSibling?.previousElementSibling).toHaveAttribute(
          'role',
          'presentation',
        );
      });

      it('should not render an internal backdrop when `false`', async () => {
        const { user } = await render(
          <div>
            <TestDialog rootProps={{ modal: false }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const popup = screen.getByRole('dialog');

        // focus guard -> internal backdrop
        expect(popup.previousElementSibling?.previousElementSibling).toBe(null);
      });
    });

    it('does not dismiss previous modal dialog when clicking new modal dialog', async () => {
      function App() {
        const [openNested, setOpenNested] = React.useState(false);
        const [openNested2, setOpenNested2] = React.useState(false);

        return (
          <div>
            <TestDialog
              triggerProps={{ children: 'Open base' }}
              popupProps={{
                children: <button onClick={() => setOpenNested(true)}>Open nested 1</button>,
              }}
            />
            <TestDialog
              rootProps={{ open: openNested, onOpenChange: setOpenNested }}
              popupProps={{
                children: <button onClick={() => setOpenNested2(true)}>Open nested 2</button>,
              }}
            />
            <TestDialog
              rootProps={{ open: openNested2, onOpenChange: setOpenNested2 }}
              popupProps={{ children: 'Final nested' }}
            />
          </div>
        );
      }

      const { user } = await render(<App />);

      const trigger = screen.getByRole('button', { name: 'Open base' });
      await user.click(trigger);

      const nestedButton1 = screen.getByRole('button', { name: 'Open nested 1' });
      await user.click(nestedButton1);

      const nestedButton2 = screen.getByRole('button', { name: 'Open nested 2' });
      await user.click(nestedButton2);

      const finalDialog = screen.getByText('Final nested');

      expect(finalDialog).not.toBe(null);
    });

    it('dismisses non-nested dialogs one by one', async () => {
      function App() {
        const [openNested, setOpenNested] = React.useState(false);
        const [openNested2, setOpenNested2] = React.useState(false);

        return (
          <div>
            <TestDialog
              triggerProps={{ children: 'Open base' }}
              popupProps={
                {
                  'data-testid': 'level-1',
                  children: <button onClick={() => setOpenNested(true)}>Open nested 1</button>,
                } as Dialog.Popup.Props
              }
            />
            <TestDialog
              rootProps={{ open: openNested, onOpenChange: setOpenNested }}
              popupProps={
                {
                  'data-testid': 'level-2',
                  children: <button onClick={() => setOpenNested2(true)}>Open nested 2</button>,
                } as Dialog.Popup.Props
              }
            />
            <TestDialog
              rootProps={{ open: openNested2, onOpenChange: setOpenNested2 }}
              popupProps={
                { 'data-testid': 'level-3', children: 'Final nested' } as Dialog.Popup.Props
              }
            />
          </div>
        );
      }

      await render(<App />);

      const trigger = screen.getByRole('button', { name: 'Open base' });
      fireEvent.click(trigger);

      const nestedButton1 = screen.getByRole('button', { name: 'Open nested 1' });
      fireEvent.click(nestedButton1);

      const nestedButton2 = screen.getByRole('button', { name: 'Open nested 2' });
      fireEvent.click(nestedButton2);

      const backdrops = Array.from(document.querySelectorAll('[role="presentation"]'));
      fireEvent.click(backdrops[backdrops.length - 1]);

      await waitFor(() => {
        expect(screen.queryByTestId('level-3')).toBe(null);
      });

      expect(screen.getByTestId('level-2')).toBeInTheDocument();
      expect(screen.getByTestId('level-1')).toBeInTheDocument();

      fireEvent.click(backdrops[backdrops.length - 2]);

      await waitFor(() => {
        expect(screen.queryByTestId('level-2')).toBe(null);
      });

      expect(screen.getByTestId('level-1')).toBeInTheDocument();

      fireEvent.click(backdrops[backdrops.length - 3]);

      await waitFor(() => {
        expect(screen.queryByTestId('level-1')).toBe(null);
      });
    });

    describe.skipIf(isJSDOM)('nested popups', () => {
      it('should not dismiss the dialog when dismissing outside a nested modal menu', async () => {
        const { user } = await render(
          <TestDialog
            popupProps={{
              children: (
                <Menu.Root>
                  <Menu.Trigger>Open menu</Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner data-testid="menu-positioner">
                      <Menu.Popup>
                        <Menu.Item>Item</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              ),
            }}
          />,
        );

        const dialogTrigger = screen.getByRole('button', { name: 'Open' });
        await user.click(dialogTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const menuTrigger = screen.getByRole('button', { name: 'Open menu' });

        await user.click(menuTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const menuPositioner = screen.getByTestId('menu-positioner');
        const menuInternalBackdrop = menuPositioner.previousElementSibling as HTMLElement;

        await user.click(menuInternalBackdrop);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const dialogPopup = screen.getByTestId('dialog-popup');
        const dialogInternalBackdrop = dialogPopup.previousElementSibling
          ?.previousElementSibling as HTMLElement;

        await user.click(dialogInternalBackdrop);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });

      it('should not dismiss the dialog when dismissing outside a nested select popup', async () => {
        const { user } = await render(
          <TestDialog
            popupProps={{
              children: (
                <Select.Root>
                  <Select.Trigger data-testid="select-trigger">Open select</Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner data-testid="select-positioner">
                      <Select.Popup>
                        <Select.Item>Item</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              ),
            }}
          />,
        );

        const dialogTrigger = screen.getByRole('button', { name: 'Open' });
        await user.click(dialogTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const selectTrigger = screen.getByTestId('select-trigger');

        await user.click(selectTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('listbox')).not.toBe(null);
        });

        const selectPositioner = screen.getByTestId('select-positioner');
        const selectInternalBackdrop = selectPositioner.previousElementSibling as HTMLElement;

        await user.click(selectInternalBackdrop);

        await waitFor(() => {
          expect(screen.queryByRole('listbox')).toBe(null);
        });
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const dialogPopup = screen.getByTestId('dialog-popup');
        const dialogInternalBackdrop = dialogPopup.previousElementSibling
          ?.previousElementSibling as HTMLElement;

        await user.click(dialogInternalBackdrop);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });

      it('should not close the parent menu when Escape is pressed in a nested dialog', async () => {
        const { user } = await render(
          <Menu.Root>
            <Menu.Trigger>Open menu</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <TestDialog
                    triggerProps={{ children: 'Open dialog' }}
                    triggerWrapper={(trigger) => (
                      <Menu.Item closeOnClick={false} render={trigger} nativeButton />
                    )}
                  ></TestDialog>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        const menuTrigger = screen.getByRole('button', { name: 'Open menu' });
        await user.click(menuTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const dialogTrigger = screen.getByRole('menuitem', { name: 'Open dialog' });
        await user.click(dialogTrigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.keyboard('[Escape]');

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });
      });
    });

    describe.skipIf(isJSDOM)('pointerdown removal', () => {
      it('moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses', async () => {
        function Test() {
          const [showButton, setShowButton] = React.useState(true);
          return (
            <TestDialog
              rootProps={{ defaultOpen: true, modal: 'trap-focus' }}
              popupProps={{
                children: showButton && (
                  <button
                    data-testid="remove"
                    onPointerDown={(event) => {
                      // Otherwise the browser can focus the popup on mousedown even if
                      // focus recovery is broken.
                      event.preventDefault();
                      setShowButton(false);
                    }}
                  >
                    Remove on pointer down
                  </button>
                ),
              }}
            />
          );
        }

        const { user } = await render(<Test />);

        const removeButton = screen.getByTestId('remove');
        await waitFor(() => {
          expect(removeButton).toHaveFocus();
        });
        // Exercise the browser's focus behavior when the press target disappears.
        const { userEvent } = await import('vitest/browser');
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => {
          await userEvent.click(removeButton);
        });
        expect(removeButton).not.toBeInTheDocument();

        const popup = screen.getByTestId('dialog-popup');
        await waitFor(() => {
          expect(popup).toHaveFocus();
        });

        await user.click(document.body);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });

      it('dismisses on first outside click after a NumberField scrub interaction', async () => {
        const originalRequestPointerLock = Element.prototype.requestPointerLock;
        const requestPointerLockSpy = vi.fn(() => Promise.resolve());

        try {
          Element.prototype.requestPointerLock =
            requestPointerLockSpy as typeof originalRequestPointerLock;

          await render(
            <ContainedTriggerDialog
              rootProps={{ defaultOpen: true, modal: false }}
              popupProps={{
                children: (
                  <NumberField.Root defaultValue={100}>
                    <NumberField.ScrubArea data-testid="scrub-area">
                      <span>Amount</span>
                    </NumberField.ScrubArea>
                    <NumberField.Input aria-label="Amount" />
                  </NumberField.Root>
                ),
              }}
            />,
          );

          const scrubArea = screen.getByTestId('scrub-area');

          fireEvent.pointerDown(scrubArea, { pointerType: 'mouse', button: 0 });
          fireEvent.mouseDown(scrubArea, { button: 0 });
          fireEvent.pointerUp(document.body, { pointerType: 'mouse', button: 0 });
          fireEvent.mouseUp(document.body, { button: 0 });
          await flushMicrotasks();

          fireEvent.click(document.body);

          await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBe(null);
          });
          // NumberField avoids native pointer lock on WebKit to prevent layout shifts.
          expect(requestPointerLockSpy).toHaveBeenCalledTimes(platform.engine.webkit ? 0 : 1);
        } finally {
          Element.prototype.requestPointerLock = originalRequestPointerLock;
        }
      });
    });

    describe.skipIf(isJSDOM)('prop: onOpenChangeComplete', () => {
      it('waits for a restarted enter animation to finish', async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        const onOpenChangeComplete = vi.fn();

        function Test() {
          const style = `
            @keyframes test-enter-a {
              from {
                opacity: 0;
              }
            }

            @keyframes test-enter-b {
              from {
                opacity: 0;
              }
            }

            .animation-test-indicator.animation-a[data-open] {
              animation: test-enter-a 300ms linear;
            }

            .animation-test-indicator.animation-b[data-open] {
              animation: test-enter-b 300ms linear;
            }
          `;

          const [open, setOpen] = React.useState(false);
          const [variant, setVariant] = React.useState<'a' | 'b'>('a');

          return (
            <div>
              {/* eslint-disable-next-line react/no-danger */}
              <style dangerouslySetInnerHTML={{ __html: style }} />
              <button onClick={() => setOpen(true)}>Open externally</button>
              <button onClick={() => setVariant((v) => (v === 'a' ? 'b' : 'a'))}>
                Swap animation
              </button>
              <TestDialog
                rootProps={{ open, onOpenChange: setOpen, onOpenChangeComplete }}
                popupProps={{
                  className: `animation-test-indicator animation-${variant}`,
                }}
              />
            </div>
          );
        }

        const { user } = await render(<Test />);

        const openButton = screen.getByText('Open externally');
        await user.click(openButton);

        const popup = screen.getByTestId('dialog-popup');
        await waitFor(() => {
          expect(popup.getAnimations().length).not.toBe(0);
        });

        const swapButton = screen.getByText('Swap animation');
        await user.click(swapButton);

        await flushMicrotasks();
        expect(onOpenChangeComplete.mock.calls.length).toBe(0);

        await waitFor(() => {
          expect(onOpenChangeComplete.mock.calls.length).toBe(1);
        });
        expect(onOpenChangeComplete.mock.calls[0][0]).toBe(true);
      });

      it('does not get called on open when dismissed during the enter animation', async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        const onOpenChangeComplete = vi.fn();

        function Test() {
          const style = `
            .animation-test-indicator {
              opacity: 0;
              transition: opacity 200ms linear;
            }

            .animation-test-indicator[data-open] {
              opacity: 1;
            }

            .animation-test-indicator[data-open][data-starting-style] {
              opacity: 0;
            }

            .animation-test-indicator[data-ending-style] {
              opacity: 0;
            }
          `;

          const [open, setOpen] = React.useState(false);

          return (
            <div>
              {/* eslint-disable-next-line react/no-danger */}
              <style dangerouslySetInnerHTML={{ __html: style }} />
              <button onClick={() => setOpen(true)}>Open externally</button>
              <TestDialog
                rootProps={{ open, onOpenChange: setOpen, onOpenChangeComplete }}
                popupProps={{
                  className: 'animation-test-indicator',
                }}
              />
            </div>
          );
        }

        const { user } = await render(<Test />);

        const openButton = screen.getByText('Open externally');
        await user.click(openButton);

        await waitFor(() => {
          expect(screen.queryByTestId('dialog-popup')).not.toBe(null);
        });

        const popup = screen.getByTestId('dialog-popup');
        await waitFor(() => {
          // A running animation implies at least one animation exists.
          expect(popup.getAnimations().some((anim) => anim.playState !== 'finished')).toBe(true);
        });

        await user.click(document.body);

        await waitFor(() => {
          expect(screen.queryByTestId('dialog-popup')).toBe(null);
        });

        expect(onOpenChangeComplete.mock.calls.length).toBe(1);
        expect(onOpenChangeComplete.mock.calls[0][0]).toBe(false);
      });
    });
  });

  it('does not close on a right-button outside press', async () => {
    const handleOpenChange = vi.fn();

    await render(
      <div>
        <button data-testid="outside">Outside</button>
        <Dialog.Root defaultOpen modal="trap-focus" onOpenChange={handleOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup>Dialog</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>,
    );

    fireEvent.pointerDown(screen.getByTestId('outside'), {
      bubbles: true,
      button: 2,
      pointerType: 'mouse',
    });

    await flushMicrotasks();

    expect(screen.getByRole('dialog')).not.toBe(null);
    expect(handleOpenChange.mock.calls.length).toBe(0);
  });

  it('closes one sibling dialog per Escape press when several open together', async () => {
    function SiblingDialog({ name }: { name: string }) {
      return (
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup data-testid={name}>
              <Dialog.Close>Close {name}</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }

    const { user } = await render(
      <React.Fragment>
        <SiblingDialog name="a" />
        <SiblingDialog name="b" />
        <SiblingDialog name="c" />
      </React.Fragment>,
    );

    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByTestId('c')).toBe(null);
    });
    expect(screen.queryByTestId('b')).not.toBe(null);

    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByTestId('b')).toBe(null);
    });
    expect(screen.queryByTestId('a')).not.toBe(null);

    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByTestId('a')).toBe(null);
    });
  });

  it('closes the newest sibling dialog on Escape after an older one remounts its popup', async () => {
    function Test({ popupKey }: { popupKey: number }) {
      return (
        <React.Fragment>
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup key={popupKey} initialFocus={false} data-testid="a" />
            </Dialog.Portal>
          </Dialog.Root>
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup initialFocus={false} data-testid="b" />
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    // Neither popup takes focus, so the remount can't move it and Escape reaches the document.
    const { setProps, user } = await render(<Test popupKey={0} />);
    const popupA = screen.getByTestId('a');

    await setProps({ popupKey: 1 });
    expect(screen.getByTestId('a')).not.toBe(popupA);
    expect(document.activeElement).toBe(document.body);

    await user.keyboard('[Escape]');

    await waitFor(() => {
      expect(screen.queryByTestId('b')).toBe(null);
    });
    expect(screen.queryByTestId('a')).not.toBe(null);
  });

  it.skipIf(isJSDOM)('plays its enter transition when it has nothing to focus', async () => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    const onTransitionRun = vi.fn();
    // React 18 doesn't have the event.
    document.addEventListener('transitionrun', onTransitionRun, { once: true });
    const { user } = await render(
      <Dialog.Root>
        <style>
          {`.enter-test { transition: opacity 50ms; }
            .enter-test[data-starting-style] { opacity: 0; }`}
        </style>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup className="enter-test">Loading</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );

    await user.click(screen.getByText('Open'));

    // Reading a style here would make Firefox apply the starting one, which hides the bug.
    await waitFor(() => {
      expect(onTransitionRun).toHaveBeenCalledTimes(1);
    });
  });

  it('stays open on a tap that closes a modal menu portaled out of it', async () => {
    const onOpenChange = vi.fn();
    function App() {
      const containerRef = React.useRef<HTMLDivElement>(null);
      return (
        <React.Fragment>
          <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
            <Dialog.Portal container={containerRef}>
              <Dialog.Popup data-testid="dialog">
                <Menu.Root>
                  <Menu.Trigger>Menu</Menu.Trigger>
                  <Menu.Portal container={containerRef}>
                    <Menu.Positioner data-testid="menu">
                      <Menu.Popup />
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <div ref={containerRef} data-testid="container" />
        </React.Fragment>
      );
    }
    const { user } = await render(<App />);
    await user.click(await screen.findByText('Menu'));
    const backdrop = (await screen.findByTestId('menu')).parentElement!.querySelector(
      '[role="presentation"]:not([data-testid])',
    )!;
    const touch = { identifier: 1, target: backdrop, clientX: 0, clientY: 0 };

    fireEvent.pointerDown(backdrop, { pointerType: 'touch' });
    fireTouch(backdrop, 'touchstart', { touches: [touch], changedTouches: [touch] });
    fireEvent.pointerUp(backdrop, { pointerType: 'touch' });
    fireTouch(backdrop, 'touchend', { touches: [], changedTouches: [touch] });
    fireEvent.mouseDown(backdrop);
    expect(backdrop).not.toBeInTheDocument();
    // The tap ends on the dialog below, so its click lands on the closest ancestor of the two.
    fireEvent.mouseUp(screen.getByTestId('dialog'));
    fireEvent.click(screen.getByTestId('container'), { detail: 1 });

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.skipIf(isJSDOM)(
    'stays open on an outside press that synchronously closes a dialog nested in it',
    async () => {
      function NestedDialog() {
        const [open, setOpen] = React.useState(true);
        return (
          <Dialog.Root
            open={open}
            modal={false}
            onOpenChange={(nextOpen) => ReactDOM.flushSync(() => setOpen(nextOpen))}
          >
            <Dialog.Portal>
              <Dialog.Popup data-testid="nested" />
            </Dialog.Portal>
          </Dialog.Root>
        );
      }
      const { user } = await render(
        <React.Fragment>
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Portal>
              <Dialog.Popup data-testid="parent">
                <NestedDialog />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <div data-testid="outside">Outside</div>
        </React.Fragment>,
      );
      expect(screen.getByTestId('nested')).toBeVisible();

      await user.click(screen.getByTestId('outside'));

      expect(screen.queryByTestId('nested')).toBe(null);
      expect(screen.getByTestId('parent')).toBeVisible();
    },
  );

  it.skipIf(isJSDOM)(
    'keeps a persistent dialog open on an Escape that closes a combobox when React renders into the document',
    async () => {
      const iframe = document.body.appendChild(document.createElement('iframe'));
      const doc = iframe.contentDocument!;
      const onDialogOpenChange = vi.fn();
      const onComboboxOpenChange = vi.fn();

      function App() {
        const containerRef = React.useRef<HTMLDivElement>(null);
        return (
          <html lang="en">
            <head />
            <body>
              <Dialog.Root
                defaultOpen
                modal={false}
                disablePointerDismissal
                onOpenChange={onDialogOpenChange}
              >
                <Dialog.Portal container={containerRef}>
                  <Dialog.Popup initialFocus={false} data-testid="dialog" />
                </Dialog.Portal>
              </Dialog.Root>
              <Combobox.Root items={['a']} onOpenChange={onComboboxOpenChange}>
                <Combobox.Input />
                <Combobox.Portal container={containerRef}>
                  <Combobox.Positioner>
                    <Combobox.Popup />
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
              <div ref={containerRef} />
            </body>
          </html>
        );
      }

      const root = ReactDOMClient.createRoot(doc);
      try {
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => root.render(<App />));
        const input = doc.querySelector('input')!;
        expect(doc.querySelector('[data-testid="dialog"]')).not.toBe(null);
        await act(async () => input.focus());
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        await flushMicrotasks();
        expect(onComboboxOpenChange).toHaveBeenLastCalledWith(true, expect.anything());

        fireEvent.keyDown(input, { key: 'Escape' });
        await flushMicrotasks();

        expect(onComboboxOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
        expect(onDialogOpenChange).not.toHaveBeenCalled();
      } finally {
        await act(async () => root.unmount());
        iframe.remove();
      }
    },
  );

  it('closes a popover opened during a nested dialog, not the parent, on Escape after the nested dialog closes', async () => {
    const onPopoverOpenChange = vi.fn();

    // The parent dialog stops handling Escape while its nested dialog is open.
    function Test({ nestedOpen, popoverOpen }: { nestedOpen: boolean; popoverOpen: boolean }) {
      return (
        <React.Fragment>
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Portal>
              <Dialog.Popup initialFocus={false} data-testid="parent">
                <Dialog.Root open={nestedOpen} modal={false}>
                  <Dialog.Portal>
                    <Dialog.Popup initialFocus={false} data-testid="nested" />
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Popover.Root open={popoverOpen} onOpenChange={onPopoverOpenChange}>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup initialFocus={false} data-testid="popover" />
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </React.Fragment>
      );
    }

    const { setProps, user } = await render(<Test nestedOpen popoverOpen={false} />);
    expect(screen.getByTestId('nested')).not.toBe(null);

    await setProps({ nestedOpen: true, popoverOpen: true });
    expect(screen.getByTestId('popover')).not.toBe(null);

    await setProps({ nestedOpen: false, popoverOpen: true });
    await waitFor(() => {
      expect(screen.queryByTestId('nested')).toBe(null);
    });
    expect(document.activeElement).toBe(document.body);

    await user.keyboard('[Escape]');

    expect(onPopoverOpenChange.mock.calls.length).toBe(1);
    expect(onPopoverOpenChange.mock.calls[0][0]).toBe(false);
    expect(onPopoverOpenChange.mock.calls[0][1].reason).toBe(REASONS.escapeKey);
    expect(screen.queryByTestId('parent')).not.toBe(null);
  });

  describe('closed shadow root', () => {
    const reactGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

    let host: HTMLElement;
    let shadowRoot: ShadowRoot;
    let container: HTMLElement;

    beforeEach(() => {
      host = document.body.appendChild(document.createElement('div'));
      shadowRoot = host.attachShadow({ mode: 'closed' });
      container = shadowRoot.appendChild(document.createElement('div'));
    });

    afterEach(async () => {
      await act(async () => {
        host.remove();
      });
    });

    async function query(testId: string) {
      const selector = `[data-testid="${testId}"]`;
      return waitFor(() => {
        const element = shadowRoot.querySelector(selector) ?? document.querySelector(selector);
        expect(element).not.toBe(null);
        return element as HTMLElement;
      });
    }

    async function click(testId: string) {
      const element = await query(testId);
      // For trusted input, the browser flushes React's microtask-scheduled update before
      // the press reaches the shadow host. `act()` and synthetic dispatch would defer it.
      const flush = () => ReactDOM.flushSync(() => {});
      shadowRoot.addEventListener('click', flush);
      reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        element.click();
      } finally {
        reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
        shadowRoot.removeEventListener('click', flush);
      }
      await flushMicrotasks();
    }

    type PortalContainer = 'shadow root' | 'body' | undefined;

    const resolveContainer = (target: PortalContainer) =>
      target && { 'shadow root': shadowRoot, body: document.body }[target];

    const nestedKinds = [
      {
        name: 'modal dialog',
        modal: true,
        render: (portalContainer: ShadowRoot | HTMLElement | undefined) => (
          <Dialog.Root>
            <Dialog.Trigger data-testid="open-nested">Open nested</Dialog.Trigger>
            <Dialog.Portal container={portalContainer}>
              <Dialog.Backdrop />
              <Dialog.Popup data-testid="nested">
                <Dialog.Close data-testid="close-nested">Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        ),
      },
      {
        name: 'non-modal dialog',
        modal: false,
        render: (portalContainer: ShadowRoot | HTMLElement | undefined) => (
          <Dialog.Root modal={false}>
            <Dialog.Trigger data-testid="open-nested">Open nested</Dialog.Trigger>
            <Dialog.Portal container={portalContainer}>
              <Dialog.Popup data-testid="nested">
                <Dialog.Close data-testid="close-nested">Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        ),
      },
      {
        name: 'alert dialog',
        modal: true,
        render: (portalContainer: ShadowRoot | HTMLElement | undefined) => (
          <AlertDialog.Root>
            <AlertDialog.Trigger data-testid="open-nested">Open nested</AlertDialog.Trigger>
            <AlertDialog.Portal container={portalContainer}>
              <AlertDialog.Backdrop />
              <AlertDialog.Popup data-testid="nested">
                <AlertDialog.Close data-testid="close-nested">Close</AlertDialog.Close>
              </AlertDialog.Popup>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        ),
      },
    ];

    // `undefined` means the portal's default: the parent portal's node, else the body.
    const portalSetups: Array<{ outer: PortalContainer; nested: PortalContainer }> = [
      { outer: 'shadow root', nested: undefined },
      { outer: 'shadow root', nested: 'shadow root' },
      { outer: 'shadow root', nested: 'body' },
      { outer: undefined, nested: undefined },
      { outer: undefined, nested: 'shadow root' },
    ];

    describe.for(nestedKinds)('nested $name', (nestedKind) => {
      it.for(portalSetups)(
        'keeps the parent open on close (outer: $outer, nested: $nested)',
        async ({ outer, nested }) => {
          const handleOpenChange = vi.fn();

          await render(
            <Dialog.Root defaultOpen modal={nestedKind.modal} onOpenChange={handleOpenChange}>
              <Dialog.Portal container={resolveContainer(outer)}>
                {nestedKind.modal && <Dialog.Backdrop />}
                <Dialog.Popup data-testid="outer">
                  {nestedKind.render(resolveContainer(nested))}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>,
            { container },
          );

          await click('open-nested');
          await query('nested');

          await click('close-nested');

          expect(await query('outer')).not.toBe(null);
          expect(shadowRoot.querySelector('[data-testid="nested"]')).toBe(null);
          expect(document.querySelector('[data-testid="nested"]')).toBe(null);
          expect(handleOpenChange).not.toHaveBeenCalled();
        },
      );
    });

    it('still dismisses on a press outside the popup', async () => {
      const handleOpenChange = vi.fn();

      await render(
        <React.Fragment>
          <div data-testid="outside">Outside</div>
          <Dialog.Root defaultOpen modal={false} onOpenChange={handleOpenChange}>
            <Dialog.Portal container={shadowRoot}>
              <Dialog.Popup data-testid="outer" />
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>,
        { container },
      );

      await query('outer');
      await click('outside');

      expect(shadowRoot.querySelector('[data-testid="outer"]')).toBe(null);
      expect(handleOpenChange.mock.calls.length).toBe(1);
      expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
    });
  });

  describe.skipIf(isJSDOM)('touch outside press', () => {
    function createTouch(
      target: EventTarget,
      point: { clientX: number; clientY: number },
      identifier = 1,
    ) {
      return { identifier, target, ...point };
    }

    // Simulates a finger tapping outside the dialog: a `touchstart`, a small
    // (~6px) `touchmove` that marks the press as a dismiss without crossing the
    // 10px threshold that would dismiss during the move itself, and a `touchend`
    // whose lifted point is reported in `changedTouches` (`touches` is empty),
    // mirroring real browsers.
    function tapOutside(element: HTMLElement) {
      const start = { clientX: 50, clientY: 50 };
      const end = { clientX: 50, clientY: 56 };

      fireTouch(element, 'touchstart', {
        touches: [createTouch(element, start)],
      });

      fireTouch(element, 'touchmove', {
        touches: [createTouch(element, end)],
      });

      fireTouch(element, 'touchend', {
        changedTouches: [createTouch(element, end)],
      });
    }

    async function expectClosesOnTouchTapOutside(modal: false | 'trap-focus') {
      const handleOpenChange = vi.fn();

      await render(
        <div>
          <button data-testid="outside">Outside</button>
          <Dialog.Root defaultOpen modal={modal} onOpenChange={handleOpenChange}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>,
      );

      expect(screen.queryByRole('dialog')).not.toBe(null);

      tapOutside(screen.getByTestId('outside'));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
    }

    it('closes a non-modal dialog without a backdrop', async () => {
      await expectClosesOnTouchTapOutside(false);
    });

    it('closes a trap-focus dialog without a backdrop', async () => {
      await expectClosesOnTouchTapOutside('trap-focus');
    });

    it('does not close when another touch is still active on touchend', async () => {
      const handleOpenChange = vi.fn();

      await render(
        <div>
          <button data-testid="outside">Outside</button>
          <Dialog.Root defaultOpen modal={false} onOpenChange={handleOpenChange}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>,
      );

      const outside = screen.getByTestId('outside');
      const touch1Start = createTouch(outside, { clientX: 50, clientY: 50 });
      const touch2Start = createTouch(outside, { clientX: 70, clientY: 70 }, 2);
      const touch1End = createTouch(outside, { clientX: 50, clientY: 56 });

      fireTouch(outside, 'touchstart', {
        touches: [touch1Start, touch2Start],
      });

      fireTouch(outside, 'touchmove', {
        touches: [touch1End, touch2Start],
        changedTouches: [touch1End],
      });

      fireTouch(outside, 'touchend', {
        changedTouches: [touch1End],
        touches: [touch2Start],
      });

      await flushMicrotasks();

      expect(screen.queryByRole('dialog')).not.toBe(null);
      expect(handleOpenChange.mock.calls.length).toBe(0);
    });

    it('does not close when two touches are lifted simultaneously on touchend', async () => {
      const handleOpenChange = vi.fn();

      await render(
        <div>
          <button data-testid="outside">Outside</button>
          <Dialog.Root defaultOpen modal={false} onOpenChange={handleOpenChange}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>,
      );

      const outside = screen.getByTestId('outside');
      const touch1Start = createTouch(outside, { clientX: 50, clientY: 50 });
      const touch2Start = createTouch(outside, { clientX: 70, clientY: 70 }, 2);
      const touch1End = createTouch(outside, { clientX: 50, clientY: 56 });
      const touch2End = createTouch(outside, { clientX: 70, clientY: 76 }, 2);

      fireTouch(outside, 'touchstart', {
        touches: [touch1Start, touch2Start],
      });

      fireTouch(outside, 'touchmove', {
        touches: [touch1End, touch2End],
      });

      fireTouch(outside, 'touchend', {
        changedTouches: [touch1End, touch2End],
        touches: [],
      });

      await flushMicrotasks();

      expect(screen.queryByRole('dialog')).not.toBe(null);
      expect(handleOpenChange.mock.calls.length).toBe(0);
    });

    it('does not close when multiple touches move past the drag dismissal threshold', async () => {
      const handleOpenChange = vi.fn();

      await render(
        <div>
          <button data-testid="outside">Outside</button>
          <Dialog.Root defaultOpen modal={false} onOpenChange={handleOpenChange}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>,
      );

      const outside = screen.getByTestId('outside');
      const touch1Start = createTouch(outside, { clientX: 50, clientY: 50 });
      const touch2Start = createTouch(outside, { clientX: 70, clientY: 70 }, 2);
      const touch1Move = createTouch(outside, { clientX: 50, clientY: 70 });
      const touch2Move = createTouch(outside, { clientX: 70, clientY: 90 }, 2);

      fireTouch(outside, 'touchstart', {
        touches: [touch1Start, touch2Start],
      });

      fireTouch(outside, 'touchmove', {
        touches: [touch1Move, touch2Move],
      });

      await flushMicrotasks();

      expect(screen.queryByRole('dialog')).not.toBe(null);
      expect(handleOpenChange.mock.calls.length).toBe(0);
    });

    it('closes as soon as a single touch moves past the drag dismissal threshold', async () => {
      const handleOpenChange = vi.fn();

      await render(
        <div>
          <button data-testid="outside">Outside</button>
          <Dialog.Root defaultOpen modal={false} onOpenChange={handleOpenChange}>
            <Dialog.Portal>
              <Dialog.Popup>Dialog</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>,
      );

      const outside = screen.getByTestId('outside');
      const touchStart = createTouch(outside, { clientX: 50, clientY: 50 });
      const touchMove = createTouch(outside, { clientX: 50, clientY: 70 });

      fireTouch(outside, 'touchstart', {
        touches: [touchStart],
      });

      fireTouch(outside, 'touchmove', {
        touches: [touchMove],
      });

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      expect(handleOpenChange.mock.calls.length).toBe(1);
      expect(handleOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
    });
  });

  describe('external scroll lock handoff', () => {
    afterEach(() => {
      document.documentElement.removeAttribute('style');
      document.body.removeAttribute('style');
      document.body.removeAttribute('data-scroll-locked');
    });

    // Each entry reproduces a real third-party locker's exact DOM mechanism. Their cleanup is
    // deferred past our own deferred lock, which is what an exit animation does in practice.
    describe.skipIf(isJSDOM)('when a third-party overlay is still unlocking', () => {
      describe.for([
        {
          name: 'react-remove-scroll, via an attribute and a stylesheet',
          lock: () => {
            const style = document.createElement('style');
            style.textContent = 'body[data-scroll-locked]{overflow:hidden!important;}';
            document.head.appendChild(style);
            document.body.setAttribute('data-scroll-locked', '1');
            return () => {
              style.remove();
              document.body.removeAttribute('data-scroll-locked');
            };
          },
        },
        {
          name: 'silk-hq, via the <body> overflow shorthand',
          lock: () => {
            document.body.style.setProperty('overflow', 'hidden');
            return () => document.body.style.removeProperty('overflow');
          },
        },
        {
          name: 'Ariakit, via <html> overflow longhands',
          lock: () => {
            const { style } = document.documentElement;
            style.setProperty('scrollbar-gutter', 'stable');
            style.setProperty('overflow-x', 'hidden');
            style.setProperty('overflow-y', 'hidden');
            return () => {
              style.removeProperty('scrollbar-gutter');
              style.removeProperty('overflow-x');
              style.removeProperty('overflow-y');
            };
          },
        },
      ])('$name', ({ lock }) => {
        it('keeps the page locked until it takes over, and unlocks on close', async () => {
          function App() {
            const [open, setOpen] = React.useState(false);
            const timeout = useTimeout();

            return (
              <React.Fragment>
                <button
                  onClick={() => {
                    timeout.start(200, lock());
                    setOpen(true);
                  }}
                >
                  Open dialog
                </button>
                <Dialog.Root open={open} onOpenChange={setOpen}>
                  <Dialog.Portal>
                    <Dialog.Popup>
                      <Dialog.Close>Close dialog</Dialog.Close>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </React.Fragment>
            );
          }

          await render(<App />);
          expect(`initial: ${isPageLocked()}`).toBe('initial: false');

          fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
          await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBe(null);
          });

          // Spans the external unlock at 200ms: there must be no gap where the page scrolls.
          for (const at of [0, 120, 260, 400]) {
            // eslint-disable-next-line no-await-in-loop
            await act(async () => {
              await wait(at === 0 ? 0 : 140);
            });
            expect(`t${at}: ${isPageLocked()}`).toBe(`t${at}: true`);
          }

          fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
          await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBe(null);
          });
          await waitFor(() => {
            expect(`after close: ${isPageLocked()}`).toBe('after close: false');
          });
        });
      });
    });

    it('locks immediately when an external <body> lock cannot affect the page', async () => {
      // <html> owns the viewport scroll, so `overflow: hidden` on <body> leaves the page
      // scrollable and must not be mistaken for an effective lock.
      document.documentElement.style.overflowY = 'scroll';
      document.body.style.overflowY = 'hidden';

      await render(
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup>
              <Dialog.Close>Close dialog</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      // Flush the scroll locker's deferred lock, scheduled on a 0ms timeout.
      await act(async () => {
        await wait(0);
      });

      expect(hasOwnScrollLock(document)).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
      await waitFor(() => {
        expect(hasOwnScrollLock(document)).toBe(false);
      });
    });
  });

  it.skipIf(isJSDOM)(
    'returns focus to the menu trigger when a detached dialog trigger unmounts',
    async () => {
      function MenuDialog() {
        const dialogHandle = useRefWithInit(() => Dialog.createHandle()).current;

        return (
          <React.Fragment>
            <Menu.Root>
              <Menu.Trigger>Open menu</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item render={<Dialog.Trigger handle={dialogHandle} />} nativeButton>
                      Open dialog
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>

            <Dialog.Root handle={dialogHandle}>
              <Dialog.Portal>
                <Dialog.Popup>Dialog content</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<MenuDialog />);

      const menuTrigger = screen.getByRole('button', { name: 'Open menu' });
      await user.click(menuTrigger);

      const menu = await screen.findByRole('menu');
      await waitFor(() => {
        expect(menu).toHaveFocus();
      });

      const dialogTrigger = await screen.findByRole('menuitem', { name: 'Open dialog' });
      await user.click(dialogTrigger);

      await screen.findByRole('dialog');
      await waitFor(() => {
        expect(screen.queryByRole('menu')).toBe(null);
      });

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await waitFor(() => {
        expect(menuTrigger).toHaveFocus();
      });
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'an autofocused element', autoFocus: true },
    { name: 'an element that does not take focus', autoFocus: false },
  ])(
    'does not return focus when unmounting the popup also replaces a focused outside element with $name',
    async ({ autoFocus }) => {
      function App() {
        const [editing, setEditing] = React.useState(false);

        return (
          <React.Fragment>
            <div>
              <Dialog.Root
                modal={false}
                onOpenChange={(nextOpen, eventDetails) => {
                  // Keeps the dialog open while focus is outside.
                  if (!nextOpen) {
                    eventDetails.cancel();
                  }
                }}
              >
                <Dialog.Trigger>Open dialog</Dialog.Trigger>
                {!editing && (
                  <Dialog.Portal>
                    <Dialog.Popup>Dialog content</Dialog.Popup>
                  </Dialog.Portal>
                )}
              </Dialog.Root>
            </div>
            <div>
              {editing ? (
                <input autoFocus={autoFocus} aria-label="Editor" />
              ) : (
                <button onKeyDown={() => setEditing(true)}>Edit</button>
              )}
            </div>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByRole('button', { name: 'Open dialog' }));
      const dialog = await screen.findByRole('dialog');
      await waitFor(() => {
        expect(dialog).toContainElement(document.activeElement as HTMLElement);
      });

      const edit = screen.getByRole('button', { name: 'Edit' });
      await act(async () => edit.focus());
      expect(edit).toHaveFocus();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      await user.keyboard('[Enter]');

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await flushMicrotasks();
      expect(
        autoFocus ? screen.getByRole('textbox', { name: 'Editor' }) : document.body,
      ).toHaveFocus();
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'an autofocused element', autoFocus: true },
    { name: 'an element that does not take focus', autoFocus: false },
  ])(
    'does not return focus when the popup unmounts together with an unrelated popover that has focus, mounting $name',
    async ({ autoFocus }) => {
      function App() {
        const [editing, setEditing] = React.useState(false);
        const [actionsOpen, setActionsOpen] = React.useState(false);

        return (
          <React.Fragment>
            <div>
              <Dialog.Root modal={false} disablePointerDismissal>
                <Dialog.Trigger>Open dialog</Dialog.Trigger>
                {!editing && (
                  <Dialog.Portal>
                    <Dialog.Popup>Dialog content</Dialog.Popup>
                  </Dialog.Portal>
                )}
              </Dialog.Root>
            </div>
            <div>
              <Popover.Root open={actionsOpen && !editing} onOpenChange={setActionsOpen}>
                <Popover.Trigger>Actions</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup initialFocus={false} finalFocus={false}>
                      <button onClick={() => setEditing(true)}>Edit</button>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </div>
            {editing && <input autoFocus={autoFocus} aria-label="Editor" />}
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByRole('button', { name: 'Open dialog' }));
      const dialog = await screen.findByRole('dialog');
      await waitFor(() => {
        expect(dialog).toContainElement(document.activeElement as HTMLElement);
      });

      await user.click(screen.getByRole('button', { name: 'Actions' }));
      const edit = await screen.findByRole('button', { name: 'Edit' });
      await act(async () => edit.focus());
      expect(edit).toHaveFocus();
      expect(dialog).toBeInTheDocument();

      await user.keyboard('[Enter]');

      const editor = await screen.findByRole('textbox', { name: 'Editor' });
      await waitFor(() => {
        expect(edit.isConnected).toBe(false);
      });
      await flushMicrotasks();
      expect(autoFocus ? editor : document.body).toHaveFocus();
    },
  );

  describe.skipIf(isJSDOM).each([
    { name: 'a controlled dialog opened from a menu item', detached: false },
    { name: 'a dialog opened by a detached trigger in a menu', detached: true },
  ])('focus return to the menu trigger from $name', ({ detached }) => {
    function MenuDialog(props: { popup: React.ReactNode }) {
      const dialogHandle = useRefWithInit(() => Dialog.createHandle()).current;
      const [open, setOpen] = React.useState(false);

      return (
        <React.Fragment>
          <Menu.Root>
            <Menu.Trigger>Open menu</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {detached ? (
                    <Menu.Item render={<Dialog.Trigger handle={dialogHandle} />} nativeButton>
                      Open dialog
                    </Menu.Item>
                  ) : (
                    <Menu.Item onClick={() => setOpen(true)}>Open dialog</Menu.Item>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>

          <Dialog.Root {...(detached ? { handle: dialogHandle } : { open, onOpenChange: setOpen })}>
            <Dialog.Portal>
              <Dialog.Popup>{props.popup}</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </React.Fragment>
      );
    }

    async function openDialog(ui: Parameters<typeof render>[0]) {
      const { user } = await render(ui);

      const menuTrigger = screen.getByRole('button', { name: 'Open menu' });
      await user.click(menuTrigger);
      await user.click(await screen.findByRole('menuitem', { name: 'Open dialog' }));

      await screen.findByRole('dialog');
      await waitFor(() => {
        expect(screen.queryByRole('menu')).toBe(null);
      });

      return { user, menuTrigger };
    }

    async function expectFocusReturn(menuTrigger: HTMLElement) {
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await waitFor(() => {
        expect(menuTrigger).toHaveFocus();
      });
    }

    function NestedPopover(props: { keepMounted?: boolean; openOnHover?: boolean }) {
      return (
        <Popover.Root>
          <Popover.Trigger openOnHover={props.openOnHover} delay={0}>
            Open popover
          </Popover.Trigger>
          <Popover.Portal keepMounted={props.keepMounted}>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover">
                <Dialog.Close>Close all</Dialog.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    it('returns focus when an autofocused input has focus', async () => {
      const { user, menuTrigger } = await openDialog(<MenuDialog popup={<input autoFocus />} />);

      // Closing the menu moves focus to its trigger after the input is autofocused.
      const input = screen.getByRole('textbox');
      await user.click(input);
      expect(input).toHaveFocus();

      await user.keyboard('[Escape]');

      await expectFocusReturn(menuTrigger);
    });

    it.each([
      { name: 'a nested popover', keepMounted: false },
      { name: 'a nested popover that stays mounted', keepMounted: true },
    ])('returns focus when the dialog closes together with $name', async ({ keepMounted }) => {
      const { user, menuTrigger } = await openDialog(
        <MenuDialog popup={<NestedPopover keepMounted={keepMounted} />} />,
      );

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      const closeAll = await screen.findByRole('button', { name: 'Close all' });
      await waitFor(() => {
        expect(screen.getByTestId('popover')).toContainElement(
          document.activeElement as HTMLElement,
        );
      });

      await user.click(closeAll);

      await expectFocusReturn(menuTrigger);
    });

    it('returns focus after a nested popover that stays mounted closed first', async () => {
      const { user, menuTrigger } = await openDialog(
        <MenuDialog popup={<NestedPopover keepMounted />} />,
      );

      const popoverTrigger = screen.getByRole('button', { name: 'Open popover' });
      await user.click(popoverTrigger);
      await waitFor(() => {
        expect(screen.getByTestId('popover')).toContainElement(
          document.activeElement as HTMLElement,
        );
      });

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(popoverTrigger).toHaveFocus();
      });
      expect(screen.queryByRole('dialog')).not.toBe(null);

      await user.keyboard('[Escape]');

      await expectFocusReturn(menuTrigger);
    });

    it('returns focus when the dialog closes from a nested popover opened by hover', async () => {
      const { user, menuTrigger } = await openDialog(
        <MenuDialog popup={<NestedPopover openOnHover />} />,
      );

      const popoverTrigger = screen.getByRole('button', { name: 'Open popover' });
      await waitFor(() => expect(popoverTrigger).toHaveFocus());
      await user.hover(popoverTrigger);
      // A popover opened by hover does not manage focus, so nothing else returns it.
      const closeAll = await screen.findByRole('button', { name: 'Close all' });
      await act(async () => closeAll.focus());
      expect(closeAll).toHaveFocus();

      await user.keyboard('[Enter]');

      await expectFocusReturn(menuTrigger);
    });
  });

  it.skipIf(isJSDOM)(
    'keeps focus trapped when dialog content contains a non-scrollable scroll area',
    async () => {
      const { user } = await render(
        <div>
          <button data-testid="outside-before">Outside before</button>
          <ContainedTriggerDialog
            rootProps={{ defaultOpen: true, modal: 'trap-focus' }}
            popupProps={{
              children: (
                <ScrollArea.Root style={{ width: 200, height: 200 }}>
                  <ScrollArea.Viewport
                    data-testid="viewport"
                    style={{ width: '100%', height: '100%' }}
                  >
                    <div style={{ width: 100, height: 100 }}>Non-scrollable content</div>
                  </ScrollArea.Viewport>
                </ScrollArea.Root>
              ),
            }}
            omitTrigger
          />
          <button data-testid="outside-after">Outside after</button>
        </div>,
      );

      const popup = screen.getByRole('dialog');
      const outsideBefore = screen.getByTestId('outside-before');
      const outsideAfter = screen.getByTestId('outside-after');

      await waitFor(() => {
        expect(popup.contains(document.activeElement)).toBe(true);
      });

      await user.keyboard('[Tab]');
      expect(popup.contains(document.activeElement)).toBe(true);

      await user.keyboard('[Tab]');
      expect(popup.contains(document.activeElement)).toBe(true);

      await user.keyboard('[ShiftLeft>][Tab][/ShiftLeft]');
      expect(popup.contains(document.activeElement)).toBe(true);

      expect(outsideBefore).not.toHaveFocus();
      expect(outsideAfter).not.toHaveFocus();
    },
  );

  it.skipIf(isJSDOM)(
    'returns focus into the dialog when a close confirmation opened by an outside press closes',
    async () => {
      function App() {
        const [open, setOpen] = React.useState(false);
        const [confirmationOpen, setConfirmationOpen] = React.useState(false);
        const [value, setValue] = React.useState('');

        return (
          <Dialog.Root
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              if (!nextOpen && value) {
                eventDetails.cancel();
                setConfirmationOpen(true);
                return;
              }
              setOpen(nextOpen);
            }}
          >
            <Dialog.Trigger data-testid="trigger">Tweet</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop data-testid="backdrop" />
              <Dialog.Popup>
                <textarea
                  data-testid="textarea"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </Dialog.Popup>
            </Dialog.Portal>
            <AlertDialog.Root open={confirmationOpen} onOpenChange={setConfirmationOpen}>
              <AlertDialog.Portal>
                <AlertDialog.Popup>
                  <AlertDialog.Close data-testid="go-back">Go back</AlertDialog.Close>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </Dialog.Root>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByTestId('trigger'));
      await screen.findByRole('dialog');

      const textarea = screen.getByTestId('textarea');
      await user.click(textarea);
      await user.keyboard('x');
      expect(textarea).toHaveFocus();

      // Pressing the backdrop moves focus to the body before the close is
      // canceled and the confirmation dialog opens.
      await user.click(screen.getByTestId('backdrop'));

      const goBack = await screen.findByTestId('go-back');
      await waitFor(() => {
        expect(goBack).toHaveFocus();
      });

      await user.keyboard('[Enter]');

      await waitFor(() => {
        expect(screen.queryByTestId('go-back')).toBe(null);
      });
      await waitFor(() => {
        expect(textarea).toHaveFocus();
      });
    },
  );

  it.skipIf(isJSDOM)(
    'does not leak a non-modal popup field into an unrelated dialog return focus',
    async () => {
      function App() {
        const [confirmationOpen, setConfirmationOpen] = React.useState(false);

        return (
          <React.Fragment>
            {/* Clicking this non-focusable surface blurs the field to the body and
                opens the confirmation while the body is focused. */}
            <div
              data-testid="surface"
              onClick={() => setConfirmationOpen(true)}
              style={{ width: 100, height: 100 }}
            >
              surface
            </div>

            {/* A non-modal dialog held open (controlled, no `onOpenChange`). Its field
                blurs to the body on the outside press, but because it is non-modal it
                must not feed the shared focus stack. */}
            <Dialog.Root open modal={false}>
              <Dialog.Portal>
                <Dialog.Popup>
                  <textarea data-testid="nonmodal-field" />
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>

            <AlertDialog.Root open={confirmationOpen} onOpenChange={setConfirmationOpen}>
              <AlertDialog.Portal>
                <AlertDialog.Popup>
                  <AlertDialog.Close data-testid="go-back">Go back</AlertDialog.Close>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      const field = screen.getByTestId('nonmodal-field');
      await user.click(field);
      expect(field).toHaveFocus();

      // Blur the field to the body and open the confirmation while it is focused.
      await user.click(screen.getByTestId('surface'));

      const goBack = await screen.findByTestId('go-back');
      await waitFor(() => {
        expect(goBack).toHaveFocus();
      });

      await user.keyboard('[Enter]');

      await waitFor(() => {
        expect(screen.queryByTestId('go-back')).toBe(null);
      });

      // The modal gate keeps the non-modal field out of the shared stack, so the
      // confirmation must not restore focus into the unrelated dialog.
      await flushMicrotasks();
      expect(field).not.toHaveFocus();
    },
  );
});

// The viewport takes its overflow from <html>, falling back to <body> when <html> doesn't
// establish its own scroll container. Whichever one propagates decides if the user can scroll.
function isPageLocked() {
  const html = document.documentElement;
  const { overflow, overflowX, overflowY } = getComputedStyle(html);
  const htmlScrolls = /auto|scroll|overlay|hidden|clip/.test(overflow + overflowY + overflowX);
  return /hidden|clip/.test(getComputedStyle(htmlScrolls ? html : document.body).overflowY);
}

// When <html> is the viewport scroller, Base UI hides its overflow to lock the page. An external
// <body> lock never touches <html>, so this distinguishes a lock Base UI applied itself from one
// it is still waiting to take over.
function hasOwnScrollLock(doc: Document) {
  return doc.documentElement.style.overflowX === 'hidden';
}

function DialogOpenChangeSpy(props: {
  onOpenChange: (details: { open: boolean; reason: string | null | undefined }) => void;
}) {
  const { onOpenChange } = props;
  const store = useDialogRootContext();

  React.useEffect(() => {
    function handleOpenChange(details: { open: boolean; reason: string | null | undefined }) {
      onOpenChange(details);
    }

    store.context.events.on('openChange', handleOpenChange);
    return () => {
      store.context.events.off('openChange', handleOpenChange);
    };
  }, [store, onOpenChange]);

  return null;
}

type TestDialogProps = {
  rootProps?: Omit<Dialog.Root.Props, 'children'>;
  triggerProps?: Dialog.Trigger.Props;
  portalProps?: Dialog.Portal.Props;
  popupProps?: Dialog.Popup.Props;
  omitTrigger?: boolean;
  includeBackdrop?: boolean;
  triggerWrapper?: (trigger: React.ReactElement) => React.ReactElement;
};

function ContainedTriggerDialog(props: TestDialogProps) {
  const {
    rootProps,
    triggerProps,
    portalProps,
    popupProps,
    omitTrigger = false,
    includeBackdrop = false,
    triggerWrapper = (trigger) => trigger,
  } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const { children: popupChildren, ...restPopupProps } = popupProps ?? {};
  const { children: portalChildren, ...restPortalProps } = portalProps ?? {};

  return (
    <Dialog.Root {...rootProps}>
      {!omitTrigger
        ? triggerWrapper(
            <Dialog.Trigger data-testid="trigger" {...restTriggerProps}>
              {triggerChildren ?? 'Open'}
            </Dialog.Trigger>,
          )
        : null}
      <Dialog.Portal {...restPortalProps}>
        {portalChildren ?? (
          <React.Fragment>
            {includeBackdrop ? (
              <Dialog.Backdrop
                data-testid="backdrop"
                style={{ position: 'fixed', zIndex: 10, inset: 0 }}
              />
            ) : null}
            <Dialog.Popup
              data-testid="dialog-popup"
              style={{ position: 'fixed', zIndex: 10 }}
              {...restPopupProps}
            >
              {popupChildren ?? (
                <React.Fragment>
                  <p>Dialog content</p>
                  <Dialog.Close>Close</Dialog.Close>
                </React.Fragment>
              )}
            </Dialog.Popup>
          </React.Fragment>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DetachedTriggerDialog(props: Omit<TestDialogProps, 'omitTrigger'>) {
  const { triggerProps, triggerWrapper = (trigger) => trigger } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const dialogHandle = useRefWithInit(() => Dialog.createHandle()).current;

  return (
    <React.Fragment>
      {triggerWrapper(
        <Dialog.Trigger data-testid="trigger" {...restTriggerProps} handle={dialogHandle}>
          {triggerChildren ?? 'Open'}
        </Dialog.Trigger>,
      )}
      <ContainedTriggerDialog
        {...props}
        rootProps={{ ...props.rootProps, handle: dialogHandle }}
        omitTrigger
      />
    </React.Fragment>
  );
}

function MultipleDetachedTriggersDialog(props: Omit<TestDialogProps, 'omitTrigger'>) {
  const { triggerProps, triggerWrapper = (trigger) => trigger } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const dialogHandle = useRefWithInit(() => Dialog.createHandle()).current;

  return (
    <React.Fragment>
      {triggerWrapper(
        <Dialog.Trigger data-testid="trigger" {...restTriggerProps} handle={dialogHandle}>
          {triggerChildren ?? 'Open'}
        </Dialog.Trigger>,
      )}
      <Dialog.Trigger data-testid="trigger-2" handle={dialogHandle}>
        Open another
      </Dialog.Trigger>
      <ContainedTriggerDialog
        {...props}
        rootProps={{ ...props.rootProps, handle: dialogHandle }}
        omitTrigger
      />
    </React.Fragment>
  );
}
