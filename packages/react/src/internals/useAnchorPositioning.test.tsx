import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, wait } from '#test-utils';
import { useAnchorPositioning, useFloatingRootStore } from './useAnchorPositioning';
import type {
  FloatingRootStore,
  UseAnchorPositioningParameters,
  UseAnchorPositioningSharedParameters,
} from './useAnchorPositioning';

function TestUseAnchorPositioning(
  props: UseAnchorPositioningSharedParameters &
    Pick<UseAnchorPositioningParameters, 'shift'> & {
      anchorStyle: React.CSSProperties;
    },
) {
  const { anchorStyle, ...params } = props;
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const rootStore = useFloatingRootStore({});
  const positioning = useAnchorPositioning({
    anchor: anchorRef,
    mounted: true,
    positionMethod: 'fixed',
    collisionAvoidance: { fallbackAxisSide: 'none' },
    interactionStore: rootStore,
    ...params,
  });

  return (
    <React.Fragment>
      <div ref={anchorRef} style={{ position: 'fixed', width: 40, height: 20, ...anchorStyle }} />
      <div
        ref={rootStore.useStateSetter('positionerElement')}
        data-testid="floating"
        data-side={positioning.side}
        style={{ ...positioning.positionerStyles, width: 200, height: 50 }}
      />
    </React.Fragment>
  );
}

function TestLazyFlip(props: {
  side?: 'right' | 'bottom';
  align?: 'start' | 'center';
  lazyFlip?: boolean | 'placement';
  mounted?: boolean;
  shrunk?: boolean;
}) {
  const { side = 'right', align = 'start', lazyFlip = true, mounted = true } = props;
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const [shrunk, setShrunk] = React.useState(false);
  const height = shrunk || props.shrunk ? 10 : 100;

  const [positioner, setPositioner] = React.useState<HTMLDivElement | null>(null);
  const rootStore = useFloatingRootStore({
    open: mounted,
    elements: { positionerElement: positioner },
  });
  const positioning = useAnchorPositioning({
    anchor: anchorRef,
    mounted,
    positionMethod: 'fixed',
    side,
    align,
    sideOffset: 0,
    alignOffset: 0,
    collisionBoundary: 'clipping-ancestors',
    collisionPadding: 5,
    sticky: false,
    arrowPadding: 5,
    disableAnchorTracking: false,
    collisionAvoidance: { fallbackAxisSide: 'none' },
    lazyFlip,
    interactionStore: rootStore,
  });

  return (
    <React.Fragment>
      <div
        ref={anchorRef}
        data-testid="anchor"
        style={{ position: 'fixed', right: 200, bottom: 30, width: 20, height: 20 }}
      >
        anchor
      </div>
      <div
        ref={setPositioner}
        data-testid="floating"
        data-side={positioning.side}
        data-align={positioning.align}
        style={{ ...positioning.positionerStyles, width: 100, height }}
      >
        floating
      </div>
      <button type="button" onClick={() => setShrunk(true)}>
        Shrink
      </button>
    </React.Fragment>
  );
}

function TestLateArrow(props: { switchAnchor?: boolean; anchorLeft?: number }) {
  const [offscreenAnchor, setOffscreenAnchor] = React.useState<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = React.useState<HTMLDivElement | null>(null);
  const [arrowMounted, setArrowMounted] = React.useState(false);

  const rootStore = useFloatingRootStore({});
  const positioning = useAnchorPositioning({
    anchor: props.switchAnchor && !arrowMounted ? offscreenAnchor : anchor,
    mounted: true,
    positionMethod: 'fixed',
    side: 'top',
    align: 'center',
    sideOffset: 0,
    alignOffset: 0,
    collisionBoundary: 'clipping-ancestors',
    collisionPadding: 5,
    sticky: false,
    arrowPadding: 5,
    // Nothing else repositions the popup, so only the arrow mounting can center it.
    disableAnchorTracking: true,
    collisionAvoidance: { fallbackAxisSide: 'none' },
    interactionStore: rootStore,
  });

  return (
    <React.Fragment>
      <div
        ref={setOffscreenAnchor}
        style={{ position: 'fixed', left: 100, top: -1000, width: 40, height: 20 }}
      />
      <div
        ref={setAnchor}
        data-testid="anchor"
        style={{
          position: 'fixed',
          left: props.anchorLeft ?? 100,
          top: 100,
          width: 40,
          height: 20,
        }}
      >
        anchor
      </div>
      <div
        ref={rootStore.useStateSetter('positionerElement')}
        data-testid="floating"
        data-positioned={positioning.isPositioned || undefined}
        style={{ ...positioning.positionerStyles, width: 200, height: 50 }}
      >
        {arrowMounted && (
          <div
            ref={positioning.arrowRef}
            data-testid="arrow"
            style={{ ...positioning.arrowStyles, width: 10, height: 5 }}
          />
        )}
      </div>
      <button type="button" onClick={() => setArrowMounted((mounted) => !mounted)}>
        Toggle arrow
      </button>
    </React.Fragment>
  );
}

