import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { SafeReact } from '@base-ui/utils/safeReact';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  popupFocusConformanceTests,
} from '#test-utils';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import { useDrawerRootContext } from '../root/DrawerRootContext';
import { dialogPopupKeyTests } from '../../../test/dialogPopupKeyTests';

function setHeight(element: HTMLElement | null, getValue: () => number) {
  if (element) {
    Object.defineProperty(element, 'offsetHeight', { configurable: true, get: getValue });
  }
}

function PopupHeightProbe() {
  const { popupHeight, onNestedFrontmostHeightChange } = useDrawerRootContext();

  return (
    <React.Fragment>
      <output data-testid="popup-height">{popupHeight}</output>
      <button onClick={() => onNestedFrontmostHeightChange({}, 200)}>Report nested height</button>
    </React.Fragment>
  );
}

describe('<Drawer.Popup />', () => {
  const { render } = createRenderer();

  dialogPopupKeyTests(Drawer, render);

  describe.each([
    { name: 'modal', modal: true, focusTrap: true },
    { name: 'modal="trap-focus"', modal: 'trap-focus', focusTrap: true },
    { name: 'non-modal', modal: false, focusTrap: false },
  ] as const)('$name', ({ modal, focusTrap }) => {
    popupFocusConformanceTests({
      render,
      focusTrap,
      restoreFocus: 'popup',
      defaultInitialFocus: 'popup',
      // The current trigger defers screen reader focus by one frame.
      immediateScreenReaderFocus: false,
      createComponent: ({ children, open, onOpenChange, keepMounted, ...focusProps }) => (
        <Drawer.Root open={open} onOpenChange={onOpenChange} modal={modal}>
          <Drawer.Trigger>Open</Drawer.Trigger>
          <Drawer.Portal keepMounted={keepMounted}>
            {modal === true && <Drawer.Backdrop />}
            <Drawer.Viewport>
              <Drawer.Popup {...focusProps}>
                {children}
                <Drawer.Close>Close</Drawer.Close>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      ),
    });
  });

  describeConformance(<Drawer.Popup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Drawer.Root open>
          <Drawer.Portal>
            <Drawer.Viewport>{node}</Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );
    },
  }));

  it('warns in development when not rendered within a viewport', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await render(
      <Drawer.Root open>
        <Drawer.Portal>
          <Drawer.Popup>Drawer</Drawer.Popup>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Base UI: <Drawer.Popup> expected to be rendered within <Drawer.Viewport>.',
        ),
      );
    });

    consoleErrorSpy.mockRestore();
  });

  it('warns without relying on React owner-stack support', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ownerStackSpy =
      typeof SafeReact.captureOwnerStack === 'function'
        ? vi.spyOn(SafeReact, 'captureOwnerStack').mockReturnValue(null)
        : null;

    try {
      await render(
        <Drawer.Root open>
          <Drawer.Portal>
            <Drawer.Popup>Drawer</Drawer.Popup>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          'Base UI: <Drawer.Popup> expected to be rendered within <Drawer.Viewport>. ' +
            'Omitting the viewport disables drawer swipe handling and touch scroll locking. ' +
            'Wrap <Drawer.Popup> in <Drawer.Viewport>.',
        );
      });
    } finally {
      ownerStackSpy?.mockRestore();
      consoleErrorSpy.mockRestore();
    }
  });

  it('defaults initial focus to the popup element', async () => {
    await render(
      <div>
        <input />
        <Drawer.Root modal={false}>
          <Drawer.Trigger>Open</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup data-testid="popup">
                <input data-testid="popup-input" />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      </div>,
    );

    await act(async () => {
      screen.getByRole('button', { name: 'Open' }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('popup')).toHaveFocus();
    });
    expect(screen.getByTestId('popup-input')).not.toHaveFocus();
  });

  it('leaves focus on the trigger when initial focus is disabled', async () => {
    const { user } = await render(
      <Drawer.Root modal={false}>
        <Drawer.Trigger>Open</Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup initialFocus={false}>Drawer</Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const trigger = screen.getByRole('button', { name: 'Open' });
    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeVisible();
    });
    expect(trigger).toHaveFocus();
  });

  describe('prop: id', () => {
    it('sets a custom id that the trigger controls', async () => {
      const { user } = await render(
        <Drawer.Root>
          <Drawer.Trigger>Open</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup id="custom-popup" />
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      expect(await screen.findByRole('dialog')).toHaveAttribute('id', 'custom-popup');
      expect(trigger).toHaveAttribute('aria-controls', 'custom-popup');
    });

    it('keeps the generated id when undefined', async () => {
      const { user } = await render(
        <Drawer.Root>
          <Drawer.Trigger>Open</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup id={undefined} />
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Open' });
      await user.click(trigger);

      const popup = await screen.findByRole('dialog');
      expect(popup.id).not.toBe('');
      expect(trigger).toHaveAttribute('aria-controls', popup.id);
    });
  });

  it('applies a negative snap point offset to upward drawers', async () => {
    await render(
      <Drawer.Root
        defaultSnapPoint="100px"
        open
        modal={false}
        snapPoints={['100px', '300px']}
        swipeDirection="up"
      >
        <Drawer.Portal>
          <Drawer.Viewport ref={(element) => setHeight(element, () => 400)}>
            <Drawer.Popup data-testid="popup" ref={(element) => setHeight(element, () => 300)}>
              Drawer
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('popup').style.getPropertyValue('--drawer-snap-point-offset')).toBe(
        '-200px',
      );
    });
    expect(screen.getByTestId('popup')).toHaveAttribute('data-swipe-direction', 'up');
  });

  it('keeps the last measured popup height while nested content stretches it', async () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const OriginalResizeObserver = globalThis.ResizeObserver;
    let popupHeight = 100;

    globalThis.ResizeObserver = class ResizeObserverStub {
      constructor(callback: ResizeObserverCallback) {
        resizeCallbacks.push(callback);
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    };

    try {
      const { user } = await render(
        <Drawer.Root open modal={false}>
          <PopupHeightProbe />
          <Drawer.Portal>
            <Drawer.Viewport ref={(element) => setHeight(element, () => 400)}>
              <Drawer.Popup ref={(element) => setHeight(element, () => popupHeight)}>
                Drawer
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('popup-height').textContent).toBe('100');
      });

      await user.click(screen.getByRole('button', { name: 'Report nested height' }));
      popupHeight = 150;
      await act(async () => {
        resizeCallbacks.forEach((callback) => callback([], {} as ResizeObserver));
      });

      expect(screen.getByTestId('popup-height').textContent).toBe('100');
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });

  it('does not throw when a popup render function produces no element', async () => {
    // @ts-expect-error - exercise resilience to a custom render component returning null.
    const popup = <Drawer.Popup render={() => null}>Drawer</Drawer.Popup>;

    await expect(
      render(
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Viewport>{popup}</Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      ),
    ).resolves.toBeDefined();
  });

  it('ignores a queued measurement after the popup unmounts', async () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const OriginalResizeObserver = globalThis.ResizeObserver;

    globalThis.ResizeObserver = class ResizeObserverStub {
      constructor(callback: ResizeObserverCallback) {
        resizeCallbacks.push(callback);
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    };

    function TestCase({ showPopup }: { showPopup: boolean }) {
      return (
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Viewport>
              {showPopup && <Drawer.Popup data-testid="popup">Drawer</Drawer.Popup>}
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }

    try {
      const { setProps } = await render(<TestCase showPopup />);
      expect(screen.getByTestId('popup')).toBeVisible();
      const callbacks = resizeCallbacks.slice();

      await setProps({ showPopup: false });
      expect(screen.queryByTestId('popup')).toBe(null);

      await expect(
        act(async () => {
          callbacks.forEach((callback) => callback([], {} as ResizeObserver));
        }),
      ).resolves.toBeUndefined();
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
    }
  });

  it.skipIf(isJSDOM)(
    'includes border size in frontmost height CSS variable for nested drawers',
    async () => {
      await render(
        <Drawer.Root open>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup data-testid="parent-popup">
                <Drawer.Root open>
                  <Drawer.Portal>
                    <Drawer.Viewport>
                      <Drawer.Popup
                        data-testid="child-popup"
                        style={{
                          height: 100,
                          borderTop: '2px solid transparent',
                          borderBottom: '2px solid transparent',
                        }}
                      >
                        <div style={{ height: 10 }}>Child drawer</div>
                      </Drawer.Popup>
                    </Drawer.Viewport>
                  </Drawer.Portal>
                </Drawer.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>,
      );

      const parentPopup = screen.getByTestId('parent-popup');
      const childPopup = screen.getByTestId('child-popup');

      await waitFor(() => {
        expect(parentPopup.style.getPropertyValue('--drawer-frontmost-height')).toBe(
          `${childPopup.offsetHeight}px`,
        );
      });
      expect(childPopup.offsetHeight).toBeGreaterThan(childPopup.scrollHeight);
    },
  );

  it('reports nested presence and frontmost height before passive effects', async () => {
    let passiveEffectFlushed = false;
    let heightReportedBeforePassiveEffect: boolean | null = null;
    let presenceReportedBeforePassiveEffect: boolean | null = null;
    const patchedDrawerContexts = new WeakSet<object>();

    function PassiveEffectBoundary({ childOpen }: { childOpen: boolean }) {
      React.useEffect(() => {
        if (childOpen) {
          passiveEffectFlushed = true;
        }
      }, [childOpen]);

      return null;
    }

    function ChildDrawerMethodProbe() {
      const context = useDrawerRootContext();

      if (!patchedDrawerContexts.has(context)) {
        patchedDrawerContexts.add(context);
        const notifyParentFrontmostHeight = context.notifyParentFrontmostHeight;
        const notifyParentHasNestedDrawer = context.notifyParentHasNestedDrawer;

        context.notifyParentFrontmostHeight = (nestedKey, height) => {
          if (height > 0 && heightReportedBeforePassiveEffect === null) {
            heightReportedBeforePassiveEffect = !passiveEffectFlushed;
          }
          notifyParentFrontmostHeight?.(nestedKey, height);
        };
        context.notifyParentHasNestedDrawer = (nestedKey, present) => {
          if (present && presenceReportedBeforePassiveEffect === null) {
            presenceReportedBeforePassiveEffect = !passiveEffectFlushed;
          }
          notifyParentHasNestedDrawer?.(nestedKey, present);
        };
      }

      return null;
    }

    function PopupPhaseBoundary() {
      useDialogRootContext().useState('open');
      useDrawerRootContext();
      passiveEffectFlushed = false;

      useIsoLayoutEffect(() => {
        passiveEffectFlushed = false;
      });

      React.useEffect(() => {
        passiveEffectFlushed = true;
      });

      return null;
    }

    function TestCase({ childOpen }: { childOpen: boolean }) {
      return (
        <React.StrictMode>
          <Drawer.Root defaultOpen modal={false}>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup data-testid="parent-popup">
                  <PassiveEffectBoundary childOpen={childOpen} />
                  <Drawer.Root open={childOpen} modal={false}>
                    <ChildDrawerMethodProbe />
                    <Drawer.Portal keepMounted>
                      <Drawer.Viewport>
                        <Drawer.Popup
                          initialFocus={false}
                          ref={(element) => {
                            if (element) {
                              Object.defineProperty(element, 'offsetHeight', {
                                configurable: true,
                                value: 100,
                              });
                            }
                          }}
                        >
                          <PopupPhaseBoundary />
                          Child drawer
                        </Drawer.Popup>
                      </Drawer.Viewport>
                    </Drawer.Portal>
                  </Drawer.Root>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        </React.StrictMode>
      );
    }

    const { setProps } = await render(<TestCase childOpen={false} />);

    await setProps({ childOpen: true });

    expect(heightReportedBeforePassiveEffect).toBe(true);
    expect(presenceReportedBeforePassiveEffect).toBe(true);
    const parentPopup = screen.getByTestId('parent-popup');
    expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
    expect(parentPopup.style.getPropertyValue('--drawer-frontmost-height')).toBe('100px');
  });

  it.skipIf(isJSDOM)(
    'keeps the nested drawer state and frontmost height when a sibling nested drawer closes',
    async () => {
      function ParentNestedDrawerProbe() {
        const { hasNestedDrawer } = useDrawerRootContext();
        return <output data-testid="has-nested-drawer">{String(hasNestedDrawer)}</output>;
      }

      function App() {
        const [firstOpen, setFirstOpen] = React.useState(true);
        const [secondOpen, setSecondOpen] = React.useState(true);
        return (
          <Drawer.Root open modal={false}>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup data-testid="parent" style={{ height: 300 }}>
                  <ParentNestedDrawerProbe />
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
            <Drawer.Root open={firstOpen} onOpenChange={setFirstOpen} modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup data-testid="first" style={{ height: 100 }} />
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
            <Drawer.Root open={secondOpen} onOpenChange={setSecondOpen} modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup data-testid="second" style={{ height: 150 }}>
                    <Drawer.Close>Close second</Drawer.Close>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </Drawer.Root>
        );
      }

      const { user } = await render(<App />);

      const parent = screen.getByTestId('parent');
      const hasNestedDrawer = screen.getByTestId('has-nested-drawer');
      // The most recently opened nested drawer is frontmost.
      await waitFor(() => {
        expect(parent.style.getPropertyValue('--drawer-frontmost-height')).toBe('150px');
      });
      expect(parent.style.getPropertyValue('--nested-drawers')).toBe('1');
      expect(hasNestedDrawer.textContent).toBe('true');

      await user.click(screen.getByRole('button', { name: 'Close second', hidden: true }));

      await waitFor(() => {
        expect(screen.queryByTestId('second')).toBe(null);
      });
      expect(screen.getByTestId('first')).not.toBe(null);
      expect(parent).toHaveAttribute('data-nested-drawer-open');
      expect(parent.style.getPropertyValue('--nested-drawers')).toBe('1');
      expect(hasNestedDrawer.textContent).toBe('true');
      expect(parent.style.getPropertyValue('--drawer-frontmost-height')).toBe('100px');
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the newest nested drawer frontmost when an older sibling resizes',
    async () => {
      function App({ firstHeight }: { firstHeight: number }) {
        return (
          <Drawer.Root open modal={false}>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup data-testid="parent" style={{ height: 300 }} />
              </Drawer.Viewport>
            </Drawer.Portal>
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup data-testid="first" style={{ height: firstHeight }} />
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup data-testid="second" style={{ height: 150 }} />
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </Drawer.Root>
        );
      }

      const { setProps } = await render(<App firstHeight={100} />);

      const parent = screen.getByTestId('parent');
      await waitFor(() => {
        expect(parent.style.getPropertyValue('--drawer-frontmost-height')).toBe('150px');
      });

      await setProps({ firstHeight: 120 });

      await waitFor(() => {
        expect(
          screen.getByTestId('first').style.getPropertyValue('--drawer-frontmost-height'),
        ).toBe('120px');
      });
      expect(parent.style.getPropertyValue('--drawer-frontmost-height')).toBe('150px');
    },
  );

  it('keeps the parent nested state when a closed handle-backed nested drawer mounts', async () => {
    const handle = Drawer.createHandle();

    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup data-testid="parent-popup">
              <Drawer.Root open modal={false}>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup>Open child</Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
              {/* Must come after the open sibling so its layout effect runs last. */}
              <Drawer.Root handle={handle} modal={false}>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup>Closed child</Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const parentPopup = screen.getByTestId('parent-popup');
    await waitFor(() => {
      expect(parentPopup).toHaveAttribute('data-nested-drawer-open');
    });
    expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
  });

  it('does not treat dialogs inside nested drawers as nested drawers', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup data-testid="parent-popup">
              <Drawer.Root open modal={false}>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup data-testid="child-popup">
                      <Dialog.Root modal={false}>
                        <Dialog.Trigger>Open dialog</Dialog.Trigger>
                        <Dialog.Portal>
                          <Dialog.Popup data-testid="dialog-popup">Dialog</Dialog.Popup>
                        </Dialog.Portal>
                      </Dialog.Root>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const parentPopup = screen.getByTestId('parent-popup');
    const childPopup = screen.getByTestId('child-popup');
    const observedNestedDrawerCounts = [parentPopup.style.getPropertyValue('--nested-drawers')];

    const observer = new MutationObserver(() => {
      observedNestedDrawerCounts.push(parentPopup.style.getPropertyValue('--nested-drawers'));
    });

    observer.observe(parentPopup, {
      attributeFilter: ['style'],
      attributes: true,
    });

    await waitFor(() => {
      expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    });
    expect(childPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(childPopup).not.toHaveAttribute('data-nested-drawer-open');

    await act(async () => {
      screen.getByRole('button', { name: 'Open dialog' }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('dialog-popup')).toBeVisible();
    });
    await waitFor(() => {
      expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    });
    expect(childPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(childPopup).not.toHaveAttribute('data-nested-drawer-open');

    observer.disconnect();

    expect(observedNestedDrawerCounts).not.toContain('2');
  });

  it('does not treat alert dialogs inside nested drawers as nested drawers', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup data-testid="parent-popup">
              <Drawer.Root open modal={false}>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup data-testid="child-popup">
                      <AlertDialog.Root>
                        <AlertDialog.Trigger>Open alert dialog</AlertDialog.Trigger>
                        <AlertDialog.Portal>
                          <AlertDialog.Popup data-testid="alert-dialog-popup">
                            Alert dialog
                            <AlertDialog.Close>Close alert dialog</AlertDialog.Close>
                          </AlertDialog.Popup>
                        </AlertDialog.Portal>
                      </AlertDialog.Root>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const parentPopup = screen.getByTestId('parent-popup');
    const childPopup = screen.getByTestId('child-popup');
    const observedNestedDrawerCounts = [parentPopup.style.getPropertyValue('--nested-drawers')];

    const observer = new MutationObserver(() => {
      observedNestedDrawerCounts.push(parentPopup.style.getPropertyValue('--nested-drawers'));
    });

    observer.observe(parentPopup, {
      attributeFilter: ['style'],
      attributes: true,
    });

    await waitFor(() => {
      expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    });
    expect(childPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(childPopup).not.toHaveAttribute('data-nested-drawer-open');

    await act(async () => {
      screen.getByRole('button', { name: 'Open alert dialog' }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('alert-dialog-popup')).toBeVisible();
    });
    await waitFor(() => {
      expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    });
    expect(childPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(childPopup).not.toHaveAttribute('data-nested-drawer-open');

    observer.disconnect();

    expect(observedNestedDrawerCounts).not.toContain('2');
  });

  it('clears parent nested drawer state as soon as a nested drawer closes', async () => {
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup data-testid="parent-popup">
              <Drawer.Root modal={false}>
                <Drawer.Trigger>Open nested drawer</Drawer.Trigger>
                <Drawer.Portal keepMounted>
                  <Drawer.Viewport>
                    <Drawer.Popup data-testid="child-popup">
                      <Drawer.Close>Close nested drawer</Drawer.Close>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    const parentPopup = screen.getByTestId('parent-popup');
    const childPopup = screen.getByTestId('child-popup');

    expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');

    await act(async () => {
      screen.getByRole('button', { name: 'Open nested drawer' }).click();
    });

    await waitFor(() => {
      expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
    });
    expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');

    await act(async () => {
      screen.getByRole('button', { name: 'Close nested drawer' }).click();
    });

    expect(childPopup).toBeInTheDocument();
    expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
    expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');
  });

  it.skipIf(isJSDOM)(
    'clears parent nested drawer state when a nested drawer starts closing before unmount',
    async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-drawer-exit {
          to {
            opacity: 0;
          }
        }

        .animation-test-child-popup[data-ending-style] {
          animation: test-drawer-exit 100ms;
        }
      `;

      try {
        await render(
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup data-testid="parent-popup">
                    <Drawer.Root defaultOpen modal={false}>
                      <Drawer.Portal>
                        <Drawer.Viewport>
                          <Drawer.Popup
                            className="animation-test-child-popup"
                            data-testid="child-popup"
                          >
                            <Drawer.Close>Close nested drawer</Drawer.Close>
                          </Drawer.Popup>
                        </Drawer.Viewport>
                      </Drawer.Portal>
                    </Drawer.Root>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </div>,
        );

        const parentPopup = screen.getByTestId('parent-popup');

        await waitFor(() => {
          expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('1');
        });
        expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');

        await act(async () => {
          screen.getByRole('button', { name: 'Close nested drawer' }).click();
        });

        await waitFor(() => {
          expect(screen.getByTestId('child-popup')).toHaveAttribute('data-ending-style');
        });
        expect(parentPopup.style.getPropertyValue('--nested-drawers')).toBe('0');
        expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');

        await waitFor(() => {
          expect(screen.queryByTestId('child-popup')).toBeNull();
        });
      } finally {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      }
    },
  );

  it.skipIf(isJSDOM)('keeps a fixed height applied while a nested drawer closes', async () => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

    const style = `
        @keyframes test-drawer-exit {
          to {
            opacity: 0;
          }
        }

        .animation-test-parent-popup {
          height: var(--drawer-height, auto);
          overflow: hidden;
          transition: height 100ms linear;
        }

        .animation-test-parent-popup[data-nested-drawer-open] {
          height: var(--drawer-frontmost-height, var(--drawer-height));
        }

        .animation-test-parent-content {
          display: block;
          height: 160px;
        }

        .animation-test-child-content {
          display: block;
          height: 64px;
        }

        .animation-test-child-popup[data-ending-style] {
          animation: test-drawer-exit 100ms;
        }
      `;

    try {
      await render(
        <div>
          {/* eslint-disable-next-line react/no-danger */}
          <style dangerouslySetInnerHTML={{ __html: style }} />
          <Drawer.Root open modal={false}>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup className="animation-test-parent-popup" data-testid="parent-popup">
                  <div className="animation-test-parent-content" />
                  <Drawer.Root modal={false}>
                    <Drawer.Trigger>Open nested drawer</Drawer.Trigger>
                    <Drawer.Portal>
                      <Drawer.Viewport>
                        <Drawer.Popup
                          className="animation-test-child-popup"
                          data-testid="child-popup"
                        >
                          <div className="animation-test-child-content" />
                          <Drawer.Close>Close nested drawer</Drawer.Close>
                        </Drawer.Popup>
                      </Drawer.Viewport>
                    </Drawer.Portal>
                  </Drawer.Root>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        </div>,
      );

      const parentPopup = screen.getByTestId('parent-popup');
      await act(async () => {
        screen.getByRole('button', { name: 'Open nested drawer' }).click();
      });

      await waitFor(() => {
        expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
      });
      await waitFor(() => {
        expect(parentPopup.style.getPropertyValue('--drawer-height')).not.toBe('');
      });

      const mutations: Array<{ hasNested: boolean; drawerHeight: string }> = [];
      const observer = new MutationObserver(() => {
        mutations.push({
          hasNested: parentPopup.hasAttribute('data-nested-drawer-open'),
          drawerHeight: parentPopup.style.getPropertyValue('--drawer-height'),
        });
      });

      observer.observe(parentPopup, {
        attributeFilter: ['data-nested-drawer-open', 'style'],
        attributes: true,
      });

      await act(async () => {
        screen.getByRole('button', { name: 'Close nested drawer' }).click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('child-popup')).toHaveAttribute('data-ending-style');
      });
      await waitFor(() => {
        expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');
      });
      await waitFor(() => {
        expect(parentPopup.style.getPropertyValue('--drawer-height')).not.toBe('');
      });
      await waitFor(() => {
        expect(
          mutations.some((mutation) => !mutation.hasNested && mutation.drawerHeight !== ''),
        ).toBe(true);
      });

      observer.disconnect();

      await waitFor(() => {
        expect(screen.queryByTestId('child-popup')).toBeNull();
      });
    } finally {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    }
  });

  it.skipIf(isJSDOM)(
    'restores a fixed height before nested state when reopening a nested drawer',
    async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        .animation-test-parent-popup {
          height: var(--drawer-height, auto);
          overflow: hidden;
          transition: height 100ms linear;
        }

        .animation-test-parent-popup[data-nested-drawer-open] {
          height: var(--drawer-frontmost-height, var(--drawer-height));
        }

        .animation-test-parent-content {
          display: block;
          height: 160px;
        }

        .animation-test-child-content {
          display: block;
          height: 64px;
        }
      `;

      try {
        await render(
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup className="animation-test-parent-popup" data-testid="parent-popup">
                    <div className="animation-test-parent-content" />
                    <Drawer.Root modal={false}>
                      <Drawer.Trigger>Open nested drawer</Drawer.Trigger>
                      <Drawer.Portal>
                        <Drawer.Viewport>
                          <Drawer.Popup data-testid="child-popup">
                            <div className="animation-test-child-content" />
                            <Drawer.Close>Close nested drawer</Drawer.Close>
                          </Drawer.Popup>
                        </Drawer.Viewport>
                      </Drawer.Portal>
                    </Drawer.Root>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </div>,
        );

        const parentPopup = screen.getByTestId('parent-popup');
        await act(async () => {
          screen.getByRole('button', { name: 'Open nested drawer' }).click();
        });

        await waitFor(() => {
          expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
        });

        await act(async () => {
          screen.getByRole('button', { name: 'Close nested drawer' }).click();
        });

        await waitFor(() => {
          expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');
        });
        await waitFor(() => {
          expect(screen.queryByTestId('child-popup')).toBeNull();
        });

        const mutations: Array<{ hasNested: boolean; drawerHeight: string }> = [];
        const observer = new MutationObserver(() => {
          mutations.push({
            hasNested: parentPopup.hasAttribute('data-nested-drawer-open'),
            drawerHeight: parentPopup.style.getPropertyValue('--drawer-height'),
          });
        });

        observer.observe(parentPopup, {
          attributeFilter: ['data-nested-drawer-open', 'style'],
          attributes: true,
        });

        await act(async () => {
          screen.getByRole('button', { name: 'Open nested drawer' }).click();
        });

        await waitFor(() => {
          expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
        });
        await waitFor(() => {
          expect(mutations.find((mutation) => mutation.hasNested)?.drawerHeight).not.toBe('');
        });
        observer.disconnect();
      } finally {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      }
    },
  );
});
