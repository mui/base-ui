import { expect, vi, describe, beforeAll, afterAll, it } from 'vitest';
import * as React from 'react';
import { act, flushMicrotasks, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { Field } from '@base-ui/react/field';
import { Slider } from '@base-ui/react/slider';
import { Form } from '@base-ui/react/form';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { platform } from '@base-ui/utils/platform';
import { REASONS } from '../../internals/reasons';
import {
  ARROW_RIGHT,
  ARROW_LEFT,
  ARROW_UP,
  ARROW_DOWN,
  HOME,
  END,
} from '../../internals/composite/composite';
import type { Orientation } from '../../internals/types';
import type { SliderRoot } from './SliderRoot';
import { createTouches, getHorizontalSliderRect } from '../utils/test-utils';

const isWebKit = platform.engine.webkit;
const isBlink = platform.engine.blink;

const USD_NUMBER_FORMAT: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'USD',
};

function TestSlider(props: SliderRoot.Props) {
  return (
    <Slider.Root data-testid="root" {...props}>
      <Slider.Value data-testid="value" />
      <Slider.Control data-testid="control">
        <Slider.Track>
          <Slider.Indicator />
          <Slider.Thumb data-testid="thumb" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function TestRangeSlider(props: SliderRoot.Props) {
  return (
    <Slider.Root data-testid="root" {...props}>
      <Slider.Value data-testid="value" />
      <Slider.Control data-testid="control">
        <Slider.Track>
          <Slider.Indicator />
          <Slider.Thumb index={0} data-testid="thumb" />
          <Slider.Thumb index={1} data-testid="thumb" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

function TestMultiThumbSlider(props: SliderRoot.Props) {
  return (
    <Slider.Root data-testid="root" {...props}>
      <Slider.Value data-testid="value" />
      <Slider.Control data-testid="control">
        <Slider.Track>
          <Slider.Indicator />
          <Slider.Thumb index={0} data-testid="thumb" />
          <Slider.Thumb index={1} data-testid="thumb" />
          <Slider.Thumb index={2} data-testid="thumb" />
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
}

describe('<Slider.Root />', () => {
  const pointerCaptureMethods = [
    'setPointerCapture',
    'hasPointerCapture',
    'releasePointerCapture',
  ] as const;
  const pointerCaptureDescriptors = pointerCaptureMethods.map((method) =>
    Object.getOwnPropertyDescriptor(Element.prototype, method),
  );

  beforeAll(() => {
    // Synthetic pointer events have no active pointer to capture. Preserve PointerEvent so
    // gesture tests still exercise their pointerType and pointerId.
    pointerCaptureMethods.forEach((method) => {
      Object.defineProperty(Element.prototype, method, {
        configurable: true,
        value: vi.fn(() => false),
      });
    });
  });

  afterAll(() => {
    pointerCaptureMethods.forEach((method, index) => {
      const descriptor = pointerCaptureDescriptors[index];
      if (descriptor) {
        Object.defineProperty(Element.prototype, method, descriptor);
      } else {
        Reflect.deleteProperty(Element.prototype, method);
      }
    });
  });

  const { render, renderToString } = createRenderer();

  describeConformance(<Slider.Root defaultValue={50} />, () => ({
    render,
    refInstanceof: window.HTMLDivElement,
  }));

  it('warns when max is not greater than min', async () => {
    await expect(() => render(<TestSlider defaultValue={10} min={10} max={10} />)).toWarnDev(
      'Base UI: Slider `max` must be greater than `min`.',
    );
  });

  describe('server-side rendering', () => {
    it('does not link Slider.Label before hydration', () => {
      renderToString(
        <Slider.Root defaultValue={30} data-testid="root">
          <Slider.Label data-testid="label">Volume</Slider.Label>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const root = screen.getByTestId('root');
      const label = screen.getByTestId('label');
      const slider = screen.getByRole('slider');

      expect(label.id).not.toBe('');
      expect(root.id).not.toBe('');
      expect(root).not.toHaveAttribute('aria-labelledby');
      expect(slider).not.toHaveAttribute('aria-labelledby');
    });
  });

  it.skipIf(isJSDOM || isWebKit)(
    'should not break when initial value is out of range',
    async () => {
      const onValueChange = vi.fn();
      await render(
        <TestRangeSlider value={[19, 41]} min={20} max={40} onValueChange={onValueChange} />,
      );

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 100, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );

      expect(screen.getAllByRole('slider')).toHaveLength(2);

      // Dragging still produces in-range values from the out-of-range starting point.
      expect(onValueChange).toHaveBeenLastCalledWith([24, 40], expect.anything());
    },
  );

  describe('ARIA attributes', () => {
    it('has the correct aria attributes', async () => {
      await render(
        <Slider.Root defaultValue={30} aria-labelledby="labelId" data-testid="root">
          <Slider.Value />
          <Slider.Control>
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const root = screen.getByTestId('root');
      const slider = screen.getByRole('slider');

      expect(slider.tagName).toBe('INPUT');

      expect(root).toHaveAttribute('aria-labelledby', 'labelId');

      expect(slider).toHaveAttribute('aria-valuenow', '30');
      expect(slider).toHaveAttribute('aria-orientation', 'horizontal');
      expect(slider).toHaveAttribute('aria-labelledby', 'labelId');
      expect(slider).toHaveAttribute('step', '1');
    });

    it('should update aria-valuenow', async () => {
      await render(<TestSlider defaultValue={50} />);
      const slider = screen.getByRole('slider');

      await act(async () => {
        slider.focus();
      });

      fireEvent.change(slider, { target: { value: '51' } });
      expect(slider).toHaveAttribute('aria-valuenow', '51');

      fireEvent.keyDown(slider, { key: ARROW_RIGHT });
      expect(slider).toHaveAttribute('aria-valuenow', '52');
    });

    it('should set default aria-valuetext on range slider thumbs', async () => {
      await render(<TestRangeSlider defaultValue={[44, 50]} />);

      const [thumb1, thumb2] = screen.getAllByTestId('thumb');

      expect(thumb1.querySelector('input')).toHaveAttribute('aria-valuetext', '44 start range');
      expect(thumb2.querySelector('input')).toHaveAttribute('aria-valuetext', '50 end range');
    });
  });

  describe.skipIf(isJSDOM || isWebKit)('rtl', () => {
    it('should handle RTL', async () => {
      const handleValueChange = vi.fn((newValue) => newValue);

      await render(
        <div dir="rtl">
          <DirectionProvider direction="rtl">
            <TestSlider value={30} onValueChange={handleValueChange} />
          </DirectionProvider>
        </div>,
      );

      const sliderControl = screen.getByTestId('control');
      const sliderThumb = screen.getByTestId('thumb');
      expect(sliderThumb.style.insetInlineStart).toBe('30%');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 22, clientY: 0 }]),
      );

      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.results[0]?.value).toBe(80);
      expect(handleValueChange.mock.results.at(-1)?.value).toBe(78);
    });
  });

  describe('prop: disabled', () => {
    it('should render data-disabled on all subcomponents', async () => {
      await render(
        <Slider.Root defaultValue={30} disabled data-testid="root">
          <Slider.Value data-testid="value" />
          <Slider.Control data-testid="control">
            <Slider.Track data-testid="track">
              <Slider.Indicator data-testid="indicator" />
              <Slider.Thumb data-testid="thumb" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const root = screen.getByTestId('root');
      const value = screen.getByTestId('value');
      const control = screen.getByTestId('control');
      const track = screen.getByTestId('track');
      const indicator = screen.getByTestId('indicator');
      const thumb = screen.getByTestId('thumb');

      [root, value, control, track, indicator, thumb].forEach((subcomponent) => {
        expect(subcomponent).toHaveAttribute('data-disabled', '');
      });
    });

    it.skipIf(!isJSDOM)('explicitly blurs the focused thumb when disabled', async () => {
      const { setProps } = await render(<TestSlider defaultValue={30} />);
      const input = screen.getByRole('slider');

      await act(async () => {
        input.focus();
      });
      expect(input).toHaveFocus();
      const blurSpy = vi.spyOn(input, 'blur');

      await setProps({ disabled: true });

      expect(blurSpy).toHaveBeenCalled();
    });

    // TODO: Don't skip once a fix for https://github.com/jsdom/jsdom/issues/3029 is released.
    it.skipIf(isJSDOM || isWebKit)(
      'should not respond to drag events after becoming disabled',
      async () => {
        const { setProps } = await render(
          <TestSlider defaultValue={0} data-testid="slider-root" />,
        );

        const sliderControl = screen.getByTestId('control');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );
        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
        );

        const thumb = screen.getByRole('slider');

        expect(thumb).toHaveAttribute('aria-valuenow', '21');
        expect(thumb).toHaveFocus();

        await setProps({ disabled: true });
        expect(thumb).not.toHaveFocus();
        // expect(thumb).not.toHaveClass(classes.active);

        fireEvent.touchMove(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 30, clientY: 0 }]),
        );

        expect(thumb).toHaveAttribute('aria-valuenow', '21');
      },
    );

    // TODO: Don't skip once a fix for https://github.com/jsdom/jsdom/issues/3029 is released.
    it.skipIf(isJSDOM || isWebKit)('should not respond to drag events if disabled', async () => {
      await render(<TestSlider defaultValue={21} data-testid="slider-root" disabled />);

      const thumb = screen.getByRole('slider');
      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 30, clientY: 0 }]),
      );

      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 30, clientY: 0 }]),
      );

      expect(thumb).toHaveAttribute('aria-valuenow', '21');
    });

    it('does not drag a thumb disabled via the `disabled` prop', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Slider.Root defaultValue={[20, 80]} onValueChange={handleValueChange}>
          <Slider.Control data-testid="control">
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} disabled data-testid="thumb-1" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const disabledInput = screen.getByTestId('thumb-1').querySelector('input')!;
      expect(disabledInput).toBeDisabled();

      fireEvent.pointerDown(screen.getByTestId('thumb-1'), { buttons: 1, clientX: 80 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });
      fireEvent.pointerUp(document.body, { buttons: 1, clientX: 40 });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(disabledInput).toHaveAttribute('aria-valuenow', '80');
    });

    it.skipIf(isJSDOM || isWebKit)('does not drag a disabled thumb with touch events', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Slider.Root defaultValue={[20, 80]} onValueChange={handleValueChange}>
          <Slider.Control data-testid="control">
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} disabled data-testid="thumb-1" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const [enabledInput, disabledInput] = screen.getAllByRole('slider');
      expect(disabledInput).toBeDisabled();

      fireEvent.touchStart(
        screen.getByTestId('thumb-1'),
        createTouches([{ identifier: 1, clientX: 80, clientY: 0 }]),
      );
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 40, clientY: 0 }]),
      );
      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 40, clientY: 0 }]),
      );

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(enabledInput).toHaveAttribute('aria-valuenow', '20');
      expect(disabledInput).toHaveAttribute('aria-valuenow', '80');
    });

    it('does not change a single disabled thumb when pressing the track', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Slider.Root defaultValue={20} onValueChange={handleValueChange}>
          <Slider.Control data-testid="control">
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb disabled />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const input = screen.getByRole('slider');
      expect(input).toBeDisabled();

      fireEvent.pointerDown(control, { buttons: 1, clientX: 80 });
      fireEvent.pointerUp(control, { buttons: 1, clientX: 80 });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(input).toHaveAttribute('aria-valuenow', '20');
    });

    // Requires layout: track-press picks the closest thumb from measurements.
    it.skipIf(isJSDOM)('does not select a disabled thumb when pressing the track', async () => {
      await render(
        <Slider.Root
          defaultValue={[20, 80]}
          thumbCollisionBehavior="none"
          style={{ width: '1000px' }}
        >
          <Slider.Control data-testid="control">
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} disabled data-testid="thumb-1" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(() =>
        getHorizontalSliderRect(1000),
      );

      const [, disabledInput] = screen.getAllByRole('slider');
      expect(disabledInput).toBeDisabled();

      // Press the track closest to the disabled thumb (rendered around 800px).
      fireEvent.pointerDown(control, { buttons: 1, clientX: 950 });
      fireEvent.pointerUp(control, { buttons: 1, clientX: 950 });

      // The enabled thumb is selected instead, so the disabled thumb stays put.
      expect(disabledInput).toHaveAttribute('aria-valuenow', '80');
    });
  });

  describe('prop: draggableRange', () => {
    // A 100px control that maps 1px to 1 unit, with 20px square thumbs centered on their values.
    function mockRangeSliderLayout(orientation: Orientation = 'horizontal') {
      const thumbSize = 20;
      const vertical = orientation === 'vertical';
      vi.spyOn(screen.getByTestId('control'), 'getBoundingClientRect').mockImplementation(() =>
        vertical ? new DOMRect(0, 0, 10, 100) : getHorizontalSliderRect(),
      );
      screen.getAllByTestId('thumb').forEach((thumb) => {
        const input = thumb.querySelector('input')!;
        vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => {
          const value = Number(input.getAttribute('aria-valuenow'));
          const center = vertical ? { x: 5, y: 100 - value } : { x: value, y: 5 };
          return new DOMRect(
            center.x - thumbSize / 2,
            center.y - thumbSize / 2,
            thumbSize,
            thumbSize,
          );
        });
      });
    }

    it('moves and focuses the closest thumb on release, not on press, when tapping between the thumbs', async () => {
      const handleValueChange = vi.fn();
      const handleValueCommitted = vi.fn();
      await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[20, 60]}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        />,
      );
      mockRangeSliderLayout();

      const [slider1, slider2] = screen.getAllByRole('slider');
      await act(async () => {
        slider1.focus();
      });

      // `false` means the press was prevented, which keeps focus where it is.
      const notPrevented = fireEvent.pointerDown(screen.getByTestId('control'), {
        buttons: 1,
        clientX: 45,
        clientY: 5,
      });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 49, clientY: 5 });

      expect(notPrevented).toBe(false);
      expect(handleValueChange).not.toHaveBeenCalled();
      expect(slider1).toHaveFocus();

      fireEvent.pointerUp(document.body, { clientX: 49, clientY: 5 });

      // The tap moves the second thumb to the press position, not the release position.
      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual([20, 45]);
      expect(handleValueChange.mock.calls[0][1].reason).toBe(REASONS.trackPress);
      expect(handleValueCommitted).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted.mock.calls[0][0]).toEqual([20, 45]);
      expect(slider2).toHaveFocus();
    });

    it('picks the thumb for a tap using the values at release', async () => {
      const handleValueChange = vi.fn();
      const { setProps } = await render(
        <TestRangeSlider draggableRange value={[20, 60]} onValueChange={handleValueChange} />,
      );
      mockRangeSliderLayout();

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      // The first thumb is now the closest to 45.
      await setProps({ value: [40, 90] });
      fireEvent.pointerUp(document.body, { clientX: 45, clientY: 5 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual([45, 90]);
    });

    it.skipIf(isJSDOM || isWebKit)(
      'moves the closest thumb on release when tapping between the thumbs with touch',
      async () => {
        const handleValueChange = vi.fn();
        await render(
          <TestRangeSlider
            draggableRange
            defaultValue={[20, 60]}
            onValueChange={handleValueChange}
          />,
        );
        mockRangeSliderLayout();

        const touches = createTouches([{ identifier: 1, clientX: 45, clientY: 5 }]);
        fireEvent.touchStart(screen.getByTestId('control'), touches);
        expect(handleValueChange).not.toHaveBeenCalled();

        fireEvent.touchEnd(document.body, touches);

        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toEqual([20, 45]);
      },
    );

    it.each([{ orientation: 'horizontal' as const }, { orientation: 'vertical' as const }])(
      'moves both thumbs by the distance dragged in a $orientation slider',
      async ({ orientation }) => {
        const handleValueChange = vi.fn();
        const handleValueCommitted = vi.fn();
        await render(
          <TestRangeSlider
            draggableRange
            orientation={orientation}
            defaultValue={[20, 60]}
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
          />,
        );
        mockRangeSliderLayout(orientation);

        // The pointer coordinates of a value. Vertical sliders have `min` at the bottom.
        const at = (value: number) =>
          orientation === 'vertical'
            ? { clientX: 5, clientY: 100 - value }
            : { clientX: value, clientY: 5 };

        fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, ...at(45) });
        // 5px is just past the tap threshold, so the range moves by 5.
        fireEvent.pointerMove(document.body, { buttons: 1, ...at(50) });

        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toEqual([25, 65]);
        expect(handleValueChange.mock.calls[0][1].reason).toBe(REASONS.drag);
        // -1 means both thumbs moved.
        expect(handleValueChange.mock.calls[0][1].activeThumbIndex).toBe(-1);

        fireEvent.pointerMove(document.body, { buttons: 1, ...at(65) });
        // Back within 4px of the press: still a drag, not a tap. The range ends 2 above its start.
        fireEvent.pointerMove(document.body, { buttons: 1, ...at(47) });
        fireEvent.pointerUp(document.body, at(47));

        const [slider1, slider2] = screen.getAllByRole('slider');
        expect(slider1).toHaveAttribute('aria-valuenow', '22');
        expect(slider2).toHaveAttribute('aria-valuenow', '62');
        expect(handleValueCommitted).toHaveBeenCalledTimes(1);
        expect(handleValueCommitted.mock.calls[0][0]).toEqual([22, 62]);
        expect(handleValueCommitted.mock.calls[0][1].reason).toBe(REASONS.drag);
      },
    );

    it.each([
      // Dragging 7 rounds to one step of 10.
      { name: 'in whole steps', step: 10, moveTo: 52, expected: [30, 70] },
      // Dragging 50 would pass max, so the range stops at it with the same width.
      { name: 'up to max without shrinking', step: 1, moveTo: 95, expected: [60, 100] },
    ])('moves the range $name', async ({ step, moveTo, expected }) => {
      await render(<TestRangeSlider draggableRange step={step} defaultValue={[20, 60]} />);
      mockRangeSliderLayout();

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: moveTo, clientY: 5 });

      const [slider1, slider2] = screen.getAllByRole('slider');
      expect(slider1).toHaveAttribute('aria-valuenow', String(expected[0]));
      expect(slider2).toHaveAttribute('aria-valuenow', String(expected[1]));
    });

    it('moves the range when released past the tap threshold without moving first', async () => {
      const handleValueCommitted = vi.fn();
      await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[20, 60]}
          onValueCommitted={handleValueCommitted}
        />,
      );
      mockRangeSliderLayout();

      // A quick flick: the release is the first event the slider sees past the press.
      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      fireEvent.pointerUp(document.body, { clientX: 55, clientY: 5 });

      expect(handleValueCommitted).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted.mock.calls[0][0]).toEqual([30, 70]);
    });

    it('does not commit a canceled range drag', async () => {
      const handleValueCommitted = vi.fn();
      await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[20, 60]}
          onValueChange={(_, details) => details.cancel()}
          onValueCommitted={handleValueCommitted}
        />,
      );
      mockRangeSliderLayout();

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 55, clientY: 5 });
      fireEvent.pointerUp(document.body, { clientX: 55, clientY: 5 });

      const [slider1, slider2] = screen.getAllByRole('slider');
      expect(slider1).toHaveAttribute('aria-valuenow', '20');
      expect(slider2).toHaveAttribute('aria-valuenow', '60');
      expect(handleValueCommitted).not.toHaveBeenCalled();
    });

    it('reports each range once when a controlled parent has not applied it yet', async () => {
      const handleValueChange = vi.fn();
      // The parent never applies the change, so the value stays [20, 60].
      await render(
        <TestRangeSlider draggableRange value={[20, 60]} onValueChange={handleValueChange} />,
      );
      mockRangeSliderLayout();

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 55, clientY: 5 });
      fireEvent.pointerUp(document.body, { clientX: 55, clientY: 5 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual([30, 70]);
    });

    it('sets data-dragging and data-range-dragging from the tap threshold until release', async () => {
      const handleValueChange = vi.fn();
      // The range touches max, so dragging toward it can't move it. The attributes still show.
      await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[60, 100]}
          onValueChange={handleValueChange}
        />,
      );
      mockRangeSliderLayout();

      const root = screen.getByTestId('root');
      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 75, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 79, clientY: 5 });

      expect(root).not.toHaveAttribute('data-dragging');
      expect(root).not.toHaveAttribute('data-range-dragging');

      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 85, clientY: 5 });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(root).toHaveAttribute('data-dragging');
      expect(root).toHaveAttribute('data-range-dragging');

      fireEvent.pointerUp(document.body, { clientX: 85, clientY: 5 });

      expect(root).not.toHaveAttribute('data-dragging');
      expect(root).not.toHaveAttribute('data-range-dragging');
    });

    it.each([
      { name: 'the slider is disabled', props: { disabled: true } },
      { name: 'draggableRange turns off', props: { draggableRange: false } },
    ])('ends a range drag when $name during it', async ({ props }) => {
      const handleValueChange = vi.fn();
      const { setProps } = await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[20, 60]}
          onValueChange={handleValueChange}
        />,
      );
      mockRangeSliderLayout();

      const root = screen.getByTestId('root');
      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 45, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 55, clientY: 5 });
      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(root).toHaveAttribute('data-range-dragging');

      await setProps(props);
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 75, clientY: 5 });

      expect(root).not.toHaveAttribute('data-range-dragging');
      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });

    // Endings that aren't a real release. A `pointermove` with no buttons pressed means the
    // `pointerup` happened somewhere the slider didn't see. In both cases the pointer's position
    // isn't where the user released.
    const interruptedEndings = [
      {
        name: 'misses its release',
        end: (clientX: number) =>
          fireEvent.pointerMove(document.body, { buttons: 0, clientX, clientY: 5 }),
      },
      {
        name: 'is canceled',
        end: (clientX: number) => fireEvent.pointerCancel(document.body, { clientX, clientY: 5 }),
      },
    ];

    it.each(interruptedEndings)(
      'commits the last range, not the pointer position, when a range drag $name',
      async ({ end }) => {
        const handleValueCommitted = vi.fn();
        await render(
          <TestRangeSlider
            draggableRange
            defaultValue={[20, 60]}
            onValueCommitted={handleValueCommitted}
          />,
        );
        mockRangeSliderLayout();

        fireEvent.pointerDown(screen.getByTestId('control'), {
          buttons: 1,
          clientX: 45,
          clientY: 5,
        });
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: 55, clientY: 5 });
        end(80);

        const [slider1, slider2] = screen.getAllByRole('slider');
        expect(slider1).toHaveAttribute('aria-valuenow', '30');
        expect(slider2).toHaveAttribute('aria-valuenow', '70');
        expect(handleValueCommitted).toHaveBeenCalledTimes(1);
        expect(handleValueCommitted.mock.calls[0][0]).toEqual([30, 70]);
      },
    );

    it.each(interruptedEndings)(
      'does not tap when a press between the thumbs $name',
      async ({ end }) => {
        const handleValueCommitted = vi.fn();
        await render(
          <TestRangeSlider
            draggableRange
            defaultValue={[20, 60]}
            onValueCommitted={handleValueCommitted}
          />,
        );
        mockRangeSliderLayout();

        fireEvent.pointerDown(screen.getByTestId('control'), {
          buttons: 1,
          clientX: 45,
          clientY: 5,
        });
        end(45);

        const [slider1, slider2] = screen.getAllByRole('slider');
        expect(slider1).toHaveAttribute('aria-valuenow', '20');
        expect(slider2).toHaveAttribute('aria-valuenow', '60');
        expect(handleValueCommitted).not.toHaveBeenCalled();
      },
    );

    it('starts a new gesture on press when a range drag never got its release', async () => {
      await render(<TestRangeSlider draggableRange defaultValue={[20, 60]} />);
      mockRangeSliderLayout();

      const control = screen.getByTestId('control');
      fireEvent.pointerDown(control, { buttons: 1, clientX: 45, clientY: 5 });
      // No release, then a press outside the range drags the second thumb on its own.
      fireEvent.pointerDown(control, { buttons: 1, clientX: 90, clientY: 5 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 95, clientY: 5 });

      const [slider1, slider2] = screen.getAllByRole('slider');
      expect(slider1).toHaveAttribute('aria-valuenow', '20');
      expect(slider2).toHaveAttribute('aria-valuenow', '95');
    });

    it('does not change the value on press just outside a thumb', async () => {
      const handleValueChange = vi.fn();
      await render(
        <TestRangeSlider
          draggableRange
          defaultValue={[20, 60]}
          onValueChange={handleValueChange}
        />,
      );
      mockRangeSliderLayout();

      // The thumb at 60 spans 50–70, so a press at 49 starts a range drag.
      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 49, clientY: 5 });

      expect(handleValueChange).not.toHaveBeenCalled();
    });

    // Where a range drag can't start, a press moves the closest thumb right away, as it does
    // without draggableRange.
    it.each([
      {
        name: 'when draggableRange is false',
        element: <TestRangeSlider draggableRange={false} defaultValue={[20, 60]} />,
        clientX: 45,
      },
      {
        name: 'outside the range',
        element: <TestRangeSlider draggableRange defaultValue={[20, 60]} />,
        clientX: 90,
      },
      {
        // The thumb at 60 spans 50–70.
        name: 'just inside a thumb',
        element: <TestRangeSlider draggableRange defaultValue={[20, 60]} />,
        clientX: 51,
      },
      {
        name: 'with a single thumb',
        element: <TestSlider draggableRange defaultValue={60} />,
        clientX: 50,
      },
      {
        name: 'with three thumbs',
        element: <TestMultiThumbSlider draggableRange defaultValue={[20, 60, 90]} />,
        clientX: 40,
      },
      {
        name: 'with a disabled thumb',
        element: (
          <Slider.Root draggableRange defaultValue={[20, 60]}>
            <Slider.Control data-testid="control">
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb index={0} disabled data-testid="thumb" />
                <Slider.Thumb index={1} data-testid="thumb" />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        ),
        clientX: 45,
      },
    ])('moves a thumb on press $name', async ({ element, clientX }) => {
      const handleValueChange = vi.fn();
      await render(React.cloneElement(element, { onValueChange: handleValueChange }));
      mockRangeSliderLayout();

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX, clientY: 5 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('prop: orientation', () => {
    it('sets the `aria-orientation` attribute', async () => {
      await render(<TestSlider orientation="vertical" />);

      const sliderRoot = screen.getByRole('slider');
      expect(sliderRoot).toHaveAttribute('aria-orientation', 'vertical');
    });

    it('sets the data-orientation attribute', async () => {
      await render(<TestSlider />);

      const sliderRoot = screen.getByRole('group');
      expect(sliderRoot).toHaveAttribute('data-orientation', 'horizontal');
      const sliderControl = screen.getByTestId('control');
      expect(sliderControl).toHaveAttribute('data-orientation', 'horizontal');
      const sliderOutput = screen.getByTestId('value');
      expect(sliderOutput).toHaveAttribute('data-orientation', 'horizontal');
    });

    it.skipIf(isJSDOM || !/WebKit/.test(window.navigator.userAgent))(
      'does not set the orientation via appearance for WebKit browsers',
      async () => {
        await render(<TestSlider orientation="vertical" />);

        const slider = screen.getByRole('slider');

        expect(slider).toHaveProperty('tagName', 'INPUT');
        expect(slider).toHaveProperty('type', 'range');
        // Only relevant to implementations using `input[type="range"]` with implicit `[role="slider"]`
        // We're not setting this by default because it changes horizontal keyboard navigation in WebKit: https://issues.chromium.org/issues/40739626
        expect(slider).not.toHaveComputedStyle({ webkitAppearance: 'slider-vertical' });
      },
    );

    it.skipIf(isJSDOM || isWebKit)('should report the right position', async () => {
      const handleValueChange = vi.fn();

      await render(
        <TestSlider orientation="vertical" defaultValue={20} onValueChange={handleValueChange} />,
      );

      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() => ({
        width: 10,
        height: 100,
        bottom: 100,
        left: 0,
        x: 0,
        y: 0,
        top: 0,
        right: 10,
        toJSON() {},
      }));

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 0, clientY: 20 }]),
      );
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 0, clientY: 22 }]),
      );

      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.calls[0][0]).toBe(80);
      expect(handleValueChange.mock.calls[1][0]).toBe(78);
    });
  });

  describe('prop: step', () => {
    it('supports non-integer values', async () => {
      await render(
        <React.Fragment>
          <TestSlider value={51.1} min={-100} max={100} step={0.00000001} />
          <TestSlider value={0.00000005} min={-100} max={100} step={0.00000001} />
          <TestSlider value={1e-7} min={-100} max={100} step={0.00000001} />
        </React.Fragment>,
      );
      const [slider1, slider2, slider3] = screen.getAllByRole('slider');

      expect(slider1).toHaveAttribute('aria-valuenow', '51.1');
      expect(slider2).toHaveAttribute('aria-valuenow', '5e-8');
      expect(slider3).toHaveAttribute('aria-valuenow', '1e-7');
    });

    it.skipIf(isJSDOM || isWebKit)('should round value to step precision', async () => {
      await render(<TestSlider defaultValue={0.2} min={0} max={1} step={0.1} />);

      const slider = screen.getByRole('slider');

      await act(async () => {
        slider.focus();
      });

      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      await act(async () => {
        slider.focus();
      });

      expect(slider).toHaveAttribute('aria-valuenow', '0.2');

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 80, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '0.8');

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 40, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '0.4');
    });

    it.skipIf(isJSDOM || isWebKit)(
      'should not fail to round value to step precision when step is very small',
      async () => {
        await render(
          <TestSlider defaultValue={0.00000002} min={0} max={0.0000001} step={0.00000001} />,
        );

        const slider = screen.getByRole('slider');

        await act(async () => {
          slider.focus();
        });

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        await act(async () => {
          slider.focus();
        });

        expect(slider).toHaveAttribute('aria-valuenow', '2e-8');

        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
        );

        fireEvent.touchMove(
          document.body,
          createTouches([{ identifier: 1, clientX: 80, clientY: 0 }]),
        );
        expect(slider).toHaveAttribute('aria-valuenow', '8e-8');
      },
    );

    it.skipIf(isJSDOM || isWebKit)(
      'should not fail to round value to step precision when step is very small and negative',
      async () => {
        await render(
          <TestSlider defaultValue={-0.00000002} min={-0.0000001} max={0} step={0.00000001} />,
        );

        const slider = screen.getByRole('slider');

        await act(async () => {
          slider.focus();
        });

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        await act(async () => {
          slider.focus();
        });

        expect(slider).toHaveAttribute('aria-valuenow', '-2e-8');

        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 80, clientY: 0 }]),
        );

        fireEvent.touchMove(
          document.body,
          createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
        );
        expect(slider).toHaveAttribute('aria-valuenow', '-8e-8');
      },
    );
  });

  describe('prop: max', () => {
    it('sets the max attribute on the input', async () => {
      await render(<TestSlider defaultValue={150} step={100} max={750} />);
      expect(screen.getByRole('slider')).toHaveAttribute('max', '750');
    });

    it('should not go more than the max', async () => {
      const { user } = await render(<TestSlider defaultValue={100} step={100} max={200} />);

      const slider = screen.getByRole('slider');

      await user.keyboard('[Tab]');

      await user.keyboard(`[${ARROW_RIGHT}]`);
      expect(slider).toHaveAttribute('aria-valuenow', '200');
      await user.keyboard(`[${ARROW_RIGHT}]`);
      expect(slider).toHaveAttribute('aria-valuenow', '200');
    });

    it.skipIf(isJSDOM || isWebKit)('should reach right edge value', async () => {
      await render(<TestSlider defaultValue={90} min={6} max={108} step={10} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });

      expect(slider).toHaveAttribute('aria-valuenow', '90');

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 100, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '106');

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 200, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '106');

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 50, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '56');

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: -100, clientY: 0 }]),
      );
      expect(slider).toHaveAttribute('aria-valuenow', '6');
    });
  });

  describe('prop: min', () => {
    it('sets the min attribute on the input', async () => {
      await render(<TestSlider defaultValue={150} step={100} min={150} max={200} />);
      expect(screen.getByRole('slider')).toHaveAttribute('min', '150');
    });

    it('should use min as the step origin', async () => {
      await render(<TestSlider defaultValue={150} step={100} max={750} min={150} />);

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });

      expect(slider).toHaveAttribute('aria-valuenow', '150');
    });

    it('should not go less than the min', async () => {
      const { user } = await render(<TestSlider defaultValue={1} step={1} min={0} />);
      const slider = screen.getByRole('slider');

      await user.keyboard('[Tab]');

      await user.keyboard(`[${ARROW_LEFT}]`);
      expect(slider).toHaveAttribute('aria-valuenow', '0');
      await user.keyboard(`[${ARROW_LEFT}]`);
      expect(slider).toHaveAttribute('aria-valuenow', '0');
    });

    it('clamps range values that fall outside the min and max bounds', async () => {
      await render(<TestRangeSlider defaultValue={[19, 41]} min={20} max={40} />);

      const thumbs = screen.getAllByRole('slider');

      expect(thumbs.map((thumb) => thumb.getAttribute('aria-valuenow'))).toEqual(['20', '40']);
    });
  });

  describe('prop: minStepsBetweenValues', () => {
    it('should enforce a minimum difference between range slider values', async () => {
      const handleValueChange = vi.fn();

      const { user } = await render(
        <TestRangeSlider
          onValueChange={handleValueChange}
          defaultValue={[44, 50]}
          step={2}
          minStepsBetweenValues={2}
        />,
      );

      await user.keyboard('[Tab]');

      await user.keyboard(`[${ARROW_UP}]`);
      expect(handleValueChange.mock.calls.length).toBe(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual([46, 50]);
      await user.keyboard(`[${ARROW_UP}]`);
      expect(handleValueChange.mock.calls.length).toBe(1);

      await user.keyboard('[Tab]');

      await user.keyboard(`[${ARROW_UP}]`);
      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.calls[1][0]).toEqual([46, 52]);
      await user.keyboard(`[${ARROW_DOWN}]`);
      await user.keyboard(`[${ARROW_DOWN}]`);
      expect(handleValueChange.mock.calls.length).toBe(3);
      expect(handleValueChange.mock.calls[2][0]).toEqual([46, 50]);
    });
  });

  describe('prop: onValueCommitted', () => {
    it('single value', async () => {
      const handleValueCommitted = vi.fn((newValue: number, eventDetails) => ({
        newValue,
        reason: eventDetails.reason,
      }));

      await render(
        <Slider.Root onValueCommitted={handleValueCommitted} defaultValue={0}>
          <Slider.Control data-testid="control">
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const slider = screen.getByRole('slider');

      fireEvent.pointerDown(sliderControl, {
        buttons: 1,
        clientX: 10,
      });
      fireEvent.pointerUp(sliderControl, {
        buttons: 1,
        clientX: 10,
      });

      expect(handleValueCommitted.mock.calls.length).toBe(1);
      expect(handleValueCommitted.mock.results.at(-1)?.value.newValue).toBe(10);
      expect(handleValueCommitted.mock.results.at(-1)?.value.reason).toBe(REASONS.trackPress);

      await act(async () => {
        slider.focus();
      });

      fireEvent.change(slider, { target: { value: 23 } });
      expect(handleValueCommitted.mock.calls.length).toBe(2);
      expect(handleValueCommitted.mock.results.at(-1)?.value.reason).toBe(REASONS.inputChange);
    });

    it.each(['touch', 'pen'])('commits a %s track tap', async (pointerType) => {
      const handleValueCommitted = vi.fn();

      function ControlledSlider() {
        const [value, setValue] = React.useState(0);
        return (
          <Slider.Root
            value={value}
            onValueChange={setValue}
            onValueCommitted={handleValueCommitted}
          >
            <Slider.Control data-testid="control">
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        );
      }

      await render(<ControlledSlider />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const touches = createTouches([{ identifier: 1, clientX: 50, clientY: 0 }]);

      // Browsers fire pointer events before the compatibility touch events, including for
      // Apple Pencil.
      fireEvent.pointerDown(sliderControl, {
        pointerType,
        pointerId: 1,
        buttons: 1,
        clientX: 50,
      });
      fireEvent.touchStart(sliderControl, touches);
      fireEvent.pointerUp(sliderControl, { pointerType, pointerId: 1, clientX: 50 });
      fireEvent.touchEnd(document.body, touches);

      expect(handleValueCommitted.mock.calls.length).toBe(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(50);
    });

    // Real touch input, so the browser decides the pointer and compatibility touch event order.
    it.skipIf(isJSDOM || !isBlink)('commits a real touch track tap', async () => {
      const { cdp } = await import('vitest/browser');
      const reactGlobals = globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      };
      const handleValueCommitted = vi.fn();

      await render(
        <Slider.Root defaultValue={0} onValueCommitted={handleValueCommitted}>
          <Slider.Control data-testid="control" style={{ width: 200, height: 20 }}>
            <Slider.Thumb style={{ width: 10, height: 10 }} />
          </Slider.Control>
        </Slider.Root>,
      );

      const rect = screen.getByTestId('control').getBoundingClientRect();
      // The tester renders inside a scaled iframe, and CDP takes top-level page coordinates.
      const frameRect = window.frameElement?.getBoundingClientRect() ?? new DOMRect();
      const scale = frameRect.width / window.innerWidth || 1;
      const touchPoints = [
        {
          x: frameRect.left + (rect.left + rect.width / 2) * scale,
          y: frameRect.top + (rect.top + rect.height / 2) * scale,
        },
      ];

      reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        const session = cdp();
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

        await waitFor(() => {
          expect(handleValueCommitted.mock.calls.length).toBe(1);
        });
        expect(handleValueCommitted.mock.calls[0][0]).toBe(50);
      } finally {
        reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
      }
    });

    it('keeps tracking a touch drag with touch listeners after the browser cancels the pointer', async () => {
      const handleValueCommitted = vi.fn();

      await render(
        <Slider.Root defaultValue={0} onValueCommitted={handleValueCommitted}>
          <Slider.Control data-testid="control">
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        pointerType: 'touch',
        pointerId: 1,
        buttons: 1,
        clientX: 50,
      });
      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 50, clientY: 0 }]),
      );
      // Without `touch-action: none`, the browser cancels the pointer once it starts panning.
      fireEvent.pointerCancel(sliderControl, { pointerType: 'touch', pointerId: 1 });
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 70, clientY: 0 }]),
      );
      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 70, clientY: 0 }]),
      );

      expect(handleValueCommitted.mock.calls.length).toBe(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(70);
    });

    it.each(['mouse', 'pen', 'touch'])(
      'handles a touch press normally after a cancelled %s gesture',
      async (pointerType) => {
        const handleValueChange = vi.fn();
        const handleValueCommitted = vi.fn();
        let preventPointerDown = false;

        await render(
          <Slider.Root
            defaultValue={0}
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
          >
            <Slider.Control
              data-testid="control"
              onPointerDown={(event) => {
                if (preventPointerDown) {
                  event.preventDefault();
                }
              }}
            >
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>,
        );

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        fireEvent.pointerDown(sliderControl, {
          pointerType,
          pointerId: 1,
          buttons: 1,
          clientX: 50,
        });
        if (pointerType === 'touch') {
          fireEvent.touchStart(
            sliderControl,
            createTouches([{ identifier: 1, clientX: 50, clientY: 0 }]),
          );
        }
        expect(handleValueChange.mock.calls.at(-1)?.[0]).toBe(50);
        fireEvent.pointerCancel(sliderControl, { pointerType, pointerId: 1 });
        if (pointerType === 'touch') {
          fireEvent.touchCancel(document.body);
        }

        handleValueCommitted.mockClear();

        // Harness only: a prevented pointerdown still resets the flag but leaves the press to the
        // touch handler. Whether touch should respect the prevented pointerdown isn't pinned here.
        preventPointerDown = true;
        fireEvent.pointerDown(sliderControl, {
          pointerType: 'touch',
          pointerId: 2,
          buttons: 1,
          clientX: 30,
        });
        const touches = createTouches([{ identifier: 2, clientX: 30, clientY: 0 }]);
        fireEvent.touchStart(sliderControl, touches);
        expect(handleValueChange.mock.calls.at(-1)?.[0]).toBe(30);

        fireEvent.pointerUp(sliderControl, { pointerType: 'touch', pointerId: 2, clientX: 30 });
        fireEvent.touchEnd(document.body, touches);
        expect(handleValueCommitted.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls[0][0]).toBe(30);
      },
    );

    it.each(['touch', 'pen'])(
      'does not change the value on a %s tap on the thumb',
      async (pointerType) => {
        const handleValueChange = vi.fn();

        await render(
          <Slider.Root defaultValue={100} step={3} onValueChange={handleValueChange}>
            <Slider.Control data-testid="control">
              <Slider.Thumb data-testid="thumb" />
            </Slider.Control>
          </Slider.Root>,
        );

        const sliderControl = screen.getByTestId('control');
        const thumb = screen.getByTestId('thumb');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );
        vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(
          () => new DOMRect(95, 0, 10, 10),
        );

        const touches = createTouches([{ identifier: 1, clientX: 100, clientY: 0 }]);

        fireEvent.pointerDown(thumb, {
          pointerType,
          pointerId: 1,
          buttons: 1,
          clientX: 100,
        });
        fireEvent.touchStart(thumb, touches);
        fireEvent.pointerUp(thumb, { pointerType, pointerId: 1, clientX: 100 });
        fireEvent.touchEnd(document.body, touches);

        expect(handleValueChange.mock.calls.length).toBe(0);
      },
    );

    // Requires layout: the range drag relies on real thumb measurements.
    it.skipIf(isJSDOM)('array value', async () => {
      const handleValueCommitted = vi.fn((newValue: number[], eventDetails) => ({
        newValue,
        reason: eventDetails.reason,
      }));

      await render(
        <Slider.Root onValueCommitted={handleValueCommitted} defaultValue={[10, 20]}>
          <Slider.Control data-testid="control">
            <Slider.Thumb index={0} />
            <Slider.Thumb index={1} />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const [thumb1, thumb2] = screen.getAllByRole('slider');

      fireEvent.pointerDown(thumb2, {
        buttons: 1,
        clientX: 20,
      });

      fireEvent.pointerMove(thumb2, {
        buttons: 1,
        clientX: 30,
      });

      expect(handleValueCommitted.mock.calls.length).toBe(0);

      fireEvent.pointerUp(thumb2, {
        buttons: 1,
        clientX: 30,
      });

      expect(handleValueCommitted.mock.calls.length).toBe(1);
      expect(handleValueCommitted.mock.results.at(-1)?.value.reason).toBe(REASONS.drag);

      await act(async () => {
        thumb1.focus();
      });

      fireEvent.change(thumb1, { target: { value: 23 } });
      expect(handleValueCommitted.mock.calls.length).toBe(2);
      expect(handleValueCommitted.mock.results.at(-1)?.value.reason).toBe(REASONS.inputChange);
    });

    it('does not commit a canceled change', async () => {
      const handleValueChange = vi.fn((_value, details) => details.cancel());
      const handleValueCommitted = vi.fn();

      await render(
        <Slider.Root
          defaultValue={50}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });

      fireEvent.keyDown(slider, { key: ARROW_RIGHT });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(slider).toHaveAttribute('aria-valuenow', '50');
    });

    it('does not commit when keyboard interaction leaves the value unchanged', async () => {
      const handleValueChange = vi.fn();
      const handleValueCommitted = vi.fn();

      await render(
        <Slider.Root
          defaultValue={100}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });

      fireEvent.keyDown(slider, { key: ARROW_RIGHT });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(slider).toHaveAttribute('aria-valuenow', '100');
    });

    it('does not commit when keyboard interaction leaves a range value unchanged', async () => {
      const handleValueChange = vi.fn();
      const handleValueCommitted = vi.fn();

      await render(
        <TestRangeSlider
          defaultValue={[50, 50]}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        />,
      );

      const [slider1, slider2] = screen.getAllByRole('slider');
      await act(async () => {
        slider1.focus();
      });

      fireEvent.keyDown(slider1, { key: ARROW_RIGHT });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(slider1).toHaveAttribute('aria-valuenow', '50');
      expect(slider2).toHaveAttribute('aria-valuenow', '50');
    });

    it.skipIf(isJSDOM)('does not commit when thumb press leaves the value unchanged', async () => {
      const handleValueChange = vi.fn();
      const handleValueCommitted = vi.fn();

      await render(
        <Slider.Root
          defaultValue={50}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        >
          <Slider.Control data-testid="control">
            <Slider.Thumb data-testid="thumb" />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      const thumb = screen.getByTestId('thumb');

      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => ({
        width: 0,
        height: 0,
        bottom: 0,
        left: 50,
        right: 50,
        top: 0,
        x: 50,
        y: 0,
        toJSON() {},
      }));

      fireEvent.pointerDown(thumb, { buttons: 1, clientX: 50 });
      fireEvent.pointerUp(document.body, { buttons: 1, clientX: 50 });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '50');
    });

    it.skipIf(isJSDOM)('does not commit a canceled track press', async () => {
      let cancel = false;
      const handleValueChange = vi.fn((_value, details) => {
        if (cancel) {
          details.cancel();
        }
      });
      const handleValueCommitted = vi.fn();

      await render(
        <TestSlider
          defaultValue={0}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        />,
      );

      const slider = screen.getByRole('slider');
      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, { buttons: 1, clientX: 10 });
      fireEvent.pointerUp(sliderControl, { buttons: 1, clientX: 10 });

      expect(handleValueCommitted).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(10);
      expect(slider).toHaveAttribute('aria-valuenow', '10');

      cancel = true;
      handleValueChange.mockClear();
      handleValueCommitted.mockClear();

      fireEvent.pointerDown(sliderControl, { buttons: 1, clientX: 20 });
      fireEvent.pointerUp(sliderControl, { buttons: 1, clientX: 20 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(20);
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(slider).toHaveAttribute('aria-valuenow', '10');
    });

    it.skipIf(isJSDOM)('does not commit a canceled drag', async () => {
      let cancel = false;
      const handleValueChange = vi.fn((_value, details) => {
        if (cancel) {
          details.cancel();
        }
      });
      const handleValueCommitted = vi.fn();

      await render(
        <TestSlider
          defaultValue={0}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        />,
      );

      const slider = screen.getByRole('slider');
      const thumb = screen.getByTestId('thumb');
      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, { buttons: 1, clientX: 10 });
      fireEvent.pointerUp(sliderControl, { buttons: 1, clientX: 10 });

      expect(handleValueCommitted).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(10);
      expect(slider).toHaveAttribute('aria-valuenow', '10');

      vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => ({
        width: 0,
        height: 0,
        bottom: 0,
        left: 10,
        right: 10,
        top: 0,
        x: 10,
        y: 0,
        toJSON() {},
      }));

      cancel = true;
      handleValueChange.mockClear();
      handleValueCommitted.mockClear();

      fireEvent.pointerDown(thumb, { buttons: 1, clientX: 10 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 20 });
      fireEvent.pointerUp(document.body, { buttons: 1, clientX: 20 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(20);
      expect(handleValueCommitted).not.toHaveBeenCalled();
      expect(slider).toHaveAttribute('aria-valuenow', '10');
    });

    it.skipIf(isJSDOM)('commits the last applied value when a later move is canceled', async () => {
      let cancel = false;
      const handleValueChange = vi.fn((_value, details) => {
        if (cancel) {
          details.cancel();
        }
      });
      const handleValueCommitted = vi.fn();

      await render(
        <TestSlider
          defaultValue={20}
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
        />,
      );

      const slider = screen.getByRole('slider');
      const thumb = screen.getByTestId('thumb');
      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => ({
        width: 0,
        height: 0,
        bottom: 0,
        left: 20,
        right: 20,
        top: 0,
        x: 20,
        y: 0,
        toJSON() {},
      }));

      fireEvent.pointerDown(thumb, { buttons: 1, clientX: 20 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });

      cancel = true;
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 60 });
      fireEvent.pointerUp(document.body, { buttons: 1, clientX: 60 });

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      expect(handleValueCommitted).toHaveBeenCalledTimes(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(40);
      expect(slider).toHaveAttribute('aria-valuenow', '40');
    });

    it.skipIf(isJSDOM)(
      'commits the last applied range value when a later move is canceled',
      async () => {
        let cancel = false;
        const handleValueChange = vi.fn((_value, details) => {
          if (cancel) {
            details.cancel();
          }
        });
        const handleValueCommitted = vi.fn();

        await render(
          <TestRangeSlider
            defaultValue={[20, 80]}
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
          />,
        );

        const thumb = screen.getAllByTestId('thumb')[0];
        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );
        vi.spyOn(thumb, 'getBoundingClientRect').mockImplementation(() => ({
          width: 0,
          height: 0,
          bottom: 0,
          left: 20,
          right: 20,
          top: 0,
          x: 20,
          y: 0,
          toJSON() {},
        }));

        fireEvent.pointerDown(thumb, { buttons: 1, clientX: 20 });
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });

        cancel = true;
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: 60 });
        fireEvent.pointerUp(document.body, { buttons: 1, clientX: 60 });

        const [slider1, slider2] = screen.getAllByRole('slider');

        expect(handleValueChange).toHaveBeenCalledTimes(2);
        expect(handleValueCommitted).toHaveBeenCalledTimes(1);
        expect(handleValueCommitted.mock.calls[0][0]).toEqual([40, 80]);
        expect(slider1).toHaveAttribute('aria-valuenow', '40');
        expect(slider2).toHaveAttribute('aria-valuenow', '80');
      },
    );
  });

  describe('events', () => {
    it.skipIf(isJSDOM)('should call handlers', async () => {
      const handleValueChange = vi.fn();
      const handleValueCommitted = vi.fn();

      await render(
        <TestSlider
          onValueChange={handleValueChange}
          onValueCommitted={handleValueCommitted}
          value={0}
        />,
      );

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      const slider = screen.getByRole('slider');

      fireEvent.pointerDown(sliderControl, {
        buttons: 1,
        clientX: 10,
      });
      fireEvent.pointerUp(sliderControl, {
        buttons: 1,
        clientX: 10,
      });

      expect(handleValueChange.mock.calls.length).toBe(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(10);
      expect(handleValueChange.mock.calls[0][1].activeThumbIndex).toBe(0);
      expect(handleValueCommitted.mock.calls.length).toBe(1);
      expect(handleValueCommitted.mock.calls[0][0]).toBe(10);
      expect(handleValueCommitted.mock.calls[0][1].reason).toBe(REASONS.trackPress);

      await act(async () => {
        slider.focus();
      });

      fireEvent.change(slider, { target: { value: 23 } });
      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueCommitted.mock.calls.length).toBe(2);
      expect(handleValueCommitted.mock.calls[1][1].reason).toBe(REASONS.inputChange);
    });

    it.skipIf(isJSDOM || isWebKit)('should support touch events', async () => {
      const handleValueChange = vi.fn();

      await render(
        <TestRangeSlider
          defaultValue={[20, 30]}
          style={{ width: '100px' }}
          onValueChange={handleValueChange}
        />,
      );

      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
      );

      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
      );

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 22, clientY: 0 }]),
      );

      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 22, clientY: 0 }]),
      );

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 22, clientY: 0 }]),
      );

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 22.1, clientY: 0 }]),
      );

      fireEvent.touchEnd(
        document.body,
        createTouches([{ identifier: 1, clientX: 22.1, clientY: 0 }]),
      );

      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.calls[0][0]).toEqual([21, 30]);
      expect(handleValueChange.mock.calls[1][0]).toEqual([22, 30]);
    });

    it.skipIf(isJSDOM || isWebKit)(
      'should only listen to changes from the same touchpoint',
      async () => {
        const handleValueChange = vi.fn();
        const handleValueCommitted = vi.fn();

        await render(
          <TestSlider
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
            value={0}
          />,
        );

        const sliderControl = screen.getByTestId('control');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 0, clientY: 0 }]),
        );
        expect(handleValueChange.mock.calls.length).toBe(0);
        expect(handleValueCommitted.mock.calls.length).toBe(0);

        fireEvent.touchStart(
          document.body,
          createTouches([{ identifier: 2, clientX: 40, clientY: 0 }]),
        );
        expect(handleValueChange.mock.calls.length).toBe(0);
        expect(handleValueCommitted.mock.calls.length).toBe(0);

        fireEvent.touchMove(
          document.body,
          createTouches([{ identifier: 1, clientX: 1, clientY: 0 }]),
        );
        expect(handleValueChange.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls.length).toBe(0);

        fireEvent.touchMove(
          document.body,
          createTouches([{ identifier: 2, clientX: 41, clientY: 0 }]),
        );
        expect(handleValueChange.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls.length).toBe(0);

        fireEvent.touchEnd(
          document.body,
          createTouches([{ identifier: 1, clientX: 2, clientY: 0 }]),
        );
        expect(handleValueChange.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls[0][1].reason).toBe('drag');
      },
    );

    it.skipIf(isJSDOM || isWebKit)(
      'does not call onValueCommitted on outside taps after a touch interaction',
      async () => {
        const handleValueCommitted = vi.fn();

        await render(<TestSlider defaultValue={0} onValueCommitted={handleValueCommitted} />);

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        // Drag the slider with touch.
        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 5, clientY: 0 }]),
        );
        fireEvent.touchMove(
          document.body,
          createTouches([{ identifier: 1, clientX: 10, clientY: 0 }]),
        );
        fireEvent.touchEnd(
          document.body,
          createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
        );

        expect(handleValueCommitted.mock.calls.length).toBe(1);

        // Tapping elsewhere on the page must not commit again.
        fireEvent.touchStart(
          document.body,
          createTouches([{ identifier: 2, clientX: 80, clientY: 50 }]),
        );
        fireEvent.touchEnd(
          document.body,
          createTouches([{ identifier: 2, clientX: 80, clientY: 50 }]),
        );

        expect(handleValueCommitted.mock.calls.length).toBe(1);
      },
    );

    it.skipIf(isJSDOM || isWebKit)(
      'removes the document touchend listener after a touch interaction',
      async () => {
        await render(<TestSlider defaultValue={0} />);

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        const addedListeners: EventListenerOrEventListenerObject[] = [];
        const removedListeners: EventListenerOrEventListenerObject[] = [];
        const originalAdd = document.addEventListener.bind(document);
        const originalRemove = document.removeEventListener.bind(document);
        const addEventListenerSpy = vi
          .spyOn(document, 'addEventListener')
          .mockImplementation((type, listener, options) => {
            if (type === 'touchend' && listener != null) {
              addedListeners.push(listener);
            }
            return originalAdd(type, listener, options);
          });
        const removeEventListenerSpy = vi
          .spyOn(document, 'removeEventListener')
          .mockImplementation((type, listener, options) => {
            if (type === 'touchend' && listener != null) {
              removedListeners.push(listener);
            }
            return originalRemove(type, listener, options);
          });

        try {
          fireEvent.touchStart(
            sliderControl,
            createTouches([{ identifier: 1, clientX: 5, clientY: 0 }]),
          );
          fireEvent.touchMove(
            document.body,
            createTouches([{ identifier: 1, clientX: 10, clientY: 0 }]),
          );
          fireEvent.touchEnd(
            document.body,
            createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
          );

          // Every `touchend` listener that was added must have been removed.
          expect(addedListeners.length).toBeGreaterThan(0);
          expect(addedListeners.every((listener) => removedListeners.includes(listener))).toBe(
            true,
          );
        } finally {
          addEventListenerSpy.mockRestore();
          removeEventListenerSpy.mockRestore();
        }
      },
    );

    it.skipIf(isJSDOM)('should hedge against a dropped mouseup event', async () => {
      const handleValueChange = vi.fn();

      await render(<TestSlider onValueChange={handleValueChange} value={0} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        buttons: 1,
        clientX: 1,
      });
      expect(handleValueChange.mock.calls.length).toBe(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(1);

      fireEvent.pointerMove(document.body, {
        buttons: 1,
        clientX: 10,
      });
      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.calls[1][0]).toBe(10);

      fireEvent.pointerMove(document.body, {
        buttons: 0,
        clientX: 11,
      });
      // The mouse's button was released, stop the dragging session.
      expect(handleValueChange.mock.calls.length).toBe(2);
    });

    it.skipIf(isJSDOM || isWebKit)('should focus the slider when touching', async () => {
      await render(<TestSlider defaultValue={30} />);
      const slider = screen.getByRole('slider');
      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 0, clientY: 0 }]),
      );

      expect(slider).toHaveFocus();
    });

    it('should focus the slider when dragging', async () => {
      await render(<TestSlider defaultValue={30} step={10} />);
      const slider = screen.getByRole('slider');
      const sliderThumb = screen.getByTestId('thumb');
      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderThumb, {
        buttons: 1,
        clientX: 1,
      });

      await waitFor(() => {
        expect(slider).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM || isWebKit)(
      'should not override the event.target on touch events',
      async () => {
        const handleValueChange = vi.fn();
        const handleNativeEvent = vi.fn();
        const handleEvent = vi.fn();
        function Test() {
          React.useEffect(() => {
            document.addEventListener('touchstart', handleNativeEvent);
            return () => {
              document.removeEventListener('touchstart', handleNativeEvent);
            };
          });

          return (
            <div onTouchStart={handleEvent}>
              <TestSlider value={0} onValueChange={handleValueChange} />
            </div>
          );
        }

        await render(<Test />);
        const sliderControl = screen.getByTestId('control');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        fireEvent.touchStart(
          sliderControl,
          createTouches([{ identifier: 1, clientX: 0, clientY: 0 }]),
        );

        expect(handleValueChange.mock.calls.length).toBe(0);
        expect(handleNativeEvent.mock.calls.length).toBe(1);
        expect(handleNativeEvent.mock.calls[0][0]).toHaveProperty('target', sliderControl);
        expect(handleEvent.mock.calls.length).toBe(1);
        expect(handleEvent.mock.calls[0][0]).toHaveProperty('target', sliderControl);
      },
    );

    it('should not override the event.target on mouse events', async () => {
      const handleValueChange = vi.fn();
      const handleNativeEvent = vi.fn();
      const handleEvent = vi.fn();
      function Test() {
        React.useEffect(() => {
          document.addEventListener('mousedown', handleNativeEvent);
          return () => {
            document.removeEventListener('mousedown', handleNativeEvent);
          };
        });

        return (
          <div onMouseDown={handleEvent}>
            <TestSlider value={0} onValueChange={handleValueChange} />
          </div>
        );
      }
      await render(<Test />);
      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.mouseDown(sliderControl);

      expect(handleValueChange.mock.calls.length).toBe(0);
      expect(handleNativeEvent.mock.calls.length).toBe(1);
      expect(handleNativeEvent.mock.calls[0][0]).toHaveProperty('target', sliderControl);
      expect(handleEvent.mock.calls.length).toBe(1);
      expect(handleEvent.mock.calls[0][0]).toHaveProperty('target', sliderControl);
    });
  });

  describe.skipIf(isJSDOM || isWebKit)('dragging state', () => {
    it('should not apply data-dragging for click modality', async () => {
      await render(<TestSlider defaultValue={90} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 21, clientY: 0 }]),
      );
      expect(sliderControl).not.toHaveAttribute('data-dragging');
      fireEvent.touchEnd(document.body, createTouches([{ identifier: 1, clientX: 0, clientY: 0 }]));
    });

    it('should apply data-dragging for dragging modality', async () => {
      await render(<TestSlider defaultValue={90} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.touchStart(
        sliderControl,
        createTouches([{ identifier: 1, clientX: 20, clientY: 0 }]),
      );
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 200, clientY: 0 }]),
      );
      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 200, clientY: 0 }]),
      );

      expect(sliderControl).not.toHaveAttribute('data-dragging');

      fireEvent.touchMove(
        document.body,
        createTouches([{ identifier: 1, clientX: 200, clientY: 0 }]),
      );

      expect(sliderControl).toHaveAttribute('data-dragging', '');
      fireEvent.touchEnd(document.body, createTouches([{ identifier: 1, clientX: 0, clientY: 0 }]));
      expect(sliderControl).not.toHaveAttribute('data-dragging');
    });
  });

  describe('prop: onValueChange', () => {
    it.skipIf(isJSDOM)('is called when clicking on the control', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={50} onValueChange={handleValueChange} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        buttons: 1,
        clientX: 41,
      });

      expect(handleValueChange.mock.calls.length).toBe(1);
    });

    it('is not called when clicking on the thumb', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={50} onValueChange={handleValueChange} />);

      const sliderControl = screen.getByTestId('control');
      const sliderThumb = screen.getByTestId('thumb');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderThumb, {
        buttons: 1,
        clientX: 51,
      });

      expect(handleValueChange.mock.calls.length).toBe(0);
    });

    it('should not react to right clicks', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={50} onValueChange={handleValueChange} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        button: 2,
        clientX: 41,
      });

      expect(handleValueChange.mock.calls.length).toBe(0);
    });

    it('provides the change reason for input events', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={30} onValueChange={handleValueChange} />);

      const slider = screen.getByRole('slider');
      fireEvent.change(slider, { target: { value: '35' } });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      const [, details] = handleValueChange.mock.calls[0] as [
        number,
        SliderRoot.ChangeEventDetails,
      ];
      expect(details.reason).toBe(REASONS.inputChange);
      expect(details.activeThumbIndex).toBe(0);
    });

    it('provides the change reason for keyboard interactions', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={40} onValueChange={handleValueChange} />);

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });
      fireEvent.keyDown(slider, { key: ARROW_RIGHT });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      const [, details] = handleValueChange.mock.calls[0] as [
        number,
        SliderRoot.ChangeEventDetails,
      ];
      expect(details.reason).toBe('keyboard');
    });

    it.skipIf(isJSDOM || isWebKit)(
      'shows :focus-visible after keyboard interaction following a pointer press',
      async () => {
        await render(<TestSlider defaultValue={40} />);

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        const slider = screen.getByRole('slider');

        fireEvent.pointerDown(sliderControl, {
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          buttons: 1,
          clientX: 40,
          clientY: 0,
        });

        await waitFor(() => {
          expect(slider).toHaveFocus();
        });

        expect(slider.matches(':focus-visible')).toBe(false);

        fireEvent.keyDown(slider, { key: ARROW_RIGHT });

        await waitFor(() => {
          expect(slider.matches(':focus-visible')).toBe(true);
        });
      },
    );

    it('provides the change reason for track presses', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={0} onValueChange={handleValueChange} />);

      const sliderControl = screen.getByTestId('control');
      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: 1,
        clientX: 80,
        clientY: 0,
      });

      await waitFor(() => {
        expect(handleValueChange.mock.calls.length).toBe(1);
      });
      const [, details] = handleValueChange.mock.calls[0] as [
        number | number[],
        SliderRoot.ChangeEventDetails,
      ];
      expect(details.reason).toBe(REASONS.trackPress);
    });

    it.skipIf(isJSDOM)('drags the intended thumb when 3 thumbs are present', async () => {
      const handleValueChange = vi.fn();

      await render(
        <TestMultiThumbSlider
          defaultValue={[10, 40, 60]}
          min={0}
          max={100}
          onValueChange={handleValueChange}
        />,
      );

      const sliderControl = screen.getByTestId('control');
      const thirdThumb = screen.getAllByTestId('thumb')[2];

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(thirdThumb, 'getBoundingClientRect').mockImplementation(() => ({
        width: 0,
        height: 0,
        bottom: 0,
        left: 60,
        right: 60,
        top: 0,
        x: 60,
        y: 0,
        toJSON() {},
      }));

      fireEvent.pointerDown(thirdThumb, {
        pointerId: 1,
        buttons: 1,
        clientX: 60,
      });

      fireEvent.pointerMove(document, {
        pointerId: 1,
        buttons: 1,
        clientX: 80,
      });

      expect(handleValueChange.mock.calls.length).toBeGreaterThan(0);

      const [newValue] = handleValueChange.mock.lastCall ?? [];
      expect(handleValueChange.mock.lastCall?.[1].activeThumbIndex).toBe(2);
      expect(newValue[0]).toBe(10);
      expect(newValue[1]).toBe(40);
      expect(newValue[2]).not.toBe(60);
    });

    it.skipIf(isJSDOM).each(['thumb drag', 'track press'])(
      'keeps focus and the active index on the logical thumb after a swap from a %s',
      async (interaction) => {
        const handleValueChange = vi.fn();
        const handleValueCommitted = vi.fn();

        await render(
          <TestRangeSlider
            defaultValue={[20, 40]}
            thumbCollisionBehavior="swap"
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
          />,
        );

        const control = screen.getByTestId('control');
        const thumbs = screen.getAllByTestId('thumb');
        const inputs = screen.getAllByRole('slider');
        vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
        vi.spyOn(thumbs[0], 'getBoundingClientRect').mockImplementation(() => ({
          width: 0,
          height: 0,
          bottom: 0,
          left: 20,
          right: 20,
          top: 0,
          x: 20,
          y: 0,
          toJSON() {},
        }));
        vi.spyOn(thumbs[1], 'getBoundingClientRect').mockImplementation(() => ({
          width: 0,
          height: 0,
          bottom: 0,
          left: 40,
          right: 40,
          top: 0,
          x: 40,
          y: 0,
          toJSON() {},
        }));

        fireEvent.pointerDown(interaction === 'thumb drag' ? thumbs[0] : control, {
          pointerId: 1,
          buttons: 1,
          clientX: 20,
        });
        fireEvent.pointerMove(document.body, { pointerId: 1, buttons: 1, clientX: 70 });

        expect(inputs[1]).toHaveFocus();
        expect(handleValueChange.mock.lastCall?.[0]).toEqual([40, 70]);
        expect(handleValueChange.mock.lastCall?.[1].activeThumbIndex).toBe(1);

        fireEvent.pointerUp(document.body, { pointerId: 1, buttons: 0, clientX: 70 });

        expect(handleValueCommitted).toHaveBeenCalledWith(
          [40, 70],
          expect.objectContaining({ reason: REASONS.drag }),
        );
      },
    );

    it.skipIf(isJSDOM)(
      'keeps the original pressed thumb after a canceled swap and commits the next accepted move',
      async () => {
        const handleValueChange = vi.fn((value, details) => {
          if (Array.isArray(value) && value[1] === 70) {
            details.cancel();
          }
        });
        const handleValueCommitted = vi.fn();

        await render(
          <TestRangeSlider
            defaultValue={[20, 40]}
            thumbCollisionBehavior="swap"
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
          />,
        );

        const control = screen.getByTestId('control');
        const firstThumb = screen.getAllByTestId('thumb')[0];
        const firstInput = screen.getAllByRole('slider')[0];
        vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
        vi.spyOn(firstThumb, 'getBoundingClientRect').mockImplementation(() => ({
          width: 0,
          height: 0,
          bottom: 0,
          left: 20,
          right: 20,
          top: 0,
          x: 20,
          y: 0,
          toJSON() {},
        }));

        await act(async () => firstInput.focus());
        fireEvent.pointerDown(firstThumb, { pointerId: 1, buttons: 1, clientX: 20 });
        fireEvent.pointerMove(document.body, { pointerId: 1, buttons: 1, clientX: 70 });

        expect(firstInput).toHaveFocus();
        expect(handleValueChange.mock.lastCall?.[1].activeThumbIndex).toBe(1);

        fireEvent.pointerMove(document.body, { pointerId: 1, buttons: 1, clientX: 30 });
        fireEvent.pointerUp(document.body, { pointerId: 1, buttons: 0, clientX: 30 });

        expect(handleValueChange.mock.lastCall?.[0]).toEqual([30, 40]);
        expect(handleValueChange.mock.lastCall?.[1].activeThumbIndex).toBe(0);
        expect(handleValueCommitted).toHaveBeenCalledWith(
          [30, 40],
          expect.objectContaining({ reason: REASONS.drag }),
        );
      },
    );

    it.skipIf(isJSDOM)('should fire only when the value changes', async () => {
      const handleValueChange = vi.fn();
      await render(<TestSlider defaultValue={20} onValueChange={handleValueChange} />);

      const sliderControl = screen.getByTestId('control');

      vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(sliderControl, {
        buttons: 1,
        clientX: 21,
      });

      fireEvent.pointerMove(document.body, {
        buttons: 1,
        clientX: 22,
      });
      // Sometimes another event with the same position is fired by the browser.
      fireEvent.pointerMove(document.body, {
        buttons: 1,
        clientX: 22,
      });

      expect(handleValueChange.mock.calls.length).toBe(2);
      expect(handleValueChange.mock.calls[0][0]).toEqual(21);
      expect(handleValueChange.mock.calls[1][0]).toEqual(22);
    });

    it.skipIf(isJSDOM).each([
      { name: 'readonly range', value: Object.freeze([2, 1]) },
      { name: 'range', value: [2, 1] },
    ] as Array<{ name: string; value: number[] }>)(
      'is called even if the $name did not change',
      async ({ value }) => {
        const handleValueChange = vi.fn();

        await render(
          <TestRangeSlider
            min={0}
            max={5}
            onValueChange={handleValueChange}
            value={value}
            style={{ width: '100px' }}
          />,
        );

        const sliderControl = screen.getByTestId('control');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        // pixel:  0   20  40  60  80  100
        // slider: |---|---|---|---|---|
        // values: 0   1   2   3   4   5
        // value:      ��   ��
        // mouse:           ��

        fireEvent.pointerDown(sliderControl, {
          buttons: 1,
          clientX: 41,
        });

        expect(handleValueChange.mock.calls.length).toBe(1);
        expect(handleValueChange.mock.calls[0][0]).not.toBe(value);
        expect(handleValueChange.mock.calls[0][0]).toEqual(value.slice().sort((a, b) => a - b));
      },
    );

    it('should pass "name" and "value" as part of the event.target for onValueChange', async () => {
      const handleValueChange = vi
        .fn()
        .mockImplementation((newValue, data) => (data as any).event.target);

      await render(
        <TestSlider onValueChange={handleValueChange} name="change-testing" value={3} />,
      );

      const slider = screen.getByRole('slider');

      await act(async () => {
        slider.focus();
      });
      fireEvent.change(slider, {
        target: {
          value: 4,
        },
      });

      expect(handleValueChange.mock.calls.length).toBe(1);
      const target = handleValueChange.mock.results[0]?.value;
      expect(target).toEqual({
        name: 'change-testing',
        value: 4,
      });
    });

    it.skipIf(!isJSDOM)(
      'should not rely on the global event when cloning change events',
      async () => {
        const hadGlobalEvent = Object.prototype.hasOwnProperty.call(globalThis, 'event');
        const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'event');
        const globalEventConstructor = class {
          constructor() {
            throw new Error('Should not construct global event');
          }
        };
        const fakeGlobalEvent = {
          type: 'click',
          constructor: globalEventConstructor,
        };

        Object.defineProperty(globalThis, 'event', {
          configurable: true,
          get() {
            return fakeGlobalEvent;
          },
          set() {
            // Ignore assignments from the event system to ensure we never use it.
          },
        });

        try {
          const handleValueChange = vi.fn();

          await render(
            <TestSlider onValueChange={handleValueChange} name="change-testing" value={3} />,
          );

          const slider = screen.getByRole('slider');

          await act(async () => {
            slider.focus();
          });

          expect(() => {
            fireEvent.change(slider, {
              target: {
                value: 4,
              },
            });
          }).not.toThrow();

          expect(handleValueChange).toHaveBeenCalledTimes(1);
        } finally {
          if (hadGlobalEvent && previousDescriptor) {
            Object.defineProperty(globalThis, 'event', previousDescriptor);
          } else {
            delete (globalThis as any).event;
          }
        }
      },
    );

    it.skipIf(isJSDOM)('should handle keyboard changes inside a shadow root', async () => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const shadowRoot = host.attachShadow({ mode: 'open' });
      const container = document.createElement('div');
      shadowRoot.appendChild(container);

      try {
        const handleValueChange = vi.fn();

        await render(<TestSlider onValueChange={handleValueChange} name="shadow" value={3} />, {
          container,
        });

        const slider = shadowRoot.querySelector('input[type="range"]');
        expect(slider).toBeTruthy();

        if (!slider) {
          return;
        }

        await act(async () => {
          (slider as HTMLInputElement).focus();
        });

        await act(async () => {
          slider.dispatchEvent(new KeyboardEvent('keydown', { key: ARROW_RIGHT, bubbles: true }));
        });

        expect(handleValueChange).toHaveBeenCalledTimes(1);
      } finally {
        await act(async () => {
          host.remove();
        });
      }
    });

    it.skipIf(isJSDOM)(
      'onValueCommitted is called with the same value as the latest onValueChange when pointerUp occurs at a different location than onValueChange',
      async () => {
        const handleValueChange = vi.fn();
        const handleValueCommitted = vi.fn();

        await render(
          <TestSlider
            onValueChange={handleValueChange}
            onValueCommitted={handleValueCommitted}
            defaultValue={0}
          />,
        );

        const sliderControl = screen.getByTestId('control');

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        fireEvent.pointerDown(sliderControl, {
          buttons: 1,
          clientX: 10,
        });
        fireEvent.pointerMove(sliderControl, {
          buttons: 1,
          clientX: 15,
        });
        fireEvent.pointerUp(sliderControl, {
          buttons: 1,
          clientX: 20,
        });

        expect(handleValueChange.mock.calls.length).toBe(2);
        expect(handleValueChange.mock.calls[0][0]).toBe(10);
        expect(handleValueChange.mock.calls[1][0]).toBe(15);
        expect(handleValueCommitted.mock.calls.length).toBe(1);
        expect(handleValueCommitted.mock.calls[0][0]).toBe(15);
        expect(handleValueCommitted.mock.calls[0][1].reason).toBe('drag');
      },
    );
  });

  describe('keyboard interactions', () => {
    const keyboardCases: Array<{
      direction: TextDirection;
      orientation: Orientation;
      decrementKeys: string[];
      incrementKeys: string[];
    }> = [
      {
        direction: 'ltr',
        orientation: 'horizontal',
        decrementKeys: [ARROW_LEFT, ARROW_DOWN],
        incrementKeys: [ARROW_RIGHT, ARROW_UP],
      },
      {
        direction: 'ltr',
        orientation: 'vertical',
        decrementKeys: [ARROW_LEFT, ARROW_DOWN],
        incrementKeys: [ARROW_RIGHT, ARROW_UP],
      },
      {
        direction: 'rtl',
        orientation: 'horizontal',
        decrementKeys: [ARROW_RIGHT, ARROW_DOWN],
        incrementKeys: [ARROW_LEFT, ARROW_UP],
      },
      {
        direction: 'rtl',
        orientation: 'vertical',
        decrementKeys: [ARROW_RIGHT, ARROW_DOWN],
        incrementKeys: [ARROW_LEFT, ARROW_UP],
      },
    ];

    describe.each(keyboardCases)(
      '$direction, orientation: $orientation',
      ({ direction, orientation, decrementKeys, incrementKeys }) => {
        describe.each(decrementKeys.map((key) => ({ key })))('key: $key', ({ key }) => {
          it('decrements the value', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`[${key}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(19);
            expect(input).toHaveAttribute('aria-valuenow', '19');
          });

          it('decrements the value by largeStep when Shift is pressed', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={10}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`{Shift>}{${key}}`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(10);
            expect(input).toHaveAttribute('aria-valuenow', '10');
          });

          it('stops at min when decrementing while Shift is pressed', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={10}
                    min={15}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`{Shift>}{${key}}`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(15);
            expect(input).toHaveAttribute('aria-valuenow', '15');
          });
        });

        describe.each(incrementKeys.map((key) => ({ key })))('key: $key', ({ key }) => {
          it('increments the value', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`[${key}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(21);
            expect(input).toHaveAttribute('aria-valuenow', '21');
          });

          it('rounds fractional values to the configured step', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={0.2}
                    min={0}
                    max={1}
                    step={0.1}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`[${key}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(0.3);
            expect(input).toHaveAttribute('aria-valuenow', '0.3');
          });

          it('increments the value by largeStep when Shift is pressed', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={10}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`{Shift>}{${key}}`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(30);
            expect(input).toHaveAttribute('aria-valuenow', '30');
          });

          it('stops at max when incrementing while Shift is pressed', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={10}
                    max={21}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`{Shift>}{${key}}`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(21);
            expect(input).toHaveAttribute('aria-valuenow', '21');
          });
        });

        describe('key: End', () => {
          it('sets value to max in a single value slider', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    max={77}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`[${END}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(77);
            expect(input).toHaveAttribute('aria-valuenow', '77');
          });

          it('sets value to the maximum possible value in a range slider', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root defaultValue={[20, 50]} max={77} onValueChange={handleValueChange}>
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb index={0} />
                        <Slider.Thumb index={1} />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const [input1, input2] = screen.getAllByRole('slider');

            await user.keyboard('[Tab]');
            expect(input1).toHaveFocus();

            await user.keyboard(`[${END}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual([50, 50]);
            await user.keyboard(`[${END}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);

            await user.keyboard('[Tab]');
            expect(input2).toHaveFocus();

            await user.keyboard(`[${END}]`);
            expect(handleValueChange.mock.calls.length).toBe(2);
            expect(handleValueChange.mock.calls[1][0]).toEqual([50, 77]);
          });
        });

        describe('key: Home', () => {
          it('sets value to min in a single value slider', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    min={17}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard(`[${HOME}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(17);
            expect(input).toHaveAttribute('aria-valuenow', '17');
          });

          it('sets value to the minimum possible value in a range slider', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root defaultValue={[20, 50]} min={7} onValueChange={handleValueChange}>
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb index={0} />
                        <Slider.Thumb index={1} />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const [input1, input2] = screen.getAllByRole('slider');

            await user.keyboard('[Tab]');
            await user.keyboard('[Tab]');
            expect(input2).toHaveFocus();

            await user.keyboard(`[${HOME}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual([20, 20]);
            await user.keyboard(`[${HOME}]`);
            expect(handleValueChange.mock.calls.length).toBe(1);

            await user.keyboard('{Shift>}{Tab}');
            expect(input1).toHaveFocus();

            await user.keyboard(`[${HOME}]`);
            expect(handleValueChange.mock.calls.length).toBe(2);
            expect(handleValueChange.mock.calls[1][0]).toEqual([7, 20]);
          });
        });

        describe('key: PageUp', () => {
          it('increments the value by largeStep', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={5}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard('[PageUp]');
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(25);
            expect(input).toHaveAttribute('aria-valuenow', '25');
          });

          it('preserves largeStep increments when step uses a different grid', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    step={2}
                    largeStep={5}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard('[PageUp]');
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(25);
            expect(input).toHaveAttribute('aria-valuenow', '25');
          });

          it('does not exceed max', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={5}
                    max={21}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard('[PageUp]');
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(21);
            expect(input).toHaveAttribute('aria-valuenow', '21');
          });
        });

        describe('key: PageDown', () => {
          it('decrements the value by largeStep', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={5}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard('[PageDown]');
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(15);
            expect(input).toHaveAttribute('aria-valuenow', '15');
          });

          it('does not go below min', async () => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              <div dir={direction}>
                <DirectionProvider direction={direction}>
                  <Slider.Root
                    orientation={orientation}
                    defaultValue={20}
                    largeStep={5}
                    min={17}
                    onValueChange={handleValueChange}
                  >
                    <Slider.Control>
                      <Slider.Track>
                        <Slider.Indicator />
                        <Slider.Thumb data-testid="thumb" />
                      </Slider.Track>
                    </Slider.Control>
                  </Slider.Root>
                </DirectionProvider>
              </div>,
            );

            const input = screen.getByRole('slider');

            await user.keyboard('[Tab]');
            expect(input).toHaveFocus();

            await user.keyboard('[PageDown]');
            expect(handleValueChange.mock.calls.length).toBe(1);
            expect(handleValueChange.mock.calls[0][0]).toEqual(17);
            expect(input).toHaveAttribute('aria-valuenow', '17');
          });
        });
      },
    );

    it('keypresses should correct invalid values', async () => {
      function App() {
        const [val, setVal] = React.useState(5.4698);
        return (
          <Slider.Root value={val} onValueChange={setVal} min={0} max={10} step={1}>
            <Slider.Control>
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb data-testid="thumb" />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }
      const { user } = await render(<App />);

      const input = screen.getByRole('slider');

      expect(input).toHaveAttribute('aria-valuenow', '5.4698');
      await user.keyboard('[Tab]');
      expect(input).toHaveFocus();
      await user.keyboard(`[${ARROW_RIGHT}]`);
      expect(input).toHaveAttribute('aria-valuenow', '6');
    });
  });

  describe('prop: format', () => {
    it('formats the value', async () => {
      function formatValue(v: number) {
        return new Intl.NumberFormat(undefined, USD_NUMBER_FORMAT).format(v);
      }

      await render(<TestSlider defaultValue={50} format={USD_NUMBER_FORMAT} />);

      const value = screen.getByTestId('value');
      const slider = screen.getByRole('slider');
      expect(value.textContent).toBe(formatValue(50));
      expect(slider).toHaveAttribute('aria-valuetext', formatValue(50));
    });

    it('recomputes the thumb aria text when the format option changes', async () => {
      function formatValue(v: number) {
        return new Intl.NumberFormat(undefined, USD_NUMBER_FORMAT).format(v);
      }

      const { setProps } = await render(<TestSlider defaultValue={50} />);

      const slider = screen.getByRole('slider');
      expect(slider).not.toHaveAttribute('aria-valuetext');

      await setProps({ format: USD_NUMBER_FORMAT });

      expect(slider).toHaveAttribute('aria-valuetext', formatValue(50));
    });

    it('formats range values', async () => {
      function formatValue(v: number) {
        return new Intl.NumberFormat(undefined, USD_NUMBER_FORMAT).format(v);
      }

      await render(<TestRangeSlider defaultValue={[50, 75]} format={USD_NUMBER_FORMAT} />);

      const value = screen.getByTestId('value');
      expect(value.textContent).toBe(`${formatValue(50)} – ${formatValue(75)}`);
      const [slider1, slider2] = screen.getAllByRole('slider');
      expect(slider1).toHaveAttribute('aria-valuetext', `${formatValue(50)} start range`);
      expect(slider2).toHaveAttribute('aria-valuetext', `${formatValue(75)} end range`);
    });
  });

  describe('prop: locale', () => {
    it('sets the locale when formatting a single value', async () => {
      const format: Intl.NumberFormatOptions = {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      };
      const expectedValue = new Intl.NumberFormat('de-DE', format).format(70.51);

      await render(<TestSlider value={70.51} format={format} step={0.01} locale="de-DE" />);

      expect(screen.getByTestId('value')).toHaveTextContent(expectedValue);
    });

    it('sets the locale when formatting a range value', async () => {
      const format: Intl.NumberFormatOptions = {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      };
      const expectedValue = `${new Intl.NumberFormat('de-DE', format).format(24.8)} – ${new Intl.NumberFormat('de-DE', format).format(70.51)}`;

      await render(
        <TestRangeSlider value={[24.8, 70.51]} format={format} step={0.01} locale="de-DE" />,
      );

      expect(screen.getByTestId('value')).toHaveTextContent(expectedValue);
    });
  });

  describe('Form', () => {
    it('clears external errors on change', async () => {
      const { user } = await render(
        <Form
          errors={{
            test: 'test',
          }}
        >
          <Field.Root name="test" data-testid="field">
            <TestSlider data-testid="slider" defaultValue={50} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      const slider = screen.getByRole('slider');

      expect(slider).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByTestId('error')).toHaveTextContent('test');

      await user.keyboard('[Tab]');
      expect(slider).toHaveFocus();

      await user.keyboard(`{Shift>}{ArrowRight}`);

      expect(slider).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByTestId('error')).toBe(null);
    });

    describe.skipIf(isJSDOM)('form submission', () => {
      it('should include the slider value', async () => {
        await render(
          <Form
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              expect(formData.get('slider')).toBe('25');
            }}
          >
            <Field.Root name="slider">
              <Slider.Root defaultValue={25} format={USD_NUMBER_FORMAT}>
                <Slider.Control>
                  <Slider.Thumb />
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const submit = screen.getByRole('button');
        fireEvent.click(submit);
      });

      it('should include range slider value', async () => {
        await render(
          <Form
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              expect(formData.getAll('slider')).toEqual(['25', '50']);
            }}
          >
            <Field.Root name="slider">
              <Slider.Root defaultValue={[25, 50]} format={USD_NUMBER_FORMAT}>
                <Slider.Control>
                  <Slider.Thumb />
                  <Slider.Thumb />
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const submit = screen.getByRole('button');
        fireEvent.click(submit);
      });

      it('submits clamped range slider values to onFormSubmit', async () => {
        const handleSubmit = vi.fn();

        await render(
          <Form onFormSubmit={handleSubmit}>
            <Field.Root name="slider">
              <Slider.Root defaultValue={[19, 41]} min={20} max={40}>
                <Slider.Control>
                  <Slider.Thumb />
                  <Slider.Thumb />
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const submit = screen.getByRole('button');
        fireEvent.click(submit);

        expect(handleSubmit).toHaveBeenCalledWith(
          { slider: [20, 40] },
          expect.objectContaining({ reason: 'none' }),
        );
      });

      it('submits a clamped single-thumb slider value to onFormSubmit', async () => {
        const handleSubmit = vi.fn();

        await render(
          <Form onFormSubmit={handleSubmit}>
            <Field.Root name="slider">
              <Slider.Root defaultValue={5} min={20} max={40}>
                <Slider.Control>
                  <Slider.Thumb />
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const submit = screen.getByRole('button');
        fireEvent.click(submit);

        expect(handleSubmit).toHaveBeenCalledWith(
          { slider: 20 },
          expect.objectContaining({ reason: 'none' }),
        );
      });

      it('submits to an external form when `form` is provided', async () => {
        let submitValue: FormDataEntryValue | null = null;

        await render(
          <React.Fragment>
            <form
              id="external-form"
              onSubmit={(event) => {
                event.preventDefault();
                const formData = new FormData(event.currentTarget);
                submitValue = formData.get('slider');
              }}
            >
              <button type="submit">Submit</button>
            </form>
            <Slider.Root name="slider" form="external-form" defaultValue={25}>
              <Slider.Control>
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
          </React.Fragment>,
        );

        fireEvent.click(screen.getByRole('button'));

        expect(submitValue).toBe('25');
      });
    });
  });

  describe('Field', () => {
    it('should receive disabled prop from Field.Root', async () => {
      await render(
        <Field.Root disabled>
          <Slider.Root data-testid="root">
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      const root = screen.getByTestId('root');
      expect(root).toHaveAttribute('data-disabled', '');
    });

    it('should receive name prop from Field.Root', async () => {
      await render(
        <Field.Root name="field-slider">
          <Slider.Root>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      expect(screen.getByRole('slider')).toHaveAttribute('name', 'field-slider');
    });

    it('[data-touched]', async () => {
      await render(
        <Field.Root>
          <Slider.Root data-testid="root">
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      const root = screen.getByTestId('root');
      const input = screen.getByRole('slider');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(root).toHaveAttribute('data-touched', '');
    });

    it('[data-dirty]', async () => {
      await render(
        <Field.Root>
          <Slider.Root data-testid="root">
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      const root = screen.getByTestId('root');
      const input = screen.getByRole('slider');

      expect(root).not.toHaveAttribute('data-dirty');

      fireEvent.change(input, { target: { value: 'value' } });

      expect(root).toHaveAttribute('data-dirty', '');
    });

    it('[data-dirty] with a range value', async () => {
      await render(
        <Field.Root>
          <Slider.Root data-testid="root" defaultValue={[20, 40]}>
            <Slider.Control>
              <Slider.Thumb index={0} />
              <Slider.Thumb index={1} />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      const root = screen.getByTestId('root');
      const [, input2] = screen.getAllByRole('slider');

      expect(root).not.toHaveAttribute('data-dirty');

      fireEvent.change(input2, { target: { value: '50' } });

      expect(root).toHaveAttribute('data-dirty', '');

      fireEvent.change(input2, { target: { value: '40' } });

      expect(root).not.toHaveAttribute('data-dirty');
    });

    it('[data-focused]', async () => {
      await render(
        <Field.Root>
          <Slider.Root data-testid="root">
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );

      const root = screen.getByTestId('root');
      const input = screen.getByRole('slider');

      expect(root).not.toHaveAttribute('data-focused');

      fireEvent.focus(input);

      expect(root).toHaveAttribute('data-focused', '');

      fireEvent.blur(input);

      expect(root).not.toHaveAttribute('data-focused');
    });

    describe('[data-focused] without a blur event', () => {
      function Thumbs(props: {
        firstMounted?: boolean;
        firstDisabled?: boolean;
        rangeValue?: boolean;
      }) {
        const { firstMounted = true, firstDisabled = false, rangeValue = false } = props;
        return (
          <Field.Root data-testid="root">
            <Slider.Root defaultValue={rangeValue ? [20, 40] : 20}>
              <Slider.Control>
                {firstMounted && <Slider.Thumb disabled={firstDisabled} />}
                {rangeValue && <Slider.Thumb />}
              </Slider.Control>
            </Slider.Root>
          </Field.Root>
        );
      }

      it('is removed when the focused thumb becomes disabled', async () => {
        const { setProps } = await render(<Thumbs />);

        act(() => {
          screen.getByRole('slider').focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
      });

      it('is removed when the focused thumb unmounts', async () => {
        const { setProps } = await render(<Thumbs />);

        act(() => {
          screen.getByRole('slider').focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
      });

      // A thumb's `blur` deliberately does nothing when focus moves to a sibling thumb, so a thumb
      // that once held focus must not assume it still owns the field's focused state.
      it('is kept when focus moved to a sibling before the first thumb is disabled', async () => {
        const { setProps } = await render(<Thumbs rangeValue />);

        const [first, second] = screen.getAllByRole('slider');

        act(() => {
          first.focus();
        });
        act(() => {
          second.focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');
      });

      it('is kept when a sibling thumb is disabled or unmounted', async () => {
        const { setProps } = await render(<Thumbs rangeValue />);

        act(() => {
          screen.getAllByRole('slider')[1].focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');
      });
    });

    describe('prop: validate', () => {
      it('validationMode=onSubmit', async () => {
        await render(
          <Form>
            <Field.Root validate={(val) => ((val as number) > 90 ? 'error' : null)}>
              <Slider.Root defaultValue={99} data-testid="root">
                <Slider.Control>
                  <Slider.Thumb data-testid="thumb" />
                </Slider.Control>
              </Slider.Root>
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="submit">submit</button>
          </Form>,
        );

        const root = screen.getByTestId('root');
        const thumb = screen.getByTestId('thumb');
        const input = screen.getByRole('slider');
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);

        fireEvent.change(input, { target: { value: '98' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);

        fireEvent.click(screen.getByText('submit'));
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByTestId('error')).not.toBe(null);
        expect(root).toHaveAttribute('data-invalid');
        expect(thumb).toHaveAttribute('data-invalid');

        fireEvent.change(input, { target: { value: '10' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);
        expect(root).not.toHaveAttribute('data-invalid');
        expect(input).not.toHaveAttribute('data-invalid');
        expect(root).toHaveAttribute('data-valid');
        expect(thumb).toHaveAttribute('data-valid');

        fireEvent.change(input, { target: { value: '94' } });
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByTestId('error')).not.toBe(null);

        fireEvent.change(input, { target: { value: '12' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);
      });

      it('moves focus to the range input on invalid submit', async () => {
        await render(
          <Form>
            <Field.Root validate={() => 'error'}>
              <Slider.Root defaultValue={50}>
                <Slider.Control>
                  <Slider.Thumb />
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">submit</button>
          </Form>,
        );

        const input = screen.getByRole('slider');
        expect(input).not.toHaveFocus();

        fireEvent.click(screen.getByText('submit'));

        // Slider registers the range input as the field control, so invalid
        // submits focus the native input instead of the non-focusable wrapper.
        expect(input).toHaveFocus();
      });

      it('validationMode=onBlur', async () => {
        await render(
          <Field.Root
            validationMode="onBlur"
            validate={(value) => ((value as number) > 1 ? 'error' : null)}
          >
            <Slider.Root>
              <Slider.Control>
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
            <Field.Error data-testid="error" />
          </Field.Root>,
        );

        const input = screen.getByRole('slider');
        expect(input).not.toHaveAttribute('aria-invalid');

        fireEvent.change(input, { target: { value: '2' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        fireEvent.blur(input);
        await flushMicrotasks();
        expect(input).toHaveAttribute('aria-invalid', 'true');
      });

      it('validationMode=onBlur preserves single-element array values', async () => {
        const validate = vi.fn<(value: unknown) => null>(() => null);

        await render(
          <Field.Root validationMode="onBlur" validate={validate}>
            <Slider.Root defaultValue={[25]}>
              <Slider.Control>
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );

        fireEvent.blur(screen.getByRole('slider'));
        await flushMicrotasks();

        expect(validate.mock.calls[0][0]).toEqual([25]);
      });

      it('validationMode=onChange', async () => {
        await render(
          <Field.Root
            validationMode="onChange"
            validate={(value) => (Number(value) === 1 ? 'error' : null)}
          >
            <Slider.Root defaultValue={0}>
              <Slider.Control>
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );

        const input = screen.getByRole('slider');
        expect(input).not.toHaveAttribute('aria-invalid');

        fireEvent.change(input, { target: { value: '1' } });
        await flushMicrotasks();
        expect(input).toHaveAttribute('aria-invalid', 'true');
      });

      it('validates once when changed by the user', async () => {
        const validate = vi.fn();

        const { user } = await render(
          <Field.Root validationMode="onChange" validate={validate}>
            <Slider.Root defaultValue={0}>
              <Slider.Control>
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );

        await user.keyboard('[Tab]');
        expect(screen.getByRole('slider')).toHaveFocus();

        await user.keyboard(`[${ARROW_RIGHT}]`);
        await flushMicrotasks();

        expect(validate).toHaveBeenCalledTimes(1);
        expect(validate.mock.lastCall?.[0]).toBe(1);
      });

      it('validates once with an array value for range sliders when changed by the user', async () => {
        const validate = vi.fn();

        const { user } = await render(
          <Field.Root validationMode="onChange" validate={validate}>
            <Slider.Root defaultValue={[0, 5]}>
              <Slider.Control>
                <Slider.Thumb index={0} />
                <Slider.Thumb index={1} />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );

        await user.keyboard('[Tab]');
        expect(screen.getAllByRole('slider')[0]).toHaveFocus();

        await user.keyboard(`[${ARROW_RIGHT}]`);
        await flushMicrotasks();

        expect(validate).toHaveBeenCalledTimes(1);
        expect(validate.mock.lastCall?.[0]).toEqual([1, 5]);
      });

      it('revalidates when the controlled value changes externally', async () => {
        const validateSpy = vi.fn((value: unknown) => (Number(value) === 5 ? 'error' : null));

        function App() {
          const [value, setValue] = React.useState(0);

          return (
            <React.Fragment>
              <Field.Root validationMode="onChange" validate={validateSpy} name="volume">
                <Slider.Root value={value} onValueChange={(next) => setValue(next as number)}>
                  <Slider.Control>
                    <Slider.Thumb />
                  </Slider.Control>
                </Slider.Root>
              </Field.Root>
              <button type="button" onClick={() => setValue(5)}>
                Set externally
              </button>
            </React.Fragment>
          );
        }

        await render(<App />);

        const slider = screen.getByRole('slider');
        const toggle = screen.getByText('Set externally');

        expect(slider).not.toHaveAttribute('aria-invalid');
        const initialCallCount = validateSpy.mock.calls.length;

        fireEvent.click(toggle);
        await flushMicrotasks();

        expect(validateSpy.mock.calls.length).toBe(initialCallCount + 1);
        expect(validateSpy.mock.lastCall?.[0]).toBe(5);
        expect(slider).toHaveAttribute('aria-invalid', 'true');
      });

      it('receives an array value for range sliders', async () => {
        const validateSpy = vi.fn();
        const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
        await render(
          <Form onSubmit={onSubmit}>
            <Field.Root validate={validateSpy}>
              <Slider.Root defaultValue={[5, 12]}>
                <Slider.Control>
                  <Slider.Thumb index={0} />
                  <Slider.Thumb index={1} />
                </Slider.Control>
              </Slider.Root>
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="submit">submit</button>
          </Form>,
        );

        fireEvent.click(screen.getByText('submit'));
        expect(validateSpy.mock.calls.length).toBe(1);
        expect(validateSpy.mock.calls[0][0]).toEqual([5, 12]);
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });

      it('does not call validate on change when validationMode is omitted', async () => {
        const validateSpy = vi.fn();
        await render(
          <Form>
            <Field.Root validate={validateSpy}>
              <Slider.Root defaultValue={50}>
                <Slider.Control data-testid="control">
                  <Slider.Track>
                    <Slider.Thumb aria-label="Value" />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>
            </Field.Root>
            <button type="submit">submit</button>
          </Form>,
        );

        expect(validateSpy.mock.calls.length).toBe(0);

        const sliderControl = screen.getByTestId('control');
        fireEvent.pointerDown(sliderControl, { buttons: 1, clientX: 10 });
        fireEvent.pointerUp(sliderControl, { buttons: 1, clientX: 30 });

        expect(validateSpy.mock.calls.length).toBe(0);
      });
    });

    it('Field.Label', async () => {
      await render(
        <Field.Root>
          <Slider.Root>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
          <Field.Label data-testid="label" />
        </Field.Root>,
      );

      expect(screen.getByRole('slider')).toHaveAttribute(
        'aria-labelledby',
        screen.getByTestId('label').id,
      );
    });

    it('Slider.Label', async () => {
      await render(
        <Slider.Root>
          <Slider.Label data-testid="label" />
          <Slider.Control>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByRole('slider')).toHaveAttribute(
        'aria-labelledby',
        screen.getByTestId('label').id,
      );
    });

    it('Slider.Label focuses slider on click', async () => {
      const { user } = await render(
        <Slider.Root>
          <Slider.Label data-testid="label">Volume</Slider.Label>
          <Slider.Control>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      await user.click(screen.getByTestId('label'));

      expect(screen.getByRole('slider')).toHaveFocus();
    });

    it('Slider.Label does not focus a thumb on click for range sliders', async () => {
      const { user } = await render(
        <Slider.Root defaultValue={[20, 80]}>
          <Slider.Label data-testid="label">Price range</Slider.Label>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb aria-label="Minimum price" />
              <Slider.Thumb aria-label="Maximum price" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      await user.click(screen.getByTestId('label'));

      const [minimumSlider, maximumSlider] = screen.getAllByRole('slider');
      expect(minimumSlider).not.toHaveFocus();
      expect(maximumSlider).not.toHaveFocus();
    });

    it('does not set aria-labelledby when getAriaLabel is provided', async () => {
      await render(
        <Slider.Root defaultValue={[20, 80]}>
          <Slider.Label>Price range</Slider.Label>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb getAriaLabel={() => 'Minimum price'} />
              <Slider.Thumb getAriaLabel={() => 'Maximum price'} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const [minimumSlider, maximumSlider] = screen.getAllByRole('slider');
      expect(minimumSlider).toHaveAttribute('aria-label', 'Minimum price');
      expect(maximumSlider).toHaveAttribute('aria-label', 'Maximum price');
      expect(minimumSlider).not.toHaveAttribute('aria-labelledby');
      expect(maximumSlider).not.toHaveAttribute('aria-labelledby');
    });

    it('does not set fallback aria-labelledby when no label is rendered', async () => {
      await render(
        <Slider.Root>
          <Slider.Control>
            <Slider.Thumb aria-label="Volume" />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByRole('slider')).not.toHaveAttribute('aria-labelledby');
    });

    it('updates Slider.Label linkage when root id changes', async () => {
      const { setProps } = await render(
        <Slider.Root id="first" defaultValue={30} data-testid="root">
          <Slider.Label data-testid="label">Volume</Slider.Label>
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      await setProps({ id: 'second' });

      const slider = screen.getByRole('slider');
      await waitFor(() => {
        expect(slider).toHaveAttribute('aria-labelledby', 'second-label');
      });

      const root = screen.getByTestId('root');
      expect(root).toHaveAttribute('id', 'second');
      expect(screen.getByTestId('label')).toHaveAttribute('id', 'second-label');
      expect(root).toHaveAttribute('aria-labelledby', 'second-label');
    });

    it('Field.Description', async () => {
      await render(
        <Field.Root>
          <Slider.Root data-testid="slider" aria-describedby="external-description">
            <Slider.Control />
          </Slider.Root>
          <Field.Description data-testid="description" />
        </Field.Root>,
      );

      expect(screen.getByTestId('slider')).toHaveAttribute(
        'aria-describedby',
        `external-description ${screen.getByTestId('description').id}`,
      );
    });
  });
});