function TestCappedGrowth() {
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const [grown, setGrown] = React.useState(false);

  const rootStore = useFloatingRootStore({});
  const positioning = useAnchorPositioning({
    anchor: anchorRef,
    mounted: true,
    positionMethod: 'fixed',
    side: 'bottom',
    align: 'center',
    sideOffset: 0,
    alignOffset: 0,
    collisionBoundary: 'clipping-ancestors',
    collisionPadding: 5,
    sticky: false,
    arrowPadding: 5,
    // Update manually: a ResizeObserver-driven flip can log a timing-dependent loop error.
    disableAnchorTracking: true,
    collisionAvoidance: { fallbackAxisSide: 'none' },
    interactionStore: rootStore,
  });

  const { update } = positioning;
  React.useEffect(() => {
    if (grown) {
      update();
    }
  }, [grown, update]);

  return (
    <React.Fragment>
      <div
        ref={anchorRef}
        style={{ position: 'fixed', top: '60vh', left: 100, width: 20, height: 20 }}
      >
        anchor
      </div>
      <div
        ref={rootStore.useStateSetter('positionerElement')}
        data-testid="floating"
        data-side={positioning.side}
        style={{
          ...positioning.positionerStyles,
          width: 100,
          maxHeight: 'var(--available-height)',
          overflowY: 'auto',
        }}
      >
        <div style={{ height: grown ? '200vh' : 20 }} />
      </div>
      <button type="button" onClick={() => setGrown(true)}>
        Grow
      </button>
    </React.Fragment>
  );
}

