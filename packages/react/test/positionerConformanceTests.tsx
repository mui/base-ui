import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { createRenderer } from '#test-utils';
import { isJSDOM, waitForPositioned } from '#test-utils';
import type {
  Align,
  CollisionAvoidance,
  OffsetFunction,
  Side,
} from '../src/internals/useAnchorPositioning';

// The anchor sits at the viewport origin and the popup is centered below it, so the positioner
// starts at x = (anchorWidth - popupWidth) / 2 and y = anchorHeight.
const anchorWidth = 72;
const anchorHeight = 36;
const popupWidth = 52;
const popupHeight = 24;
const baselineX = (anchorWidth - popupWidth) / 2;
const baselineY = anchorHeight;

const triggerStyle: React.CSSProperties = {
  width: anchorWidth,
  height: anchorHeight,
  boxSizing: 'border-box',
};
const popupStyle: React.CSSProperties = { width: popupWidth, height: popupHeight };

const offsetCases = [
  {
    prop: 'sideOffset',
    numberPosition: (offset: number) => ({ x: baselineX, y: baselineY + offset }),
    offsetFunction: ((data) => data.positioner.width + data.anchor.width) as OffsetFunction,
    functionPosition: { x: baselineX, y: baselineY + popupWidth + anchorWidth },
  },
  {
    prop: 'alignOffset',
    numberPosition: (offset: number) => ({ x: baselineX + offset, y: baselineY }),
    offsetFunction: ((data) => data.positioner.width) as OffsetFunction,
    functionPosition: { x: baselineX + popupWidth, y: baselineY },
  },
] as const;

const callbackDataCases: Array<{
  description: string;
  positioner: Pick<PositionerTestProps, 'side' | 'align'>;
  key: 'side' | 'align';
  direction: 'ltr' | 'rtl';
  expected: string;
  flipsSide: boolean;
}> = [
  {
    description: 'the latest side after a flip',
    positioner: { side: 'left' },
    key: 'side',
    direction: 'ltr',
    expected: 'right',
    flipsSide: true,
  },
  {
    description: 'the latest align after a flip',
    positioner: { side: 'right', align: 'start' },
    key: 'align',
    direction: 'ltr',
    expected: 'end',
    flipsSide: false,
  },
  {
    description: 'the logical side after a flip',
    positioner: { side: 'inline-start' },
    key: 'side',
    direction: 'ltr',
    expected: 'inline-end',
    flipsSide: true,
  },
  {
    description: 'the logical side in RTL mode',
    positioner: { side: 'inline-start' },
    key: 'side',
    direction: 'rtl',
    expected: 'inline-start',
    flipsSide: false,
  },
];

/**
 * Tests the anchor positioning behavior that every `*.Positioner` part shares through
 * `useAnchorPositioning`. All cases need real layout, so they run in the browser only.
 */
