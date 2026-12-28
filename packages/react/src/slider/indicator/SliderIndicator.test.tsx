import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { Slider } from '@base-ui/react/slider';
import { createRenderer, describeConformance, isJSDOM, mergeRefs } from '#test-utils';

const UnstableRefIndicator = React.forwardRef(function UnstableRefIndicator(
  props: React.ComponentPropsWithoutRef<'div'>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const internalRef = React.useRef<HTMLDivElement>(null);

  // Deliberately recreate the merged host ref on every render.
  return <div {...props} ref={mergeRefs(forwardedRef, internalRef)} />;
});

describe('<Slider.Indicator />', () => {
  const { render } = createRenderer();

  describeConformance(<Slider.Indicator />, () => ({
    render: (node) => {
      return render(<Slider.Root>{node}</Slider.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  describe.skipIf(isJSDOM).each([{ strict: true }, { strict: false }])(
    'edge alignment (strict: $strict)',
    ({ strict }) => {
      interface RangeSliderProps {
        thumbAlignment?: Slider.Root.Props['thumbAlignment'];
        // In DOM order. Each thumb is 10px wide, plus 20px for every index before it.
        thumbIndexes?: number[];
        extraThumbSize?: number;
        indicator?: React.ReactElement;
      }

      function RangeSlider(props: RangeSliderProps) {
        const {
          thumbAlignment = 'edge',
          thumbIndexes = [0, 1],
          extraThumbSize = 0,
          indicator = <div />,
        } = props;
        return (
          <Slider.Root
            defaultValue={[20, 80]}
            thumbAlignment={thumbAlignment}
            style={{ width: 200 }}
          >
            <Slider.Control>
              <Slider.Track style={{ position: 'relative', height: 10 }}>
                <Slider.Indicator data-testid="indicator" render={indicator} />
                {thumbIndexes.map((index) => (
                  <Slider.Thumb
                    key={index}
                    index={index}
                    data-testid={`thumb-${index}`}
                    style={{ width: 10 + index * 20 + extraThumbSize, height: 10 }}
                  />
                ))}
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      // How far each end of the indicator is from the center of the thumb it ends under.
      function getEndGaps() {
        const indicatorRect = screen.getByTestId('indicator').getBoundingClientRect();
        const startRect = screen.getByTestId('thumb-0').getBoundingClientRect();
        const endRect = screen.getByTestId('thumb-1').getBoundingClientRect();
        const startGap = indicatorRect.left - (startRect.left + startRect.width / 2);
        const endGap = indicatorRect.right - (endRect.left + endRect.width / 2);
        return { start: Math.abs(Math.round(startGap)), end: Math.abs(Math.round(endGap)) };
      }

      const ALIGNED = { start: 0, end: 0 };

      async function waitForAlignment() {
        await waitFor(() => {
          expect(getEndGaps()).toEqual(ALIGNED);
        });
      }

      async function waitForFrames() {
        await act(async () => {
          await new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          });
        });
      }

      it('follows thumbs that change size before the next paint', async () => {
        const { setProps } = await render(<RangeSlider />, { strict });
        await waitForAlignment();
        await waitForFrames();

        // Observers are notified in creation order before paint, so this one sees what's painted.
        const endThumb = screen.getByTestId('thumb-1');
        const painted: { width: number; gaps: ReturnType<typeof getEndGaps> }[] = [];
        const observer = new ResizeObserver(() => {
          painted.push({ width: endThumb.offsetWidth, gaps: getEndGaps() });
        });
        observer.observe(endThumb);
        await waitForFrames();

        await setProps({ extraThumbSize: 30 });
        await waitForFrames();
        observer.disconnect();

        expect(painted).toEqual([
          { width: 30, gaps: ALIGNED },
          { width: 60, gaps: ALIGNED },
        ]);
      });

      it('ends under the thumbs named by an explicit index in any DOM order', async () => {
        await render(<RangeSlider thumbIndexes={[1, 0]} />, { strict });

        await waitFor(() => {
          expect(getEndGaps()).toEqual(ALIGNED);
        });
      });

      it('stays aligned when its rendered element is replaced', async () => {
        const { setProps } = await render(<RangeSlider />, { strict });
        await waitForAlignment();
        const previousIndicator = screen.getByTestId('indicator');

        await setProps({ indicator: <section /> });

        expect(screen.getByTestId('indicator')).not.toBe(previousIndicator);
        await waitForAlignment();

        // Sizes that arrive later reach the new element too.
        await setProps({ indicator: <section />, extraThumbSize: 30 });
        // Headless WebKit doesn't report the resize to observers until a frame is requested.
        await waitForFrames();
        await waitForAlignment();
      });

      it('keeps its observer when its rendered element re-attaches its ref on every render', async () => {
        const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
        const { setProps } = await render(<RangeSlider indicator={<UnstableRefIndicator />} />, {
          strict,
        });
        await waitForAlignment();
        expect(observe).toHaveBeenCalled();
        observe.mockClear();

        await setProps({ extraThumbSize: 30 });
        // Headless WebKit doesn't report the resize to observers until a frame is requested.
        await waitForFrames();

        await waitForAlignment();
        expect(observe).not.toHaveBeenCalled();
      });

      it('follows changes of thumbAlignment', async () => {
        const { setProps } = await render(<RangeSlider />, { strict });
        await waitForAlignment();
        const edgeStart = screen.getByTestId('thumb-0').getBoundingClientRect().left;

        await setProps({ thumbAlignment: 'center' });
        expect(screen.getByTestId('thumb-0').getBoundingClientRect().left).not.toBe(edgeStart);
        await waitForAlignment();

        // Sizes that change while centered must reach the indicator once it's edge-aligned again.
        await setProps({ thumbAlignment: 'center', extraThumbSize: 30 });
        await setProps({ thumbAlignment: 'edge', extraThumbSize: 30 });
        // 20% of the remaining width moves the start thumb back 6px as it grows from 10px to 40px.
        expect(screen.getByTestId('thumb-0').getBoundingClientRect().left).toBeCloseTo(
          edgeStart - 6,
        );
        // Headless WebKit doesn't report the resize to observers until a frame is requested.
        await waitForFrames();
        await waitForAlignment();
      });

      it('stops observing when the slider unmounts', async () => {
        const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
        const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');

        const { unmount } = await render(<RangeSlider />, { strict });
        await waitForAlignment();
        const getActiveObservers = () =>
          observe.mock.contexts.filter((observer) => !disconnect.mock.contexts.includes(observer));
        expect(getActiveObservers()).not.toEqual([]);

        unmount();

        expect(getActiveObservers()).toEqual([]);
      });
    },
  );

  const parityCases = ['horizontal-ltr', 'horizontal-rtl', 'vertical-ltr'].flatMap((axis) =>
    ['center', 'edge'].flatMap((alignment) =>
      ['single', 'range'].map((valueShape) => ({ axis, alignment, valueShape })),
    ),
  );

  it.skipIf(isJSDOM).each(parityCases)(
    'preserves keyboard and indicator parity for $axis $alignment $valueShape sliders',
    async ({ axis, alignment, valueShape }) => {
      const vertical = axis === 'vertical-ltr';
      const direction: TextDirection = axis === 'horizontal-rtl' ? 'rtl' : 'ltr';
      const range = valueShape === 'range';
      const edge = alignment === 'edge';
      const { user } = await render(
        <div dir={direction}>
          <DirectionProvider direction={direction}>
            <Slider.Root
              defaultValue={range ? [30, 70] : 30}
              orientation={vertical ? 'vertical' : 'horizontal'}
              thumbAlignment={edge ? 'edge' : 'center'}
              style={vertical ? { height: '100px' } : { width: '100px' }}
            >
              <Slider.Control
                style={vertical ? { height: '100%' } : { width: '100%' }}
                data-testid="control"
              >
                <Slider.Track
                  style={{ position: 'relative', [vertical ? 'height' : 'width']: '100%' }}
                >
                  <Slider.Indicator data-testid="indicator" />
                  <Slider.Thumb style={{ width: '10px', height: '10px' }} />
                  {range && <Slider.Thumb style={{ width: '10px', height: '10px' }} />}
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </DirectionProvider>
        </div>,
      );

      const indicator = screen.getByTestId('indicator');
      const control = screen.getByTestId('control');
      const horizontalEdge = direction === 'rtl' ? 'right' : 'left';
      const edgeSide = vertical ? 'bottom' : horizontalEdge;
      const getIndicatorStart = () =>
        Math.abs(
          indicator.getBoundingClientRect()[edgeSide] - control.getBoundingClientRect()[edgeSide],
        );
      const getIndicatorSize = () =>
        indicator.getBoundingClientRect()[vertical ? 'height' : 'width'];

      // An edge-aligned thumb's center sits 2px after 30%, and 2px before 70%.
      const start = edge ? 32 : 30;
      const end = edge ? 68 : 70;
      await waitFor(() => {
        expect(getIndicatorSize()).toBeCloseTo(range ? end - start : start);
      });
      expect(getIndicatorStart()).toBeCloseTo(range ? start : 0);

      const input = screen.getAllByRole('slider')[0];
      let incrementKey = 'ArrowRight';
      if (vertical) {
        incrementKey = 'ArrowUp';
      } else if (direction === 'rtl') {
        incrementKey = 'ArrowLeft';
      }
      await user.keyboard('[Tab]');
      expect(input).toHaveFocus();
      await user.keyboard(`[${incrementKey}]`);
      expect(input).toHaveAttribute('aria-valuenow', '31');
      await user.keyboard('[PageUp]');
      expect(input).toHaveAttribute('aria-valuenow', '41');
      await user.keyboard('[PageDown]');
      expect(input).toHaveAttribute('aria-valuenow', '31');
      await user.keyboard('[End]');
      expect(input).toHaveAttribute('aria-valuenow', range ? '70' : '100');
      await user.keyboard('[Home]');
      expect(input).toHaveAttribute('aria-valuenow', '0');

      // An edge-aligned thumb's center sits 5px inside the control at 0.
      const homeStart = edge ? 5 : 0;
      expect(getIndicatorStart()).toBeCloseTo(range ? homeStart : 0);
      expect(getIndicatorSize()).toBeCloseTo(range ? end - homeStart : homeStart);
    },
  );
});