describe('useAnchorPositioning', () => {
  const { render } = createRenderer();

  it('publishes the trigger, not the anchor override, to interactions', async () => {
    const trigger = document.createElement('button');
    const positioner = document.createElement('div');
    document.body.append(trigger, positioner);
    const anchor = { getBoundingClientRect: () => new DOMRect(1, 2, 3, 4) };
    let store: FloatingRootStore | undefined;

    function Test() {
      store = useFloatingRootStore({
        open: true,
        elements: { anchor: trigger, positionerElement: positioner },
      });
      useAnchorPositioning({
        anchor,
        mounted: true,
        collisionAvoidance: {},
        interactionStore: store,
      });
      return null;
    }

    try {
      await render(<Test />);

      expect(store!.context.positioning).toMatchObject({ open: true, rootStore: store });
      expect(store!.context.positioning!.elements.floating).toBe(positioner);
      expect(store!.context.positioning!.elements.domReference).toBe(trigger);
      expect(store!.state.anchorElement).toBe(trigger);
    } finally {
      trigger.remove();
      positioner.remove();
    }
  });

  describe.skipIf(isJSDOM)('position updates', () => {
    const anchorStyle = { left: 200, bottom: 70 };

    it.each([
      { name: 'numeric', callback: false },
      { name: 'callback', callback: true },
    ])('uses the latest $name offset when an earlier update flips', async ({ callback }) => {
      let setGap!: (gap: number) => void;
      // The first update changes both offsets. Only the side offset changes again.
      function App() {
        const [gap, setValue] = React.useState(20);
        setGap = setValue;
        return (
          <TestUseAnchorPositioning
            anchorStyle={anchorStyle}
            disableAnchorTracking
            sideOffset={callback ? () => gap : gap}
            alignOffset={gap === 20 ? 0 : 10}
          />
        );
      }

      await render(<App />);
      const floating = screen.getByTestId('floating');
      expect(floating).toHaveAttribute('data-side', 'top');

      // Let the first calculation start. It has to flip, so it finishes after the second.
      await act(async () => {
        ReactDOM.flushSync(() => setGap(25));
        await Promise.resolve();
        ReactDOM.flushSync(() => setGap(5));
      });

      expect(floating).toHaveAttribute('data-side', 'bottom');
      expect(floating.getBoundingClientRect().top).toBe(window.innerHeight - 65);
      expect(floating.style.getPropertyValue('--available-height')).toBe('60px');
      expect(floating.style.getPropertyValue('--transform-origin')).toBe('90px -5px');
    });

    it('resets the position and origin when a callback offset becomes zero', async () => {
      const { setProps } = await render(
        <TestUseAnchorPositioning
          anchorStyle={anchorStyle}
          disableAnchorTracking
          sideOffset={() => 10}
        />,
      );
      const floating = screen.getByTestId('floating');
      expect(floating.getBoundingClientRect().top).toBe(window.innerHeight - 60);
      expect(floating.style.getPropertyValue('--transform-origin')).toBe('100px -10px');

      await setProps({ sideOffset: 0 });

      expect(floating.getBoundingClientRect().top).toBe(window.innerHeight - 70);
      expect(floating.style.getPropertyValue('--transform-origin')).toBe('100px 0px');
    });

    it('switches anchors and offsets together with tracking disabled', async () => {
      const anchor = { getBoundingClientRect: () => new DOMRect(200, 100, 80, 20) };
      const { setProps } = await render(
        <TestUseAnchorPositioning
          anchorStyle={anchorStyle}
          disableAnchorTracking
          sideOffset={25}
        />,
      );
      const floating = screen.getByTestId('floating');
      expect(floating).toHaveAttribute('data-side', 'top');
      expect(floating.style.getPropertyValue('--anchor-width')).toBe('40px');

      await setProps({ anchor, sideOffset: 30 });

      expect(floating).toHaveAttribute('data-side', 'bottom');
      expect(floating.getBoundingClientRect().top).toBe(150);
      expect(floating.style.getPropertyValue('--anchor-width')).toBe('80px');
    });
  });

  it.skipIf(isJSDOM)('follows padding whose sides are getters', async () => {
    class Insets {
      #inset: number;

      constructor(inset: number) {
        this.#inset = inset;
      }

      get left() {
        return this.#inset;
      }
    }
    const anchorStyle = { left: 0, top: 100 };
    const { setProps } = await render(
      <TestUseAnchorPositioning anchorStyle={anchorStyle} collisionPadding={new Insets(5)} />,
    );
    const floating = screen.getByTestId('floating');
    expect(floating.getBoundingClientRect().left).toBe(5);
    // Lets the observers report first, which positions it again.
    await act(() => wait(100));

    await setProps({ anchorStyle, collisionPadding: new Insets(36) });

    await waitFor(() => {
      expect(floating.getBoundingClientRect().left).toBe(36);
    });
  });

  // Such as the element of a ref that isn't set yet.
  it('accepts a missing collision boundary', async () => {
    await render(
      <TestUseAnchorPositioning
        anchorStyle={{ left: 0, top: 100 }}
        collisionBoundary={null as unknown as Element}
      />,
    );

    expect(screen.getByTestId('floating')).toBeVisible();
  });

  describe('at the edge of the viewport', () => {
    const getRect = () => screen.getByTestId('floating').getBoundingClientRect();

    it.skipIf(isJSDOM)('applies padding to each side on its own', async () => {
      const { setProps } = await render(
        <TestUseAnchorPositioning
          anchorStyle={{ left: 0, top: 100 }}
          collisionPadding={{ top: 3, left: 12 }}
        />,
      );
      await waitFor(() => {
        expect(getRect().left).toBe(12);
      });

      await setProps({
        anchorStyle: { left: 0, top: 100 },
        collisionPadding: { right: 4, left: NaN },
      });
      await waitFor(() => {
        expect(getRect().left).toBe(0);
      });

      await setProps({ anchorStyle: { right: 0, top: 100 }, collisionPadding: { right: 4 } });
      window.dispatchEvent(new Event('resize'));
      await waitFor(() => {
        expect(getRect().right).toBe(document.documentElement.clientWidth - 4);
      });
    });

    it('accepts padding with properties that cannot be serialized', async () => {
      const collisionPadding: { left: number; self?: unknown; id: bigint } = {
        left: 12,
        id: BigInt(1),
      };
      collisionPadding.self = collisionPadding;

      await render(
        <TestUseAnchorPositioning
          anchorStyle={{ left: 0, top: 100 }}
          collisionPadding={collisionPadding}
        />,
      );

      expect(screen.getByTestId('floating')).toBeVisible();
    });

    it.skipIf(isJSDOM).each([
      { name: 'stays in view without its anchor when sticky', detached: { sticky: true } },
      {
        name: 'detaches from the anchor when shift crosses the side axis',
        detached: { shift: { crossAxis: true } },
      },
    ])('$name', async ({ detached }) => {
      const props = { anchorStyle: { left: 100, top: -100 }, side: 'top' } as const;
      const { setProps } = await render(<TestUseAnchorPositioning {...props} />);
      await waitFor(() => {
        expect(getRect().bottom).toBeLessThan(0);
      });

      await setProps({ ...props, ...detached });
      await waitFor(() => {
        expect(getRect().top).toBe(5);
      });
    });

    describe.skipIf(isJSDOM)('while pinch-zoomed', () => {
      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it.each([
        { name: 'the visual viewport by default', shift: undefined, left: 45 },
        {
          name: 'the layout viewport when configured',
          shift: { rootBoundary: 'layoutViewport' } as const,
          left: 5,
        },
      ])('shifts within $name', async ({ shift, left }) => {
        // Zoomed in and panned 40px to the right.
        const zoomed = Object.assign(new EventTarget(), {
          width: 300,
          height: 300,
          offsetLeft: 40,
          offsetTop: 0,
          scale: 2,
        });
        vi.stubGlobal('visualViewport', zoomed);

        await render(
          <TestUseAnchorPositioning anchorStyle={{ left: 10, top: 100 }} shift={shift} />,
        );

        await waitFor(() => {
          expect(getRect().left).toBe(left);
        });
      });
    });
  });

  it.skipIf(isJSDOM)('locks a flipped alignment after the popup shrinks', async () => {
    // Only `'placement'` locks the align axis. Plain `true` stays side-only so Combobox keeps
    // recomputing its alignment.
    const { user } = await render(<TestLazyFlip lazyFlip="placement" />);
    const floating = screen.getByTestId('floating');

    await waitFor(() => {
      expect(floating).toHaveAttribute('data-align', 'end');
    });

    await user.click(screen.getByRole('button', { name: 'Shrink' }));

    await waitFor(() => {
      const anchorBottom = screen.getByTestId('anchor').getBoundingClientRect().bottom;
      const floatingBottom = floating.getBoundingClientRect().bottom;
      expect(Math.abs(anchorBottom - floatingBottom)).toBeLessThan(1);
    });

    expect(floating).toHaveAttribute('data-align', 'end');
  });

  it.skipIf(isJSDOM)('leaves the alignment free when lazy flipping is side-only', async () => {
    const { user } = await render(<TestLazyFlip lazyFlip />);
    const floating = screen.getByTestId('floating');

    await waitFor(() => {
      expect(floating).toHaveAttribute('data-align', 'end');
    });

    await user.click(screen.getByRole('button', { name: 'Shrink' }));

    await waitFor(() => {
      expect(floating).toHaveAttribute('data-align', 'start');
    });
  });

  it.skipIf(isJSDOM)('locks a flipped side after the popup shrinks', async () => {
    const { user } = await render(<TestLazyFlip side="bottom" align="center" />);
    const floating = screen.getByTestId('floating');

    // The anchor sits at the viewport's bottom edge, so the popup flips above it.
    await waitFor(() => {
      expect(floating).toHaveAttribute('data-side', 'top');
    });

    // Shrinking makes the preferred bottom side fit again, but the flip is locked.
    await user.click(screen.getByRole('button', { name: 'Shrink' }));

    await waitFor(() => {
      const anchorTop = screen.getByTestId('anchor').getBoundingClientRect().top;
      const floatingBottom = floating.getBoundingClientRect().bottom;
      expect(Math.abs(anchorTop - floatingBottom)).toBeLessThan(1);
    });

    expect(floating).toHaveAttribute('data-side', 'top');
  });

  it.skipIf(isJSDOM)('does not lock a side computed for a popup that has closed', async () => {
    let setProps!: (props: { mounted: boolean; shrunk?: boolean }) => void;
    function App() {
      const [state, setState] = React.useState<{ mounted: boolean; shrunk?: boolean }>({
        mounted: false,
      });
      setProps = setState;
      return <TestLazyFlip side="bottom" align="center" {...state} />;
    }
    await render(<App />);
    const floating = screen.getByTestId('floating');

    // Close while the first position, which flips to the top, is still being computed.
    await act(async () => {
      ReactDOM.flushSync(() => setProps({ mounted: true }));
      await Promise.resolve();
      ReactDOM.flushSync(() => setProps({ mounted: false }));
    });
    expect(floating.style.opacity).toBe('0');

    // The smaller popup fits on the preferred side.
    await act(async () => setProps({ mounted: true, shrunk: true }));
    await waitFor(() => {
      expect(floating.style.opacity).toBe('');
    });
    expect(floating).toHaveAttribute('data-side', 'bottom');
  });

  it.skipIf(isJSDOM)('flips back to the preferred side without lazy flipping', async () => {
    const { user } = await render(<TestLazyFlip side="bottom" align="center" lazyFlip={false} />);
    const floating = screen.getByTestId('floating');

    await waitFor(() => {
      expect(floating).toHaveAttribute('data-side', 'top');
    });

    await user.click(screen.getByRole('button', { name: 'Shrink' }));

    await waitFor(() => {
      expect(floating).toHaveAttribute('data-side', 'bottom');
    });
  });

  it.skipIf(isJSDOM)(
    'computes an arrowless origin without measuring a detached element',
    async () => {
      const measured: Element[] = [];
      const getComputedStyle = window.getComputedStyle;
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        measured.push(element);
        return getComputedStyle(element, pseudo);
      });
      await render(<TestLateArrow />);

      const floating = screen.getByTestId('floating');
      await waitFor(() => {
        expect(floating).toHaveAttribute('data-positioned');
      });

      expect(floating.style.getPropertyValue('--transform-origin')).toBe('100px calc(100% + 0px)');
      expect(measured).toContain(floating);
      expect(measured.filter((element) => !element.isConnected)).toHaveLength(0);
    },
  );

  it.skipIf(isJSDOM)('centers an arrow that mounts after the popup is positioned', async () => {
    const { user } = await render(<TestLateArrow />);

    await waitFor(() => {
      expect(screen.getByTestId('floating')).toHaveAttribute('data-positioned');
    });

    await user.click(screen.getByRole('button', { name: 'Toggle arrow' }));

    const anchorRect = screen.getByTestId('anchor').getBoundingClientRect();
    const anchorCenter = anchorRect.left + anchorRect.width / 2;

    await waitFor(() => {
      const arrowRect = screen.getByTestId('arrow').getBoundingClientRect();
      expect(arrowRect.left + arrowRect.width / 2).toBeCloseTo(anchorCenter, 0);
    });
  });

  it.skipIf(isJSDOM)(
    'positions against the new anchor when the arrow mounts as the anchor changes',
    async () => {
      const { user } = await render(<TestLateArrow switchAnchor />);
      const floating = screen.getByTestId('floating');

      await waitFor(() => {
        expect(floating).toHaveAttribute('data-positioned');
      });
      expect(floating.getBoundingClientRect().bottom).toBeLessThan(0);

      await user.click(screen.getByRole('button', { name: 'Toggle arrow' }));

      const anchorTop = screen.getByTestId('anchor').getBoundingClientRect().top;
      await waitFor(() => {
        expect(floating.getBoundingClientRect().bottom).toBeCloseTo(anchorTop, 0);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'repositions when the arrow unmounts after the popup is positioned',
    async () => {
      // The anchor's right edge sits at 5px, so the arrow's shift limit holds the popup at -5px
      // while the arrow is mounted, and collision padding moves it to 5px once it's gone.
      const { user } = await render(<TestLateArrow anchorLeft={-35} />);
      const floating = screen.getByTestId('floating');
      const toggle = screen.getByRole('button', { name: 'Toggle arrow' });

      await waitFor(() => {
        expect(floating).toHaveAttribute('data-positioned');
      });

      await user.click(toggle);
      await waitFor(() => {
        expect(floating.getBoundingClientRect().left).toBeCloseTo(-5, 0);
      });

      await user.click(toggle);
      expect(screen.queryByTestId('arrow')).toBe(null);
      await waitFor(() => {
        expect(floating.getBoundingClientRect().left).toBeCloseTo(5, 0);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'flips a capped popup to the larger side when it grows while open',
    async () => {
      const { user } = await render(<TestCappedGrowth />);
      const floating = screen.getByTestId('floating');

      await waitFor(() => {
        expect(floating).toHaveAttribute('data-side', 'bottom');
      });

      // The content now fits neither side, and there is more space above the anchor.
      await user.click(screen.getByRole('button', { name: 'Grow' }));

      await waitFor(() => {
        expect(floating).toHaveAttribute('data-side', 'top');
      });
    },
  );
});
