import { describe, expect, it, onTestFinished, vi } from 'vitest';
import * as React from 'react';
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

  async function startSwipe() {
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

    return { button, touch };
  }

  async function renderWithPendingOpenAnimation({ inProvider = false } = {}) {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

    const registerProperty = stubRegisterProperty();

    vi.resetModules();
    const { Drawer: FreshDrawer } = await import('@base-ui/react/drawer');
    const Wrapper = inProvider ? FreshDrawer.Provider : React.Fragment;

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
      <Wrapper>
        <FreshDrawer.Root onOpenChangeComplete={onOpenChangeComplete}>
          <FreshDrawer.Trigger>Open</FreshDrawer.Trigger>
          <FreshDrawer.SwipeArea data-testid="swipe-area" />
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
        </FreshDrawer.Root>
      </Wrapper>,
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    // Lets the popup leave its starting style and start waiting for the animation.
    await waitSingleFrame();
    await waitSingleFrame();

    return { user, registerProperty, onOpenChangeComplete, openAnimation, startAnimation };
  }

  it.each([
    { name: 'outside a provider', inProvider: false },
    { name: 'inside a provider', inProvider: true },
  ])(
    'registers the swipe variables once the opening animation finishes $name',
    async ({ inProvider }) => {
      const { registerProperty, onOpenChangeComplete, openAnimation } =
        await renderWithPendingOpenAnimation({ inProvider });

      expect(registerProperty).toHaveBeenCalledTimes(0);

      openAnimation.finish();

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
      });
      expect(registerProperty).toHaveBeenCalledTimes(5);
    },
  );

  it('waits for the release animation of a swipe that interrupts the opening animation before registering the swipe variables', async () => {
    const { registerProperty, onOpenChangeComplete, openAnimation, startAnimation } =
      await renderWithPendingOpenAnimation();

    const { button, touch } = await startSwipe();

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

  it('registers the swipe variables as a swipe interrupts the opening animation inside a provider', async () => {
    const { registerProperty } = await renderWithPendingOpenAnimation({ inProvider: true });
    expect(registerProperty).toHaveBeenCalledTimes(0);

    await startSwipe();

    expect(registerProperty).toHaveBeenCalledTimes(5);
  });

  it('does not register the swipe variables when a swipe that interrupts the opening animation dismisses the drawer', async () => {
    const { registerProperty, openAnimation, startAnimation } =
      await renderWithPendingOpenAnimation();

    const { button, touch } = await startSwipe();
    openAnimation.cancel();
    startAnimation();

    fireEvent.touchMove(button, { touches: [{ ...touch, clientY: 100 }] });
    const movedTouch = { ...touch, clientY: 200 };
    fireEvent.touchMove(button, { touches: [movedTouch] });
    fireEvent.touchEnd(button, { changedTouches: [movedTouch] });
    await flushMicrotasks();

    expect(screen.getByRole('dialog')).toHaveAttribute('data-ending-style', '');
    expect(registerProperty).toHaveBeenCalledTimes(0);
  });

  it('registers the swipe variables as a swipe reopens the drawer during its closing animation', async () => {
    const { user, registerProperty } = await renderWithPendingOpenAnimation();

    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toHaveAttribute('data-ending-style', '');
    expect(registerProperty).toHaveBeenCalledTimes(0);

    const swipeArea = screen.getByTestId('swipe-area');
    const touch = { identifier: 0, target: swipeArea, clientX: 0, clientY: 200 };
    fireEvent.touchStart(swipeArea, { touches: [touch] });
    fireEvent.touchMove(swipeArea, { touches: [{ ...touch, clientY: 100 }] });
    await flushMicrotasks();

    expect(screen.getByRole('dialog')).toHaveAttribute('data-open', '');
    expect(registerProperty).toHaveBeenCalledTimes(5);
  });
});
