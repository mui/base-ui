import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Slider } from '@base-ui/react/slider';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { createTouches, getHorizontalSliderRect } from '../utils/test-utils';
import { script as generatedPrehydrationScript } from '../thumb/prehydrationScript.min';

describe('<Slider.Control />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<Slider.Control />, () => ({
    render: (node) => {
      return render(<Slider.Root>{node}</Slider.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  it.skipIf(isJSDOM).each([
    { name: 'default', renderControl: (parts: React.ReactNode) => ({ children: parts }) },
    {
      name: 'wrapped',
      renderControl: (parts: React.ReactNode) => ({
        children: parts,
        render: ({ children, ...props }: React.ComponentProps<'div'>) => (
          <div {...props}>
            <div>{children}</div>
          </div>
        ),
      }),
    },
    {
      name: 'track-rendered',
      renderControl: (parts: React.ReactNode) => ({ render: <Slider.Track>{parts}</Slider.Track> }),
    },
  ])(
    'positions edge thumbs in reverse DOM order before hydration with a $name control',
    async ({ renderControl }) => {
      const { container } = await renderToString(
        <Slider.Root defaultValue={[0, 100]} thumbAlignment="edge">
          <Slider.Control
            data-testid="control"
            style={{ position: 'relative', width: 100, height: 10 }}
            {...renderControl(
              <React.Fragment>
                <Slider.Indicator data-testid="indicator" style={{ position: 'absolute' }} />
                <Slider.Thumb index={1} style={{ width: 30, height: 10 }} />
                <Slider.Thumb
                  index={0}
                  style={{ width: 16, height: 10, padding: '0 2px', boxSizing: 'content-box' }}
                  render={({ children, ...props }) => (
                    <div {...props}>
                      <span>{children}</span>
                    </div>
                  )}
                />
              </React.Fragment>,
            )}
          />
        </Slider.Root>,
      );

      // The browser bundle stubs the script. Restore it before parsing so it can
      // only measure elements that precede it in the server HTML.
      // eslint-disable-next-line testing-library/no-container -- script elements have no accessible role
      const scripts = container.querySelectorAll('script');
      expect(scripts).toHaveLength(2);
      scripts.forEach((script) => {
        script.textContent = generatedPrehydrationScript;
      });
      const frame = document.createElement('iframe');
      const loaded = new Promise<void>((resolve) => {
        frame.onload = () => resolve();
      });
      frame.srcdoc = container.innerHTML;
      document.body.append(frame);
      try {
        await loaded;
        const doc = frame.contentDocument!;
        const controlElement = doc.querySelector<HTMLElement>('[data-testid="control"]')!;
        expect(controlElement.style.getPropertyValue('--base-ui-slider-start-thumb-size')).toBe(
          '20px',
        );
        const control = controlElement.getBoundingClientRect();
        const indicator = doc.querySelector('[data-testid="indicator"]')!.getBoundingClientRect();
        const start = doc.querySelector('[data-index="0"]')!.getBoundingClientRect();
        const end = doc.querySelector('[data-index="1"]')!.getBoundingClientRect();
        expect(start.left).toBeCloseTo(control.left);
        expect(end.right).toBeCloseTo(control.right);
        expect(indicator.left).toBeCloseTo(control.left + 10);
        expect(indicator.right).toBeCloseTo(control.right - 15);
      } finally {
        frame.remove();
      }
    },
  );

  it('adds no siblings to the control or the track before hydration', async () => {
    await renderToString(
      <Slider.Root data-testid="root" defaultValue={50} thumbAlignment="edge">
        <Slider.Control data-testid="control">
          <Slider.Track data-testid="track">
            <Slider.Thumb index={0} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    expect(control.querySelector('script')).not.toBe(null);
    expect(Array.from(screen.getByTestId('root').children)).toEqual([control]);
    expect(Array.from(control.children)).toEqual([screen.getByTestId('track')]);
  });

  it.skipIf(isJSDOM)(
    'keeps the value when an edge thumb is pressed without horizontal movement on a fractional width',
    async () => {
      const onValueChange = vi.fn();
      await render(
        <Slider.Root
          defaultValue={0}
          max={3600}
          onValueChange={onValueChange}
          thumbAlignment="edge"
          style={{ width: 200.5 }}
        >
          <Slider.Control>
            <Slider.Track style={{ position: 'relative', height: 10 }}>
              <Slider.Thumb data-testid="thumb" style={{ width: 40, height: 20 }} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      const rect = thumb.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height / 2;
      fireEvent.pointerDown(thumb, { button: 0, buttons: 1, clientX, clientY });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX, clientY: clientY + 1 });
      expect(onValueChange).toHaveBeenCalledTimes(0);

      fireEvent.pointerMove(document.body, { buttons: 1, clientX: clientX + 50, clientY });
      expect(onValueChange).toHaveBeenCalled();
      fireEvent.pointerUp(document.body, { clientX: clientX + 50, clientY });
    },
  );

  it('does not apply a tabIndex by default', async () => {
    await render(
      <Slider.Root defaultValue={50}>
        <Slider.Control data-testid="control">
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );

    expect(screen.getByTestId('control')).not.toHaveAttribute('tabindex');
  });

  it('throws a descriptive error when rendered outside <Slider.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Slider.Control />)).rejects.toThrow(
        'SliderRootContext is missing. Slider parts must be placed within <Slider.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('moves the first of several thumbs stacked at the maximum', async () => {
    const onValueChange = vi.fn();

    await render(
      <Slider.Root defaultValue={[100, 100, 100]} onValueChange={onValueChange}>
        <Slider.Control data-testid="control">
          <Slider.Thumb index={0} data-testid="thumb-0" />
          <Slider.Thumb index={1} data-testid="thumb-1" />
          <Slider.Thumb index={2} data-testid="thumb-2" />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    const lastThumb = screen.getByTestId('thumb-2');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    vi.spyOn(lastThumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(90, 0, 20, 10));

    fireEvent.pointerDown(lastThumb, { buttons: 1, clientX: 100 });
    fireEvent.pointerMove(document.body, { buttons: 1, clientX: 50 });

    expect(onValueChange).toHaveBeenLastCalledWith(
      [50, 100, 100],
      expect.objectContaining({ activeThumbIndex: 0, reason: 'drag' }),
    );
  });

  it('clears the grabbed offset when swapping to a thumb that is not rendered', async () => {
    const onValueChange = vi.fn();

    await render(
      <Slider.Root
        defaultValue={[20, 40]}
        thumbCollisionBehavior="swap"
        onValueChange={onValueChange}
      >
        <Slider.Control data-testid="control">
          <Slider.Thumb index={0} data-testid="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    const thumb = screen.getByTestId('thumb');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 0, 20, 10));

    fireEvent.pointerDown(thumb, { buttons: 1, clientX: 30 });
    fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
    fireEvent.pointerMove(document.body, { buttons: 1, clientX: 80 });

    expect(onValueChange).toHaveBeenLastCalledWith(
      [40, 80],
      expect.objectContaining({ activeThumbIndex: 1, reason: 'drag' }),
    );
  });

  it('ignores a drag when collision behavior cannot satisfy the minimum distance', async () => {
    const onValueChange = vi.fn();

    await render(
      <Slider.Root
        value={[20, 40]}
        thumbCollisionBehavior="none"
        minStepsBetweenValues={50}
        onValueChange={onValueChange}
      >
        <Slider.Control data-testid="control">
          <Slider.Thumb index={0} data-testid="thumb" />
          <Slider.Thumb index={1} />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    const thumb = screen.getByTestId('thumb');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 0, 20, 10));

    fireEvent.pointerDown(thumb, { button: 0, buttons: 1, clientX: 20 });
    fireEvent.pointerMove(document.body, { buttons: 1, clientX: 80 });

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: 'horizontal',
      orientation: 'horizontal' as const,
      controlRect: new DOMRect(0, 0, 100, 10),
      thumbRect: new DOMRect(40, 0, 20, 10),
      pointer: { clientX: 10, clientY: 5 },
    },
    {
      name: 'vertical',
      orientation: 'vertical' as const,
      controlRect: new DOMRect(0, 0, 10, 100),
      thumbRect: new DOMRect(0, 40, 10, 20),
      pointer: { clientX: 5, clientY: 90 },
    },
  ])(
    'accounts for the thumb size when pressing an inset $name control',
    async ({ orientation, controlRect, thumbRect, pointer }) => {
      const onValueChange = vi.fn();

      await render(
        <Slider.Root
          defaultValue={50}
          orientation={orientation}
          thumbAlignment="edge"
          onValueChange={onValueChange}
        >
          <Slider.Control
            data-testid="control"
            style={{ width: controlRect.width, height: controlRect.height }}
          >
            <Slider.Thumb
              data-testid="thumb"
              style={{ width: thumbRect.width, height: thumbRect.height }}
            />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockReturnValue(controlRect);
      const thumb = screen.getByTestId('thumb');
      vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(thumbRect);

      fireEvent.pointerDown(control, { button: 0, buttons: 1, ...pointer });

      expect(onValueChange).toHaveBeenCalledWith(
        0,
        expect.objectContaining({ activeThumbIndex: 0, reason: 'track-press' }),
      );
    },
  );

  it('preserves single-element array values on track press', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    await render(
      <Slider.Root
        defaultValue={[25]}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <Slider.Control data-testid="control">
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    Object.defineProperties(control, {
      setPointerCapture: { configurable: true, value: vi.fn() },
      hasPointerCapture: { configurable: true, value: () => false },
    });

    fireEvent.pointerDown(control, { button: 0, buttons: 1, clientX: 50 });
    fireEvent.pointerUp(document.body, { buttons: 0, clientX: 50 });

    expect(onValueChange.mock.calls[0][0]).toEqual([50]);
    expect(onValueCommitted.mock.calls[0][0]).toEqual([50]);
  });

  it('releases pointer capture when the interaction ends', async () => {
    await render(
      <Slider.Root defaultValue={20}>
        <Slider.Control data-testid="control">
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    const releasePointerCapture = vi.fn();
    Object.defineProperties(control, {
      setPointerCapture: { configurable: true, value: vi.fn() },
      hasPointerCapture: { configurable: true, value: () => true },
      releasePointerCapture: { configurable: true, value: releasePointerCapture },
    });

    fireEvent.pointerDown(control, {
      pointerId: 7,
      pointerType: 'mouse',
      button: 0,
      buttons: 1,
      clientX: 40,
    });
    fireEvent.pointerUp(document.body, {
      pointerId: 7,
      pointerType: 'mouse',
      buttons: 0,
      clientX: 40,
    });

    expect(releasePointerCapture).toHaveBeenCalledWith(7);
  });

  it('degrades safely when a custom render function drops the control ref', async () => {
    const onValueChange = vi.fn();
    const { unmount } = await render(
      <Slider.Root defaultValue={20} onValueChange={onValueChange}>
        <Slider.Control data-testid="control" render={(props) => <div {...props} ref={null} />}>
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );

    fireEvent.pointerDown(screen.getByTestId('control'), {
      button: 0,
      buttons: 1,
      clientX: 80,
    });
    expect(onValueChange).not.toHaveBeenCalled();

    unmount();
  });

  it.skipIf(isJSDOM)('handles touch interactions that originate on a text node', async () => {
    const onValueChange = vi.fn();

    await render(
      <Slider.Root defaultValue={20} onValueChange={onValueChange}>
        <Slider.Control data-testid="control">
          <span data-testid="track-text">Track</span>
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    const textNode = screen.getByTestId('track-text').firstChild!;

    fireTouch(textNode, 'touchstart', createTouch(textNode, 60, 0));

    expect(onValueChange).toHaveBeenCalledWith(
      60,
      expect.objectContaining({ activeThumbIndex: 0, reason: 'track-press' }),
    );
  });

  it.skipIf(isJSDOM)('ignores touch interactions when no thumbs are composed', async () => {
    const onValueChange = vi.fn();

      await render(
        <Slider.Root defaultValue={20} thumbAlignment="edge" onValueChange={onValueChange}>
          <Slider.Control data-testid="control" />
        </Slider.Root>,
      );

    const control = screen.getByTestId('control');
    fireTouch(control, 'touchstart', createTouch(control, 60, 0));
    fireTouch(document.body, 'touchmove', createTouch(control, 80, 0));

    expect(onValueChange).not.toHaveBeenCalled();
  });

  describe('cancelled gestures', () => {
    async function renderCancelTestSlider() {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function TestSlider({ disabled = false }) {
        return (
          <React.Fragment>
            <Slider.Root
              disabled={disabled}
              defaultValue={20}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control data-testid="control">
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
            <div data-testid="elsewhere" />
          </React.Fragment>
        );
      }

      const { setProps } = await render(<TestSlider />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      Object.defineProperties(control, {
        setPointerCapture: { configurable: true, value: vi.fn() },
        hasPointerCapture: { configurable: true, value: () => false },
        releasePointerCapture: { configurable: true, value: vi.fn() },
      });

      return {
        control,
        elsewhere: screen.getByTestId('elsewhere'),
        onValueChange,
        onValueCommitted,
        setProps,
      };
    }

    it.skipIf(isJSDOM).each(['touchend', 'touchcancel'] as const)(
      'ignores %s from another finger during a touch drag',
      async (eventName) => {
        const { control, elsewhere, onValueChange, onValueCommitted } =
          await renderCancelTestSlider();
        const pointer = { pointerId: 1, pointerType: 'touch' };
        const firstTouch = createTouch(control, 40, 0);
        const secondTouch = createTouch(elsewhere, 90, 0, 2);

        fireEvent.pointerDown(control, { ...pointer, button: 0, buttons: 1, clientX: 40 });
        fireTouch(control, 'touchstart', firstTouch);
        const dragging = createTouch(control, 70, 0);
        fireTouch(document.body, 'touchmove', dragging);
        fireTouch(elsewhere, 'touchstart', {
          changedTouches: [secondTouch],
          touches: [dragging, secondTouch],
        });
        fireTouch(elsewhere, eventName, { changedTouches: [secondTouch], touches: [dragging] });

        expect(onValueCommitted).not.toHaveBeenCalled();
        expect(control).toHaveAttribute('data-dragging', '');

        const lastTouch = createTouch(control, 80, 0);
        fireTouch(document.body, 'touchmove', lastTouch);
        expect(onValueChange.mock.calls.at(-1)?.[0]).toBe(80);

        fireTouch(document.body, 'touchcancel', lastTouch);
        expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith(
          80,
          expect.objectContaining({ reason: 'drag' }),
        );
        expect(control).not.toHaveAttribute('data-dragging');
      },
    );

    it.skipIf(isJSDOM).each(['mouse', 'pen'])(
      'ends a cancelled %s drag after disabling and re-enabling during a touch drag',
      async (pointerType) => {
        const { control, elsewhere, onValueChange, onValueCommitted, setProps } =
          await renderCancelTestSlider();

        fireEvent.pointerDown(control, {
          pointerId: 1,
          pointerType: 'touch',
          button: 0,
          buttons: 1,
          clientX: 40,
        });
        const touch = createTouch(control, 40, 0);
        fireTouch(control, 'touchstart', touch);
        await setProps({ disabled: true });
        fireTouch(document.body, 'touchcancel', touch);
        await setProps({ disabled: false });

        const pointer = { pointerId: 7, pointerType };
        fireEvent.pointerDown(control, { ...pointer, button: 0, buttons: 1, clientX: 50 });
        fireEvent.pointerMove(document.body, { ...pointer, buttons: 1, clientX: 70 });
        fireEvent.pointerCancel(document.body, pointer);

        expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith(
          70,
          expect.objectContaining({ reason: 'drag' }),
        );
        expect(control).not.toHaveAttribute('data-dragging');

        onValueChange.mockClear();
        fireEvent.pointerMove(elsewhere, { ...pointer, buttons: 1, clientX: 90 });
        fireEvent.pointerUp(elsewhere, { ...pointer, buttons: 0, clientX: 90 });
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted).toHaveBeenCalledTimes(1);
      },
    );

    it.each(['mouse', 'pen'])(
      'commits and ends a %s drag on pointercancel',
      async (pointerType) => {
        const { control, elsewhere, onValueChange, onValueCommitted } =
          await renderCancelTestSlider();
        const pointer = { pointerId: 7, pointerType };

        fireEvent.pointerDown(control, { ...pointer, button: 0, buttons: 1, clientX: 40 });
        fireEvent.pointerMove(document.body, { ...pointer, buttons: 1, clientX: 70 });
        expect(control).toHaveAttribute('data-dragging', '');

        fireEvent.pointerCancel(document.body, pointer);

        expect(onValueCommitted.mock.calls.length).toBe(1);
        expect(onValueCommitted.mock.calls[0][0]).toBe(70);
        expect(control).not.toHaveAttribute('data-dragging');

        onValueChange.mockClear();
        fireEvent.pointerDown(elsewhere, { ...pointer, button: 0, buttons: 1, clientX: 90 });
        fireEvent.pointerMove(elsewhere, { ...pointer, buttons: 1, clientX: 90 });
        fireEvent.pointerUp(elsewhere, { ...pointer, buttons: 0, clientX: 90 });

        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted.mock.calls.length).toBe(1);
      },
    );

    it.skipIf(isJSDOM)(
      'keeps a touch drag going after pointercancel and commits and ends it on touchcancel',
      async () => {
        const { control, elsewhere, onValueChange, onValueCommitted } =
          await renderCancelTestSlider();
        const pointer = { pointerId: 1, pointerType: 'touch' };

        fireEvent.pointerDown(control, { ...pointer, button: 0, buttons: 1, clientX: 40 });
        fireTouch(control, 'touchstart', createTouch(control, 40, 0));
        // Without `touch-action: none`, the browser cancels the pointer once it starts panning.
        fireEvent.pointerCancel(document.body, pointer);
        fireTouch(document.body, 'touchmove', createTouch(control, 70, 0));

        expect(onValueChange.mock.calls.at(-1)?.[0]).toBe(70);

        fireTouch(document.body, 'touchcancel', createTouch(control, 70, 0));

        expect(onValueCommitted.mock.calls.length).toBe(1);
        expect(onValueCommitted.mock.calls[0][0]).toBe(70);
        expect(control).not.toHaveAttribute('data-dragging');

        onValueChange.mockClear();
        const touch = createTouch(elsewhere, 90, 0, 2);
        fireEvent.pointerDown(elsewhere, { pointerId: 2, pointerType: 'touch', buttons: 1 });
        fireTouch(elsewhere, 'touchstart', touch);
        fireTouch(document.body, 'touchmove', touch);
        fireEvent.pointerUp(elsewhere, { pointerId: 2, pointerType: 'touch', buttons: 0 });
        fireTouch(document.body, 'touchend', touch);

        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueCommitted.mock.calls.length).toBe(1);
      },
    );
  });

  it.skipIf(isJSDOM)(
    'does not resurrect a removed thumb value when the range shrinks mid-drag',
    async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number[]>([10, 20, 30]);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setValue([10, 20])}>
              shrink
            </button>
            <Slider.Root
              value={value}
              min={0}
              max={100}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control data-testid="control">
                {value.map((_, index) => (
                  <Slider.Thumb key={index} index={index} data-testid={`thumb-${index}`} />
                ))}
              </Slider.Control>
            </Slider.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      // Press the last thumb so the pressed index points at index 2.
      fireEvent.pointerDown(screen.getByTestId('thumb-2'), { buttons: 1, clientX: 30 });

      // Cache a committed drag value before the range shrinks.
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 50 });
      expect(onValueChange).toHaveBeenCalledWith(
        [10, 20, 100],
        expect.objectContaining({ reason: 'drag' }),
      );

      // Shrink the value array while the pointer is still down, removing index 2.
      // `fireEvent.click` avoids dispatching a `pointerup` that would end the drag.
      fireEvent.click(screen.getByRole('button', { name: 'shrink' }));
      await waitFor(() => {
        expect(screen.getAllByRole('slider')).toHaveLength(2);
      });

      onValueChange.mockClear();
      onValueCommitted.mockClear();

      // A subsequent move must not write past the end of the shrunken array.
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 50 });
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 50 });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    },
  );

  // Requires layout: the range drag relies on real thumb measurements.
  it.skipIf(isJSDOM)(
    'does not commit a stale value when the range shrinks mid-drag and the pressed thumb stays valid',
    async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number[]>([10, 20, 30]);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setValue([10, 20])}>
              shrink
            </button>
            <Slider.Root
              value={value}
              min={0}
              max={100}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control data-testid="control">
                {value.map((_, index) => (
                  <Slider.Thumb key={index} index={index} data-testid={`thumb-${index}`} />
                ))}
              </Slider.Control>
            </Slider.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      // Press the middle thumb so the pressed index (1) stays in range after the shrink.
      fireEvent.pointerDown(screen.getByTestId('thumb-1'), { buttons: 1, clientX: 20 });

      // Cache a 3-element drag value before the range shrinks.
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });
      expect(onValueChange).toHaveBeenCalled();
      expect(onValueChange.mock.calls.at(-1)?.[0]).toHaveLength(3);

      // Shrink the value array while the pointer is still down. Index 1 is still valid,
      // so the pressed-index guard alone would not invalidate the cached 3-element array.
      fireEvent.click(screen.getByRole('button', { name: 'shrink' }));
      await waitFor(() => {
        expect(screen.getAllByRole('slider')).toHaveLength(2);
      });

      onValueChange.mockClear();
      onValueCommitted.mockClear();

      // Releasing without a reconciling move must not commit the now-mismatched array.
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 40 });

      expect(onValueCommitted).not.toHaveBeenCalled();
    },
  );

  // Requires layout: the range drag relies on real thumb measurements.
  it.skipIf(isJSDOM)(
    'clears cached interaction state when the controlled range grows mid-drag',
    async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number[]>([10, 20]);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setValue([10, 20, 30])}>
              grow
            </button>
            <Slider.Root
              value={value}
              min={0}
              max={100}
              onValueChange={(nextValue, details) => {
                onValueChange(nextValue, details);
                setValue(nextValue as number[]);
              }}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control data-testid="control">
                {value.map((_, index) => (
                  <Slider.Thumb key={index} index={index} data-testid={`thumb-${index}`} />
                ))}
              </Slider.Control>
            </Slider.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(screen.getByTestId('thumb-1'), { buttons: 1, clientX: 20 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });
      fireEvent.click(screen.getByRole('button', { name: 'grow' }));
      await waitFor(() => {
        expect(screen.getAllByRole('slider')).toHaveLength(3);
      });

      onValueChange.mockClear();
      onValueCommitted.mockClear();
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 40 });

      expect(onValueCommitted).not.toHaveBeenCalled();

      fireEvent.pointerDown(screen.getByTestId('thumb-2'), { buttons: 1, clientX: 30 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 80 });
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 80 });

      const nextValue = onValueChange.mock.lastCall?.[0];
      expect(nextValue).toEqual([10, 20, 100]);
      expect(onValueCommitted).toHaveBeenCalledWith(
        nextValue,
        expect.objectContaining({ reason: 'drag' }),
      );
    },
  );

  describe('press lifecycle', () => {
    it('moves the closest thumb on a track press after a press was abandoned by disabling the slider', async () => {
      const onValueCommitted = vi.fn();

      function TestSlider({ disabled = false }) {
        return (
          <Slider.Root
            disabled={disabled}
            defaultValue={[30, 80]}
            onValueCommitted={onValueCommitted}
          >
            <Slider.Control data-testid="control">
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} data-testid="thumb-1" />
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<TestSlider />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      Object.defineProperties(control, {
        setPointerCapture: { configurable: true, value: vi.fn() },
        hasPointerCapture: { configurable: true, value: () => false },
        releasePointerCapture: { configurable: true, value: vi.fn() },
      });
      vi.spyOn(screen.getByTestId('thumb-0'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(20, 0, 20, 10),
      );
      vi.spyOn(screen.getByTestId('thumb-1'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(70, 0, 20, 10),
      );

      fireEvent.pointerDown(screen.getByTestId('thumb-0'), { button: 0, buttons: 1, clientX: 30 });
      await setProps({ disabled: true });
      await setProps({ disabled: false });

      fireEvent.pointerDown(control, { button: 0, buttons: 1, clientX: 70 });
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 70 });

      expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith(
        [30, 70],
        expect.objectContaining({ reason: 'track-press' }),
      );
    });

    it('stops tracking a press when the slider unmounts mid-press', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      const { unmount } = await render(
        <Slider.Root
          defaultValue={20}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control data-testid="control">
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

      fireEvent.pointerDown(control, { button: 0, buttons: 1, clientX: 40 });
      expect(onValueChange).toHaveBeenCalledWith(40, expect.anything());

      onValueChange.mockClear();
      unmount();

      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 70 });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it.skipIf(isJSDOM)(
      'applies and commits a touch drag once per event in Strict Mode',
      async () => {
        const onValueChange = vi.fn();
        const onValueCommitted = vi.fn();

        await render(
          <React.StrictMode>
            <Slider.Root
              defaultValue={20}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            >
              <Slider.Control data-testid="control">
                <Slider.Thumb />
              </Slider.Control>
            </Slider.Root>
          </React.StrictMode>,
        );

        const control = screen.getByTestId('control');
        vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);

        fireTouch(control, 'touchstart', createTouch(control, 40, 0));
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
          40,
          expect.objectContaining({ reason: 'track-press' }),
        );

        const lastTouch = createTouch(control, 60, 0);
        fireTouch(document.body, 'touchmove', lastTouch);
        fireTouch(document.body, 'touchend', lastTouch);

        expect(onValueChange).toHaveBeenCalledTimes(2);
        expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith(
          60,
          expect.objectContaining({ reason: 'drag' }),
        );
      },
    );

    it('keeps the value and the grabbed offset when a nested element inside a thumb is pressed', async () => {
      const onValueChange = vi.fn();

      await render(
        <Slider.Root defaultValue={30} onValueChange={onValueChange}>
          <Slider.Control data-testid="control">
            <Slider.Thumb data-testid="thumb">
              <span data-testid="thumb-content" />
            </Slider.Thumb>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(screen.getByTestId('thumb'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(20, 0, 20, 10),
      );

      fireEvent.pointerDown(screen.getByTestId('thumb-content'), {
        button: 0,
        buttons: 1,
        clientX: 33,
      });
      expect(onValueChange).not.toHaveBeenCalled();

      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 43 });
      expect(onValueChange).toHaveBeenLastCalledWith(
        40,
        expect.objectContaining({ reason: 'drag' }),
      );
    });

    it('resolves a push drag against values a controlled parent rewrites mid-drag', async () => {
      const onValueChange = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number[]>([20, 50]);
        return (
          <Slider.Root
            value={value}
            onValueChange={(nextValue, details) => {
              onValueChange(nextValue, details);
              const [lower, upper] = nextValue as number[];
              setValue([Math.min(lower, 60), Math.min(upper, 60)]);
            }}
          >
            <Slider.Control data-testid="control">
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} data-testid="thumb-1" />
            </Slider.Control>
          </Slider.Root>
        );
      }

      await render(<App />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(screen.getByTestId('thumb-0'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(10, 0, 20, 10),
      );
      vi.spyOn(screen.getByTestId('thumb-1'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(40, 0, 20, 10),
      );

      fireEvent.pointerDown(screen.getByTestId('thumb-0'), { button: 0, buttons: 1, clientX: 20 });
      [40, 55, 70, 65, 45].forEach((clientX) => {
        fireEvent.pointerMove(document.body, { buttons: 1, clientX });
      });

      expect(onValueChange.mock.calls.map(([nextValue]) => nextValue)).toEqual([
        [40, 50],
        [55, 55],
        [70, 70],
        [65, 65],
        [45, 60],
      ]);
    });

    it('resolves a push drag against the rendered values after a controlled parent rejects a change without replacing its array', async () => {
      const onValueChange = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number[]>([20, 50]);
        const [, setRejectedCount] = React.useState(0);
        return (
          <Slider.Root
            value={value}
            onValueChange={(nextValue, details) => {
              onValueChange(nextValue, details);
              if ((nextValue as number[])[1] > 60) {
                setRejectedCount((count) => count + 1);
              } else {
                setValue(nextValue as number[]);
              }
            }}
          >
            <Slider.Control data-testid="control">
              <Slider.Thumb index={0} data-testid="thumb-0" />
              <Slider.Thumb index={1} data-testid="thumb-1" />
            </Slider.Control>
          </Slider.Root>
        );
      }

      await render(<App />);

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(screen.getByTestId('thumb-0'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(10, 0, 20, 10),
      );

      fireEvent.pointerDown(screen.getByTestId('thumb-0'), { button: 0, buttons: 1, clientX: 20 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
      expect(onValueChange).toHaveBeenLastCalledWith([70, 70], expect.anything());

      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 45 });
      expect(onValueChange).toHaveBeenLastCalledWith([45, 50], expect.anything());
    });

    it('resolves a push drag against the applied values when two moves happen before a render', async () => {
      const onValueChange = vi.fn();

      await render(
        <Slider.Root defaultValue={[20, 50]} onValueChange={onValueChange}>
          <Slider.Control data-testid="control">
            <Slider.Thumb index={0} data-testid="thumb-0" />
            <Slider.Thumb index={1} data-testid="thumb-1" />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(screen.getByTestId('thumb-0'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(10, 0, 20, 10),
      );

      fireEvent.pointerDown(screen.getByTestId('thumb-0'), { button: 0, buttons: 1, clientX: 20 });
      // Both moves share one `act` scope, so nothing renders between them.
      // eslint-disable-next-line testing-library/no-unnecessary-act
      await act(async () => {
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: 45 });
      });

      expect(onValueChange.mock.calls.map(([nextValue]) => nextValue)).toEqual([
        [70, 70],
        [45, 70],
      ]);
    });

    it('moves the value named by the `index` prop when thumbs are rendered out of order', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      await render(
        <Slider.Root
          defaultValue={[20, 80]}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control data-testid="control">
            <Slider.Thumb index={1} data-testid="thumb-1" />
            <Slider.Thumb index={0} data-testid="thumb-0" />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(screen.getByTestId('thumb-1'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(70, 0, 20, 10),
      );
      Object.defineProperties(control, {
        setPointerCapture: { configurable: true, value: vi.fn() },
        hasPointerCapture: { configurable: true, value: () => false },
        releasePointerCapture: { configurable: true, value: vi.fn() },
      });

      fireEvent.pointerDown(screen.getByTestId('thumb-1'), { button: 0, buttons: 1, clientX: 80 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
      expect(onValueChange).toHaveBeenLastCalledWith(
        [20, 70],
        expect.objectContaining({ activeThumbIndex: 1 }),
      );

      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 70 });
      expect(onValueCommitted).toHaveBeenLastCalledWith([20, 70], expect.anything());
    });

    it('commits a released drag with the pointer reason after a key press during the drag', async () => {
      const onValueCommitted = vi.fn();

      await render(
        <Slider.Root defaultValue={20} onValueCommitted={onValueCommitted}>
          <Slider.Control data-testid="control">
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      Object.defineProperties(control, {
        setPointerCapture: { configurable: true, value: vi.fn() },
        hasPointerCapture: { configurable: true, value: () => false },
        releasePointerCapture: { configurable: true, value: vi.fn() },
      });

      fireEvent.pointerDown(control, { button: 0, buttons: 1, clientX: 30 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });
      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });
      fireEvent.keyDown(slider, { key: 'ArrowRight' });

      expect(onValueCommitted).toHaveBeenLastCalledWith(
        41,
        expect.objectContaining({ reason: 'keyboard' }),
      );

      fireEvent.pointerUp(document.body, { buttons: 0, clientX: 40 });

      expect(onValueCommitted).toHaveBeenCalledTimes(2);
      expect(onValueCommitted).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ reason: 'drag' }),
      );
    });
  });
});