export function positionerConformanceTests(config: PositionerTestConfig) {
  const {
    render,
    createComponent,
    viewport: hasViewport = false,
    defaultSide = 'bottom',
    defaultCollisionAvoidance = 'dropdown',
    stableState = true,
    flipsSide = true,
    topLeftPositioning = false,
  } = config;

  function expectPositionedAt(positioner: HTMLElement, x: number, y: number) {
    if (topLeftPositioning) {
      expect(positioner.style.left).toBe(`${x}px`);
      expect(positioner.style.top).toBe(`${y}px`);
    } else {
      expect(positioner.style.transform).toBe(`translate(${x}px, ${y}px)`);
    }
    expect(positioner.getBoundingClientRect()).toMatchObject({ x, y });
  }

  function prepareComponent(options: {
    positioner?: Partial<PositionerTestProps>;
    popup?: { style?: React.CSSProperties };
    open?: boolean;
    viewport?: boolean;
  }) {
    return createComponent({
      root: { open: options.open ?? true },
      trigger: { style: triggerStyle },
      positioner: { 'data-testid': 'positioner', ...options.positioner },
      popup: { 'data-testid': 'popup', style: options.popup?.style ?? popupStyle },
      viewport: options.viewport ?? false,
    });
  }

  describe.skipIf(isJSDOM)('Positioner conformance', () => {
    describe.each(offsetCases)(
      'prop: $prop',
      ({ prop, numberPosition, offsetFunction, functionPosition }) => {
        it('offsets the positioner when a number is specified', async () => {
          const offset = 7;
          await render(prepareComponent({ positioner: { [prop]: offset } }));

          const positioner = screen.getByTestId('positioner');
          const { x, y } = numberPosition(offset);
          expectPositionedAt(positioner, x, y);
        });

        it('offsets the positioner when a function is specified', async () => {
          await render(prepareComponent({ positioner: { [prop]: offsetFunction } }));

          const positioner = screen.getByTestId('positioner');
          const { x, y } = functionPosition;
          expectPositionedAt(positioner, x, y);
        });

        it.each(callbackDataCases.filter((testCase) => flipsSide || !testCase.flipsSide))(
          'reads $description inside the function',
          async ({ positioner, key, direction, expected }) => {
            let value = 'none';
            const element = prepareComponent({
              positioner: {
                ...positioner,
                [prop]: ((data) => {
                  value = data[key];
                  return 0;
                }) satisfies OffsetFunction,
              },
            });

            await render(<DirectionProvider direction={direction}>{element}</DirectionProvider>);

            expect(value).toBe(expected);
            expect(screen.getByTestId('positioner')).toHaveAttribute(`data-${key}`, expected);
          },
        );
      },
    );

    // https://github.com/mui/base-ui/issues/5131
    it.skipIf(!flipsSide)('rests exactly at collisionPadding from the colliding edge', async () => {
      const collisionPadding = 12;
      let setOpen!: React.Dispatch<React.SetStateAction<boolean>>;

      function App() {
        const [open, setOpenState] = React.useState(false);
        setOpen = setOpenState;

        return (
          // Anchor pinned near the bottom so the bottom-side popup flips to the top and
          // collides with the top viewport edge.
          <div style={{ position: 'fixed', bottom: 8, left: 16 }}>
            {prepareComponent({
              open,
              positioner: {
                side: 'bottom',
                sideOffset: 8,
                collisionPadding,
                collisionAvoidance: { fallbackAxisSide: 'none' },
              },
              popup: {
                style: { width: 200, height: 1000, maxHeight: 'var(--available-height)' },
              },
            })}
          </div>
        );
      }

      await render(<App />);
      await act(async () => setOpen(true));

      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'top');
      });

      // The preferred-side bias used by flip() must not leak into the resting position:
      // the popup should sit exactly `collisionPadding` away from the top edge, not +1px.
      // Measured on the popup, as a positioner whose popup is absolutely positioned has no height.
      const popup = screen.getByTestId('popup');
      await waitFor(() => {
        expect(Math.round(popup.getBoundingClientRect().top)).toBe(collisionPadding);
      });
    });

    it('places the popup on the default side when it fits', async () => {
      await render(
        <div style={{ position: 'fixed', top: 200, left: 200 }}>{prepareComponent({})}</div>,
      );

      expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', defaultSide);
    });

    it('exposes the size of the anchor and the space beside it', async () => {
      const top = 200;
      const collisionPadding = 10;
      await render(
        <div style={{ position: 'fixed', top, left: 200 }}>
          {prepareComponent({ positioner: { side: 'bottom', sideOffset: 8, collisionPadding } })}
        </div>,
      );

      const { style } = screen.getByTestId('positioner');
      const { clientWidth, clientHeight } = document.documentElement;
      expect(style.getPropertyValue('--anchor-width')).toBe(`${anchorWidth}px`);
      expect(style.getPropertyValue('--anchor-height')).toBe(`${anchorHeight}px`);
      expect(style.getPropertyValue('--available-width')).toBe(
        `${clientWidth - collisionPadding * 2}px`,
      );
      expect(style.getPropertyValue('--available-height')).toBe(
        // A popup that shifts over the anchor instead of flipping can use the whole height.
        flipsSide
          ? `${clientHeight - top - anchorHeight - 8 - collisionPadding}px`
          : `${clientHeight - collisionPadding * 2}px`,
      );
    });

    it('does not mark the anchor hidden when only the positioner is zoomed', async () => {
      await render(
        <div style={{ position: 'fixed', bottom: 10, left: 40 }}>
          {prepareComponent({ positioner: { style: { zoom: 1.5 } } })}
        </div>,
      );

      const positioner = screen.getByTestId('positioner');
      await waitForPositioned(positioner);
      expect(positioner).not.toHaveAttribute('data-anchor-hidden');
    });

    it('marks the anchor hidden while a scrolling ancestor clips it', async () => {
      await render(
        <div data-testid="scroller" style={{ height: 60, overflow: 'auto' }}>
          <div style={{ height: 300 }}>{prepareComponent({})}</div>
        </div>,
      );
      const positioner = screen.getByTestId('positioner');
      const scroller = screen.getByTestId('scroller');
      expect(positioner).not.toHaveAttribute('data-anchor-hidden');

      await act(async () => {
        scroller.scrollTop = 200;
      });
      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-anchor-hidden');
      });

      await act(async () => {
        scroller.scrollTop = 0;
      });
      await waitFor(() => {
        expect(positioner).not.toHaveAttribute('data-anchor-hidden');
      });
    });

    describe('prop: collisionAvoidance', () => {
      // The popup fits neither above nor below the anchor, but fits beside it, so only a fallback to
      // the perpendicular axis moves it to the side.
      function prepareTallPopup(collisionAvoidance?: CollisionAvoidance) {
        return (
          <div style={{ position: 'fixed', top: '50%', left: 16 }}>
            {prepareComponent({
              positioner: { side: 'bottom', collisionAvoidance },
              popup: { style: { width: popupWidth, height: '75vh' } },
            })}
          </div>
        );
      }

      const collisionDefaults = {
        popup: { collisionAvoidance: { fallbackAxisSide: 'end' }, side: /^right$/ },
        dropdown: { collisionAvoidance: { fallbackAxisSide: 'none' }, side: /^(top|bottom)$/ },
      } as const;

      it(`uses the ${defaultCollisionAvoidance} default when the prop is not set`, async () => {
        await render(prepareTallPopup());

        const positioner = screen.getByTestId('positioner');
        await waitForPositioned(positioner);
        expect(positioner.getAttribute('data-side')).toMatch(
          collisionDefaults[defaultCollisionAvoidance].side,
        );
      });

      it.skipIf(!flipsSide)('uses the prop over the default', async () => {
        const other =
          collisionDefaults[defaultCollisionAvoidance === 'popup' ? 'dropdown' : 'popup'];
        await render(prepareTallPopup(other.collisionAvoidance));

        const positioner = screen.getByTestId('positioner');
        await waitForPositioned(positioner);
        expect(positioner.getAttribute('data-side')).toMatch(other.side);
      });
    });

    it.skipIf(!stableState)(
      'passes the same state object while nothing it holds changes',
      async () => {
        const states: unknown[] = [];

        function App({ color }: { color: string }) {
          return prepareComponent({
            positioner: {
              render: (props, state) => {
                states.push(state);
                return <div {...props} />;
              },
            },
            popup: { style: { ...popupStyle, color } },
          });
        }

        const { setProps } = await render(<App color="red" />);
        const stateBefore = states.at(-1);
        const renderCountBefore = states.length;

        await setProps({ color: 'blue' });

        expect(states.length).toBeGreaterThan(renderCountBefore);
        expect(states.at(-1)).toBe(stateBefore);
      },
    );

    it.skipIf(topLeftPositioning)('uses transform positioning without Viewport', async () => {
      await render(prepareComponent({}));

      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(positioner.style.transform).toBe(`translate(${baselineX}px, ${baselineY}px)`);
      });
    });

    if (hasViewport) {
      it('uses top/left positioning with Viewport', async () => {
        await render(prepareComponent({ viewport: true }));

        const positioner = screen.getByTestId('positioner');
        await waitForPositioned(positioner);
        expect(positioner.style.transform).toBe('');
        // A pass can measure the popup before it has a size, so wait for the final coordinates.
        await waitFor(() => {
          expect(positioner.style.left).toBe(`${baselineX}px`);
        });
        await waitFor(() => {
          expect(positioner.style.top).toBe(`${baselineY}px`);
        });
      });

      it('updates positioning when Viewport mounts and unmounts', async () => {
        function App() {
          const [showViewport, setShowViewport] = React.useState(false);

          return (
            <React.Fragment>
              {prepareComponent({ viewport: showViewport })}
              {/* Rendered after the anchor to keep the anchor at the viewport origin. */}
              <button type="button" onClick={() => setShowViewport((value) => !value)}>
                Toggle Viewport
              </button>
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);
        const positioner = screen.getByTestId('positioner');
        const toggle = screen.getByRole('button', { name: 'Toggle Viewport' });

        expect(positioner.style.transform).toBe(`translate(${baselineX}px, ${baselineY}px)`);

        await user.click(toggle);
        await waitFor(() => {
          expect(positioner.style.transform).toBe('');
        });
        await waitFor(() => {
          expect(positioner.style.top).toBe(`${baselineY}px`);
        });

        await user.click(toggle);
        await waitFor(() => {
          expect(positioner.style.transform).toBe(`translate(${baselineX}px, ${baselineY}px)`);
        });
      });
    }
  });
}

