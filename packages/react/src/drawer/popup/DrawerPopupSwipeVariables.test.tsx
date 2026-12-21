import { describe, expect, it, onTestFinished, vi } from 'vitest';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';

// Properties register once per module instance, and only jsdom can load a fresh instance:
// `vi.resetModules` doesn't reload modules in browser mode. Registered properties also stay
// registered for the rest of a test file, so every test here stubs `CSS.registerProperty`.
describe.skipIf(!isJSDOM)('<Drawer.Popup /> swipe variable registration', () => {
  const { render } = createRenderer();

  function stubRegisterProperty() {
    const registerProperty = vi.fn();
    vi.stubGlobal('CSS', { registerProperty });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    return registerProperty;
  }

  async function renderWithPendingOpenAnimation() {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

    const registerProperty = stubRegisterProperty();

    vi.resetModules();
    const { Drawer: FreshDrawer } = await import('@base-ui/react/drawer');

    let animations: Animation[] = [];
    function startAnimation() {
      let settle: { finish: () => void; cancel: () => void };
      const finished = new Promise<void>((resolve, reject) => {
        settle = {
          finish() {
            animations = [];
            resolve();
          },
          cancel() {
            animations = [];
            reject(new Error('The animation was canceled.'));
          },
        };
      });
      animations = [{ finished, effect: null } as unknown as Animation];
      return settle!;
    }

    const openAnimation = startAnimation();
    const onOpenChangeComplete = vi.fn();

    const { user } = await render(
      <FreshDrawer.Root onOpenChangeComplete={onOpenChangeComplete}>
        <FreshDrawer.Trigger>Open</FreshDrawer.Trigger>
        <FreshDrawer.Portal>
          <FreshDrawer.Viewport>
            <FreshDrawer.Popup
              ref={(element) => {
                if (element) {
                  element.getAnimations = () => animations;
                }
              }}
            >
              <button type="button">Action</button>
            </FreshDrawer.Popup>
          </FreshDrawer.Viewport>
        </FreshDrawer.Portal>
      </FreshDrawer.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    // Lets the popup leave its starting style and start waiting for the animation.
    await waitSingleFrame();
    await waitSingleFrame();

    return { registerProperty, onOpenChangeComplete, openAnimation, startAnimation };
  }

  it('registers the swipe variables once the opening animation finishes', async () => {
    const { registerProperty, onOpenChangeComplete, openAnimation } =
      await renderWithPendingOpenAnimation();

    expect(registerProperty).toHaveBeenCalledTimes(0);

    openAnimation.finish();

    await waitFor(() => {
      expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
    });
    expect(registerProperty).toHaveBeenCalledTimes(5);
  });

  it('waits for the release animation of a swipe that interrupts the opening animation before registering the swipe variables', async () => {
    const { registerProperty, onOpenChangeComplete, openAnimation, startAnimation } =
      await renderWithPendingOpenAnimation();

    const button = screen.getByRole('button', { name: 'Action' });
    const touch = { identifier: 0, target: button, clientX: 0, clientY: 0 };
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => button;
    onTestFinished(() => {
      document.elementFromPoint = originalElementFromPoint;
    });

    fireEvent.touchStart(button, { touches: [touch] });
    await flushMicrotasks();
    expect(screen.getByRole('dialog')).toHaveAttribute('data-swiping', '');

    // Swiping turns the popup's transitions off, which cancels the opening animation.
    openAnimation.cancel();

    await waitFor(() => {
      expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
    });
    expect(registerProperty).toHaveBeenCalledTimes(0);

    const releaseAnimation = startAnimation();
    fireEvent.touchEnd(button, { changedTouches: [touch] });
    await flushMicrotasks();
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-swiping');

    await waitSingleFrame();
    await waitSingleFrame();
    expect(registerProperty).toHaveBeenCalledTimes(0);

    releaseAnimation.finish();

    await waitFor(() => {
      expect(registerProperty).toHaveBeenCalledTimes(5);
    });
  });

  it('does not register swipe variables that `@property` rules already registered', async () => {
    const registerProperty = stubRegisterProperty();

    const style = document.createElement('style');
    style.textContent =
      '@property --drawer-swipe-movement-x{syntax:"<length>";inherits:false;initial-value:0px}' +
      '@property --drawer-swipe-movement-y{syntax:"<length>";inherits:false;initial-value:0px}' +
      '@property --drawer-snap-point-offset{syntax:"<length>";inherits:false;initial-value:0px}' +
      '@property --drawer-swipe-progress{syntax:"<number>";inherits:false;initial-value:0}';
    document.head.appendChild(style);
    onTestFinished(() => {
      style.remove();
    });

    vi.resetModules();
    const { Drawer: FreshDrawer } = await import('@base-ui/react/drawer');
    const onOpenChangeComplete = vi.fn();

    const { user } = await render(
      <FreshDrawer.Root onOpenChangeComplete={onOpenChangeComplete}>
        <FreshDrawer.Trigger>Open</FreshDrawer.Trigger>
        <FreshDrawer.Portal>
          <FreshDrawer.Viewport>
            <FreshDrawer.Popup>Drawer</FreshDrawer.Popup>
          </FreshDrawer.Viewport>
        </FreshDrawer.Portal>
      </FreshDrawer.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));

    await waitFor(() => {
      expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
    });
    // The stylesheet leaves out `--drawer-swipe-strength`.
    expect(registerProperty.mock.calls).toEqual([
      [
        {
          name: '--drawer-swipe-strength',
          syntax: '<number>',
          inherits: false,
          initialValue: '1',
        },
      ],
    ]);
  });

  it.each([
    { name: 'registers', inProvider: true, expected: 5 },
    { name: 'does not register', inProvider: false, expected: 0 },
  ])(
    '$name the swipe variables as it mounts when inProvider is $inProvider',
    async ({ inProvider, expected }) => {
      const registerProperty = stubRegisterProperty();

      vi.resetModules();
      const { Drawer: FreshDrawer } = await import('@base-ui/react/drawer');
      const Wrapper = inProvider ? FreshDrawer.Provider : React.Fragment;

      let registeredAfterPopupLayoutEffects: number | undefined;
      function LayoutEffectReader() {
        useIsoLayoutEffect(() => {
          // Strict Mode replays layout effects after the whole tree has mounted.
          registeredAfterPopupLayoutEffects ??= registerProperty.mock.calls.length;
        }, []);
        return null;
      }

      const { user } = await render(
        <Wrapper>
          <FreshDrawer.Root>
            <FreshDrawer.Trigger>Open</FreshDrawer.Trigger>
            <FreshDrawer.Portal>
              <FreshDrawer.Viewport>
                <FreshDrawer.Popup>Drawer</FreshDrawer.Popup>
                <LayoutEffectReader />
              </FreshDrawer.Viewport>
            </FreshDrawer.Portal>
          </FreshDrawer.Root>
        </Wrapper>,
      );

      await user.click(screen.getByRole('button', { name: 'Open' }));

      expect(registeredAfterPopupLayoutEffects).toBe(expected);
    },
  );
});
