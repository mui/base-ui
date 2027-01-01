import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { screen } from '@mui/internal-test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { Slider } from '@base-ui/react/slider';
import { createRenderer, describeConformance, isJSDOM, waitForResizeObserver } from '#test-utils';

describe('<Slider.Indicator />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<Slider.Indicator />, () => ({
    render: (node) => {
      return render(<Slider.Root>{node}</Slider.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  it.each([
    { name: 'edge', expected: '' },
    { name: 'edge-client-only', expected: null },
    { name: 'center', expected: null },
  ] as const)(
    'preserves the indicator attribute for $name alignment across hydration',
    async ({ name, expected }) => {
      const { hydrate } = await renderToString(
        <Slider.Root thumbAlignment={name}>
          <Slider.Control>
            <Slider.Track>
              <Slider.Indicator data-testid="indicator" />
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const getAttribute = () =>
        screen.getByTestId('indicator').getAttribute('data-base-ui-slider-indicator');
      expect(getAttribute()).toBe(expected);
      await hydrate();
      expect(getAttribute()).toBe(expected);
    },
  );

  it.skipIf(isJSDOM)(
    'resizes without rerendering when the edge thumb stays the same size',
    async () => {
      let renders = 0;
      await render(
        <Slider.Root defaultValue={25} thumbAlignment="edge">
          <Slider.Control data-testid="control" style={{ width: 200 }}>
            <Slider.Track>
              <Slider.Indicator
                data-testid="indicator"
                render={(props) => {
                  renders += 1;
                  return <div {...props} />;
                }}
              />
              <Slider.Thumb style={{ width: 20, height: 10 }} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      await waitForResizeObserver();
      const indicator = screen.getByTestId('indicator');
      expect(indicator.getBoundingClientRect().width).toBeCloseTo(55);
      expect(renders).toBeGreaterThan(0);
      renders = 0;

      screen.getByTestId('control').style.width = '600px';
      await waitForResizeObserver();

      expect(indicator.getBoundingClientRect().width).toBeCloseTo(155);
      expect(renders).toBe(0);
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
      let startSide: 'left' | 'right' | 'bottom' = direction === 'rtl' ? 'right' : 'left';
      if (vertical) {
        startSide = 'bottom';
      }
      // The indicator ends at the thumb centers, which edge alignment insets by
      // `(0.5 - value) * thumbSize`.
      const start = edge ? 32 : 30;
      const size = edge ? 36 : 40;

      const indicatorRect = indicator.getBoundingClientRect();
      expect(
        Math.abs(indicatorRect[startSide] - control.getBoundingClientRect()[startSide]),
      ).toBeCloseTo(range ? start : 0);
      expect(indicatorRect[vertical ? 'height' : 'width']).toBeCloseTo(range ? size : start);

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

      // An edge-aligned thumb's center sits 5px inside the control at 0, and 2px before 70%.
      const homeRect = indicator.getBoundingClientRect();
      const controlRect = screen.getByTestId('control').getBoundingClientRect();
      const horizontalEdge = direction === 'rtl' ? 'right' : 'left';
      const edgeSide = vertical ? 'bottom' : horizontalEdge;
      const homeStart = edge ? 5 : 0;
      const homeEnd = edge ? 68 : 70;
      expect(Math.abs(homeRect[edgeSide] - controlRect[edgeSide])).toBeCloseTo(
        range ? homeStart : 0,
      );
      expect(homeRect[vertical ? 'height' : 'width']).toBeCloseTo(
        range ? homeEnd - homeStart : homeStart,
      );
    },
  );
});