export interface PositionerTestProps {
  'data-testid': string;
  style?: React.CSSProperties;
  side?: Side;
  align?: Align;
  sideOffset?: number | OffsetFunction;
  alignOffset?: number | OffsetFunction;
  collisionPadding?: number;
  collisionAvoidance?: CollisionAvoidance | undefined;
  render?: (props: React.HTMLAttributes<HTMLDivElement>, state: unknown) => React.ReactElement;
}

export interface PositionerTestComponentProps {
  /**
   * Props to spread on the Root part.
   */
  root: { open: boolean };
  /**
   * Props to spread on the element the positioner is anchored to.
   */
  trigger: { style: React.CSSProperties };
  /**
   * Props to spread on the Positioner part.
   */
  positioner: PositionerTestProps;
  /**
   * Props to spread on the Popup part.
   */
  popup: { 'data-testid': string; style: React.CSSProperties };
  /**
   * Whether to wrap the popup content in the component's Viewport part.
   */
  viewport: boolean;
}

export interface PositionerTestConfig {
  /**
   * Render function returned from `createRenderer`.
   */
  render: ReturnType<typeof createRenderer>['render'];
  /**
   * Returns an open popup whose Positioner is anchored to an element at the viewport origin.
   * Its parameters contain props to be spread on the component's parts.
   */
  createComponent: (props: PositionerTestComponentProps) => React.JSX.Element;
  /**
   * Whether the component has a Viewport part, which switches the positioner to top/left
   * positioning.
   * @default false
   */
  viewport?: boolean;
  /**
   * The side the Positioner places the popup on when `side` isn't set.
   * @default 'bottom'
   */
  defaultSide?: Side;
  /**
   * The `collisionAvoidance` default the Positioner uses: `'popup'` falls back to the
   * perpendicular axis when neither side fits, `'dropdown'` doesn't.
   * @default 'dropdown'
   */
  defaultCollisionAvoidance?: 'popup' | 'dropdown';
  /**
   * Whether the Positioner passes the same state object to `render` while nothing in it changes.
   * @default true
   */
  stableState?: boolean;
  /**
   * Whether the Positioner flips the popup to the opposite side when it collides. When `false`, it
   * shifts the popup across the anchor instead.
   * @default true
   */
  flipsSide?: boolean;
  /**
   * Whether the Positioner places the popup with top/left even without a Viewport.
   * @default false
   */
  topLeftPositioning?: boolean;
}
