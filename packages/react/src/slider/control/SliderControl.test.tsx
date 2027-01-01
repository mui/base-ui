import { expect, vi, describe, it, onTestFinished } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Slider } from '@base-ui/react/slider';
import {
  fireTouch,
  createRenderer,
  describeConformance,
  isJSDOM,
  waitForResizeObserver,
} from '#test-utils';
import { createTouch, getHorizontalSliderRect } from '../utils/test-utils';
import { script as generatedPrehydrationScript } from '../thumb/prehydrationScript.min';

describe('<Slider.Control />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<Slider.Control />, () => ({
    render: (node) => {
      return render(<Slider.Root>{node}</Slider.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  async function parseSlider(container: HTMLElement) {
    // The browser bundle stubs the script. Restore it so each script only sees
    // the thumbs the HTML parser has already reached.
    const scripts = container.querySelectorAll('script');
    scripts.forEach((script) => {
      script.textContent = generatedPrehydrationScript;
    });
    const frame = document.createElement('iframe');
    onTestFinished(() => frame.remove());
    const loaded = new Promise<void>((resolve) => {
      frame.onload = () => resolve();
    });
    frame.srcdoc = container.innerHTML;
    document.body.append(frame);
    await loaded;
    // Hydrate the same elements the script positioned.
    container.replaceChildren(...Array.from(frame.contentDocument!.body.childNodes));
    return scripts.length;
  }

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
    'positions edge thumbs in reverse DOM order before and after hydration with a $name control',
    async ({ renderControl }) => {
      const { container, hydrate } = await renderToString(
        <Slider.Root defaultValue={[0, 100]} thumbAlignment="edge">
          <Slider.Control
            data-testid="control"
            style={{ position: 'relative', width: 100, height: 10 }}
            {...renderControl(
              <React.Fragment>
                <Slider.Indicator data-testid="indicator" style={{ position: 'absolute' }} />
                <Slider.Thumb data-testid="end" index={1} style={{ width: 30, height: 10 }} />
                <Slider.Thumb
                  data-testid="start"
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

      // Before the first thumb script runs, a streamed indicator must not paint at full width.
      expect(getComputedStyle(screen.getByTestId('indicator')).visibility).toBe('hidden');
      expect(await parseSlider(container)).toBe(2);
      const controlElement = screen.getByTestId('control');
      expect(controlElement.style.getPropertyValue('--base-ui-slider-thumb-size-0')).toBe('20px');
      const control = controlElement.getBoundingClientRect();
      const indicatorElement = screen.getByTestId('indicator');
      expect(indicatorElement).toBeVisible();
      const indicator = indicatorElement.getBoundingClientRect();
      const start = screen.getByTestId('start').getBoundingClientRect();
      const end = screen.getByTestId('end').getBoundingClientRect();
      expect(start.left).toBeCloseTo(control.left);
      expect(end.right).toBeCloseTo(control.right);
      expect(indicator.left).toBeCloseTo(control.left + 10);
      expect(indicator.right).toBeCloseTo(control.right - 15);

      // Hydration must accept the sizes the script wrote without a mismatch error.
      await hydrate();
      expect(screen.getByTestId('start').getBoundingClientRect().left).toBeCloseTo(control.left);
      expect(screen.getByTestId('end').getBoundingClientRect().right).toBeCloseTo(control.right);
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'a thumb is missing', missing: true },
    { name: 'the thumbs have no indices', missing: false },
  ])('hides the range until hydration when $name', async ({ missing }) => {
    const { container, hydrate } = await renderToString(
      <Slider.Root defaultValue={[20, 80]} thumbAlignment="edge">
        <Slider.Control style={{ width: 200 }}>
          <Slider.Indicator data-testid="indicator" />
          <Slider.Thumb data-testid="thumb" index={missing ? 0 : undefined} style={{ width: 20 }} />
          {!missing && <Slider.Thumb style={{ width: 30 }} />}
        </Slider.Control>
      </Slider.Root>,
    );

    expect(await parseSlider(container)).toBe(missing ? 1 : 2);
    const indicator = screen.getByTestId('indicator');
    const thumb = screen.getByTestId('thumb');
    expect(getComputedStyle(indicator).visibility).toBe('hidden');
    expect(getComputedStyle(thumb).visibility).toBe('hidden');

    await hydrate();
    expect(indicator).toBeVisible();
    expect(thumb).toBeVisible();
  });

  it.skipIf(isJSDOM)('positions a vertical edge thumb before hydration', async () => {
    const { container } = await renderToString(
      <Slider.Root defaultValue={0} orientation="vertical" thumbAlignment="edge">
        <Slider.Control
          data-testid="control"
          style={{ position: 'relative', width: 10, height: 200 }}
        >
          <Slider.Thumb
            data-testid="thumb"
            style={{ width: 10, height: 40, paddingBlock: 3, boxSizing: 'content-box' }}
          />
        </Slider.Control>
      </Slider.Root>,
    );

    await parseSlider(container);
    const thumb = screen.getByTestId('thumb');
    expect(thumb).toBeVisible();
    expect(thumb.getBoundingClientRect().bottom).toBeCloseTo(
      screen.getByTestId('control').getBoundingClientRect().bottom,
    );
  });

  it.skipIf(isJSDOM)('hides a thumb parsed without a layout until hydration', async () => {
    const { container, hydrate } = await renderToString(
      <Slider.Root defaultValue={0} thumbAlignment="edge">
        <Slider.Control data-testid="control" style={{ position: 'relative', width: 200 }}>
          <Slider.Thumb data-testid="thumb" style={{ width: '25%', height: 10 }} />
        </Slider.Control>
      </Slider.Root>,
    );

    // React streams late Suspense content into a hidden element, then reveals it.
    const root = screen.getByTestId('control').parentElement!;
    root.hidden = true;
    await parseSlider(container);
    screen.getByTestId('control').parentElement!.hidden = false;
    const thumb = screen.getByTestId('thumb');
    expect(getComputedStyle(thumb).visibility).toBe('hidden');

    await hydrate();
    expect(thumb).toBeVisible();
    expect(thumb.getBoundingClientRect().left).toBeCloseTo(
      screen.getByTestId('control').getBoundingClientRect().left,
    );
  });

  it.skipIf(isJSDOM)('only insets the indicator while the thumb has a layout box', async () => {
    const { container, hydrate } = await renderToString(
      <Slider.Root defaultValue={100} thumbAlignment="edge">
        <Slider.Control style={{ width: 200 }}>
          <Slider.Track style={{ height: 10 }}>
            <Slider.Indicator data-testid="indicator" />
            <Slider.Thumb data-testid="thumb" style={{ display: 'none', width: 20, height: 10 }} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>,
    );

    await parseSlider(container);
    const indicator = screen.getByTestId('indicator');
    expect(indicator).toBeVisible();
    expect(indicator.getBoundingClientRect().width).toBeCloseTo(200);

    await hydrate();
    expect(indicator.getBoundingClientRect().width).toBeCloseTo(200);

    const thumb = screen.getByTestId('thumb');
    thumb.style.display = 'block';
    await waitForResizeObserver();
    expect(indicator.getBoundingClientRect().width).toBeCloseTo(190);

    thumb.style.display = 'none';
    await waitForResizeObserver();
    expect(indicator.getBoundingClientRect().width).toBeCloseTo(200);
  });

  it.skipIf(isJSDOM)(
    'uses the full track for presses when a thumb ancestor has display none',
    async () => {
      await render(
        <Slider.Root defaultValue={100} thumbAlignment="edge">
          <Slider.Control style={{ width: 200 }}>
            <Slider.Track data-testid="track" style={{ height: 10 }}>
              <div style={{ display: 'none' }}>
                <Slider.Thumb style={{ width: 20, height: 10 }} />
              </div>
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const track = screen.getByTestId('track');
      const input = screen.getByRole('slider', { hidden: true });
      expect(input).toHaveAttribute('aria-valuenow', '100');
      const clientX = track.getBoundingClientRect().left + 20;
      fireEvent.pointerDown(track, { button: 0, buttons: 1, clientX });
      fireEvent.pointerUp(track, { clientX });
      expect(input).toHaveAttribute('aria-valuenow', '10');
    },
  );

  it.skipIf(isJSDOM)(
    'observes the thumb but not the control and disconnects on unmount',
    async () => {
      const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
      const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');
      const { unmount } = await render(
        <Slider.Root thumbAlignment="edge">
          <Slider.Control data-testid="control">
            <Slider.Thumb data-testid="thumb" />
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      const observer = observe.mock.contexts
        .filter((_, index) => observe.mock.calls[index][0] === thumb)
        .at(-1);
      expect(observer).toBeDefined();
      expect(observe.mock.calls.map(([target]) => target)).not.toContain(
        screen.getByTestId('control'),
      );
      expect(disconnect.mock.contexts).not.toContain(observer);
      unmount();
      expect(disconnect.mock.contexts).toContain(observer);
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'scaled', scale: 0.5 },
    { name: 'zoomed', zoom: 0.5 },
  ])(
    'accounts for padding when dragging a center-aligned thumb in a $name container',
    async ({ scale, zoom }) => {
      await render(
        <div style={{ scale, zoom, transformOrigin: '0 0' }}>
          <Slider.Root defaultValue={20}>
            <Slider.Control style={{ width: 280, paddingInline: 32, boxSizing: 'border-box' }}>
              <Slider.Track data-testid="track" style={{ height: 10 }}>
                <Slider.Thumb data-testid="thumb" style={{ width: 20, height: 10 }} />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        </div>,
      );
      const thumb = screen.getByTestId('thumb');
      const track = screen.getByTestId('track').getBoundingClientRect();
      const { left, width } = thumb.getBoundingClientRect();
      const clientX = track.left + track.width * 0.8;
      const input = screen.getByRole('slider');
      expect(input).toHaveAttribute('aria-valuenow', '20');
      fireEvent.pointerDown(thumb, { button: 0, buttons: 1, clientX: left + width / 2 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX });
      fireEvent.pointerUp(document.body, { clientX });
      expect(input).toHaveAttribute('aria-valuenow', '80');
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

  describe('disabled thumbs', () => {
    async function renderSlider(
      props: Slider.Root.Props<number[]>,
      disabledIndex: number,
      order = props.defaultValue!.map((_, index) => index),
    ) {
      await render(
        <Slider.Root {...props}>
          <Slider.Control data-testid="control">
            {order.map((index) => (
              <Slider.Thumb
                key={index}
                index={index}
                disabled={index === disabledIndex}
                data-testid={`thumb-${index}`}
              />
            ))}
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
      props.defaultValue!.forEach((value, index) => {
        vi.spyOn(screen.getByTestId(`thumb-${index}`), 'getBoundingClientRect').mockReturnValue(
          new DOMRect(value - 10, 0, 20, 10),
        );
      });
    }

    function drag(index: number, from: number, ...positions: number[]) {
      fireEvent.pointerDown(screen.getByTestId(`thumb-${index}`), { buttons: 1, clientX: from });
      positions.forEach((clientX) => {
        fireEvent.pointerMove(document.body, { buttons: 1, clientX });
      });
      fireEvent.pointerUp(document.body, { clientX: positions.at(-1) });
    }

    function getValues() {
      return screen
        .getAllByRole('slider')
        .map((slider) => Number(slider.getAttribute('aria-valuenow')))
        .sort((a, b) => a - b);
    }

    it.each([
      { behavior: 'push', disabledIndex: 1, press: 95, back: 50, expected: [50, 80] },
      { behavior: 'swap', disabledIndex: 1, press: 95, back: 50, expected: [50, 80] },
      { behavior: 'push', disabledIndex: 0, press: 5, back: 50, expected: [20, 50] },
      { behavior: 'swap', disabledIndex: 0, press: 5, back: 50, expected: [20, 50] },
    ] as const)(
      'ignores a track press beyond disabled thumb $disabledIndex until dragged back with $behavior',
      async ({ behavior, disabledIndex, press, back, expected }) => {
        const onValueChange = vi.fn();
        await renderSlider(
          { defaultValue: [20, 80], thumbCollisionBehavior: behavior, onValueChange },
          disabledIndex,
        );

        fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: press });
        expect(onValueChange).not.toHaveBeenCalled();

        fireEvent.pointerMove(document.body, { buttons: 1, clientX: back });
        fireEvent.pointerUp(document.body, { clientX: back });
        expect(getValues()).toEqual(expected);
      },
    );

    it.each(['push', 'swap'] as const)(
      'does not hand a drag over to a disabled neighbor with %s',
      async (thumbCollisionBehavior) => {
        await renderSlider({ defaultValue: [20, 80], thumbCollisionBehavior }, 1);

        drag(0, 20, 70, 90, 95);
        expect(getValues()).toEqual([70, 80]);
      },
    );

    it.each(['push', 'swap'] as const)(
      'does not push a disabled thumb through an enabled one with %s',
      async (thumbCollisionBehavior) => {
        await renderSlider(
          { defaultValue: [20, 50, 80], thumbCollisionBehavior, minStepsBetweenValues: 5 },
          2,
        );

        drag(0, 20, 60, 95);
        expect(getValues()[1]).toBeGreaterThan(50);
        expect(getValues()[2]).toBe(80);
      },
    );

    it('does not push a disabled thumb when there is no room for the minimum gap', async () => {
      await renderSlider({ defaultValue: [0, 2], minStepsBetweenValues: 5 }, 1);
      const control = screen.getByTestId('control');
      expect(getValues()).toEqual([0, 2]);
      fireEvent.pointerDown(control, { buttons: 1, clientX: 60 });
      fireEvent.pointerUp(document.body, { clientX: 60 });
      expect(getValues()).toEqual([0, 2]);
    });

    it('moves a thumb next to a disabled one whose value has floating-point noise', async () => {
      const onValueChange = vi.fn();
      await renderSlider(
        {
          defaultValue: [0.1 + 0.2, 0.8],
          max: 1,
          step: 0.1,
          minStepsBetweenValues: 1,
          onValueChange,
        },
        0,
      );

      fireEvent.pointerDown(screen.getByTestId('control'), { buttons: 1, clientX: 90 });
      fireEvent.pointerUp(document.body, { clientX: 90 });
      expect(onValueChange.mock.lastCall?.[0]).toEqual([0.3, 0.9]);
    });

    it('swaps with an enabled thumb that sits next to a disabled one', async () => {
      await renderSlider(
        { defaultValue: [20, 65, 80], thumbCollisionBehavior: 'swap', minStepsBetweenValues: 10 },
        2,
      );

      drag(0, 20, 70);
      expect(getValues()).toEqual([55, 70, 80]);
    });

    it('can drag a thumb away when it starts too close to a disabled one', async () => {
      await renderSlider({ defaultValue: [78, 80], minStepsBetweenValues: 5 }, 1);

      drag(0, 78, 50);
      expect(getValues()).toEqual([50, 80]);
    });

    it('still pushes enabled thumbs', async () => {
      await renderSlider({ defaultValue: [20, 50, 80] }, 0);

      drag(1, 50, 95);
      expect(getValues()).toEqual([20, 95, 95]);
    });

    it('matches disabled thumbs by their `index` prop', async () => {
      await renderSlider({ defaultValue: [20, 80] }, 1, [1, 0]);

      drag(0, 20, 70, 95);
      expect(getValues()).toEqual([70, 80]);
    });

    it('does not move a disabled thumb stacked at the maximum', async () => {
      const onValueChange = vi.fn();
      await renderSlider({ defaultValue: [100, 100], onValueChange }, 0);

      drag(1, 100, 50);
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('stops moving a thumb that becomes disabled during its drag', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function App({ disabled }: { disabled: boolean }) {
        return (
          <Slider.Root
            defaultValue={[20, 80]}
            onValueChange={onValueChange}
            onValueCommitted={onValueCommitted}
          >
            <Slider.Control data-testid="control">
              <Slider.Thumb index={0} disabled={disabled} data-testid="thumb-0" />
              <Slider.Thumb index={1} />
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App disabled={false} />);
      const control = screen.getByTestId('control');
      const thumb = screen.getByTestId('thumb-0');
      vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
      vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 0, 20, 10));

      fireEvent.pointerDown(thumb, { buttons: 1, clientX: 20 });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 40 });
      expect(getValues()).toEqual([40, 80]);
      expect(control).toHaveAttribute('data-dragging');

      await setProps({ disabled: true });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 60 });
      expect(getValues()).toEqual([40, 80]);

      fireEvent.pointerUp(document.body, { clientX: 60 });
      expect(control).not.toHaveAttribute('data-dragging');
      expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith([40, 80], expect.anything());

      await setProps({ disabled: false });
      fireEvent.pointerMove(document.body, { buttons: 1, clientX: 70 });
      expect(onValueChange).toHaveBeenCalledTimes(1);
    });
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
      name: 'moves a thumb while two other thumbs are closer than the minimum distance',
      props: {
        defaultValue: [10, 12, 50],
        minStepsBetweenValues: 5,
        thumbCollisionBehavior: 'none' as const,
      },
      index: 2,
      from: 50,
      to: 70,
      expected: [10, 12, 70],
    },
    {
      name: 'pushes a neighbor when the step is a repeating decimal',
      props: { defaultValue: [1, 2], max: 10, step: 1 / 3, minStepsBetweenValues: 1 },
      index: 0,
      from: 10,
      to: 50,
      expected: [5, 5.333333333333],
    },
    {
      name: 'pushes when the track fits every minimum distance',
      props: { defaultValue: [0, 5, 10], max: 10, minStepsBetweenValues: 4 },
      index: 0,
      from: 0,
      to: 20,
      expected: [2, 6, 10],
    },
    {
      name: 'keeps the values when the track cannot fit every minimum distance',
      props: { defaultValue: [0, 5, 10], max: 10, minStepsBetweenValues: 8 },
      index: 0,
      from: 0,
      to: 20,
      expected: [0, 5, 10],
    },
  ])('$name on drag', async ({ props, index, from, to, expected }) => {
    await render(
      <Slider.Root {...props}>
        <Slider.Control data-testid="control">
          {props.defaultValue.map((value, thumbIndex) => (
            <Slider.Thumb key={value} index={thumbIndex} data-testid={`thumb-${thumbIndex}`} />
          ))}
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    const thumb = screen.getByTestId(`thumb-${index}`);
    vi.spyOn(control, 'getBoundingClientRect').mockImplementation(getHorizontalSliderRect);
    vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(from - 10, 0, 20, 10));
    const getValues = () =>
      screen.getAllByRole('slider').map((slider) => Number(slider.getAttribute('aria-valuenow')));
    expect(getValues()).toEqual(props.defaultValue);

    fireEvent.pointerDown(thumb, { buttons: 1, clientX: from });
    expect(getValues()).toEqual(props.defaultValue);

    fireEvent.pointerMove(document.body, { buttons: 1, clientX: to });
    expect(getValues()).toEqual(expected);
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
      if (isJSDOM) {
        Object.defineProperty(thumb, 'getClientRects', { value: () => [thumbRect] });
      }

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
    it('starts a press on a control without a measurable size', async () => {
      const onValueChange = vi.fn();

      await render(
        <Slider.Root defaultValue={20} onValueChange={onValueChange}>
          <Slider.Control data-testid="control" style={{ width: 0 }}>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      // Synthetic pointer ids can't be captured.
      control.setPointerCapture = () => {};
      expect(control.getBoundingClientRect().width).toBe(0);

      fireEvent.pointerDown(control, { pointerId: 1, button: 0, buttons: 1, clientX: 50 });

      expect(control).toHaveAttribute('data-dragging');
      expect(onValueChange).toHaveBeenCalledOnce();
      expect(onValueChange.mock.calls[0][0]).toBe(100);
      await waitFor(() => expect(screen.getByRole('slider')).toHaveFocus());
    });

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

  it.skipIf(isJSDOM)(
    'moves an edge-aligned thumb when its ref callback changes on every render',
    async () => {
      function App({ value }: { value: number }) {
        return (
          <Slider.Root value={value} thumbAlignment="edge" style={{ width: 100 }}>
            <Slider.Control data-testid="control" ref={() => {}} style={{ width: 100, height: 10 }}>
              <Slider.Track style={{ width: 100, height: 10 }}>
                <Slider.Thumb data-testid="thumb" style={{ width: 10, height: 10 }} />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App value={0} />);
      const thumb = screen.getByTestId('thumb');
      const control = screen.getByTestId('control').getBoundingClientRect();
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(control.left);

      await setProps({ value: 100 });
      expect(thumb.getBoundingClientRect().right).toBeCloseTo(control.right);
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'removed', suspended: false },
    { name: 'hidden by Suspense', suspended: true },
  ])('commits the last dragged value when the control is $name mid-drag', async ({ suspended }) => {
    const pending = new Promise<never>(() => {});
    function Suspend(): never {
      throw pending;
    }

    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    const Host = React.forwardRef(function Host(
      { shown, ...props }: React.ComponentPropsWithoutRef<'div'> & { shown: boolean },
      ref: React.ForwardedRef<HTMLDivElement>,
    ) {
      return shown ? <div {...props} ref={ref} /> : null;
    });

    function App({ shown }: { shown: boolean }) {
      return (
        <form data-testid="form">
          <Slider.Root
            name="volume"
            defaultValue={20}
            onValueChange={onValueChange}
            onValueCommitted={onValueCommitted}
          >
            <React.Suspense fallback={null}>
              <Slider.Control
                data-testid="control"
                render={<Host shown={shown || suspended} />}
                style={{ position: 'fixed', top: 0, left: 0, width: 100, height: 10 }}
              >
                <Slider.Track style={{ width: 100, height: 10 }}>
                  <Slider.Thumb />
                </Slider.Track>
              </Slider.Control>
              {suspended && !shown && <Suspend />}
            </React.Suspense>
          </Slider.Root>
        </form>
      );
    }

    const { setProps } = await render(<App shown />);
    const pointer = { pointerId: 1, pointerType: 'mouse', buttons: 1, clientY: 5 };
    const control = screen.getByTestId('control');
    // Synthetic pointer ids can't be captured.
    control.setPointerCapture = () => {};

    fireEvent.pointerDown(control, { ...pointer, button: 0, clientX: 30 });
    fireEvent.pointerMove(document, { ...pointer, clientX: 31 });
    expect(onValueChange.mock.lastCall?.[0]).toBe(31);

    await setProps({ shown: false });
    expect(control.isConnected).toBe(suspended);
    expect(control.getBoundingClientRect().width).toBe(0);
    fireEvent.pointerMove(document, { ...pointer, clientX: 40 });
    fireEvent.pointerUp(document, { ...pointer, buttons: 0, clientX: 40 });

    expect(onValueChange.mock.lastCall?.[0]).toBe(31);
    expect(onValueCommitted).toHaveBeenCalledOnce();
    expect(onValueCommitted.mock.calls[0][0]).toBe(31);
    await setProps({ shown: true });
    expect(new FormData(screen.getByTestId<HTMLFormElement>('form')).get('volume')).toBe('31');
  });
});
