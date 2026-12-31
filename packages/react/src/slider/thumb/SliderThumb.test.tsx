import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Slider } from '@base-ui/react/slider';
import { Field } from '@base-ui/react/field';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  mergeRefs,
  mockRuntimeLocale,
  fireTouch,
  waitForResizeObserver,
} from '#test-utils';
import { platform } from '@base-ui/utils/platform';
import { script as prehydrationScript } from './prehydrationScript.min';
import { createTouch, getHorizontalSliderRect } from '../utils/test-utils';

const isWebKit = platform.engine.webkit;

const UnstableRefThumb = React.forwardRef(function UnstableRefThumb(
  props: React.ComponentPropsWithoutRef<'div'>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const internalRef = React.useRef<HTMLDivElement>(null);

  // Deliberately recreate the merged host ref on every render.
  return <div {...props} ref={mergeRefs(forwardedRef, internalRef)} />;
});

describe('<Slider.Thumb />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<Slider.Thumb />, () => ({
    render: (node) => {
      return render(<Slider.Root>{node}</Slider.Root>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  it('adds data-disabled when only the thumb is disabled', async () => {
    await render(
      <Slider.Root defaultValue={50}>
        <Slider.Control>
          <Slider.Thumb disabled data-testid="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );

    expect(screen.getByTestId('thumb')).toHaveAttribute('data-disabled');
  });

  it('sets the thumb index data attribute', async () => {
    await render(
      <Slider.Root defaultValue={50}>
        <Slider.Control>
          <Slider.Thumb data-testid="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );

    expect(screen.getByTestId('thumb')).toHaveAttribute('data-index', '0');
  });

  it('settles when the rendered component recreates its merged ref', async () => {
    await render(
      <Slider.Root defaultValue={50}>
        <Slider.Control>
          <Slider.Thumb render={<UnstableRefThumb />} />
        </Slider.Control>
      </Slider.Root>,
    );

    expect(screen.getByRole('slider')).toBeInTheDocument();
  });

  describe('ARIA attributes', () => {
    it.each([
      { attr: 'aria-label' },
      { attr: 'aria-labelledby' },
      { attr: 'aria-describedby' },
      { attr: 'aria-valuetext' },
    ])('forwards $attr to the input', async ({ attr }) => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb
              {...{
                [attr]: 'test',
              }}
            />
          </Slider.Control>
        </Slider.Root>,
      );
      expect(screen.getByRole('slider')).toHaveAttribute(attr, 'test');
    });

    it('prefers getAriaValueText over a direct aria-valuetext prop', async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb
              aria-valuetext="ignored"
              getAriaValueText={(formatted) => `${formatted} percent`}
            />
          </Slider.Control>
        </Slider.Root>,
      );
      expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '50 percent');
    });

    it('formats aria-valuetext with en-US until hydrated, then with the runtime locale', async () => {
      // Options no other test here formats with; see `mockRuntimeLocale`.
      const format = { maximumFractionDigits: 1 };
      mockRuntimeLocale('de-DE');

      const { hydrate } = await renderToString(
        <Slider.Root defaultValue={1000} max={2000} format={format}>
          <Slider.Control>
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );
      expect(screen.getByRole('slider')).toHaveAttribute(
        'aria-valuetext',
        (1000).toLocaleString('en-US', format),
      );

      await hydrate();
      expect(screen.getByRole('slider')).toHaveAttribute(
        'aria-valuetext',
        (1000).toLocaleString('de-DE', format),
      );
    });

    it('does not call getAriaValueText before a range thumb index is registered', async () => {
      const getAriaValueText = vi.fn(
        (_formatted: string, value: number, _index: number) => `${value.toFixed(0)}%`,
      );

      await render(
        <Slider.Root defaultValue={[20, 40]}>
          <Slider.Control>
            <Slider.Thumb getAriaValueText={getAriaValueText} />
            <Slider.Thumb getAriaValueText={getAriaValueText} />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliders = screen.getAllByRole('slider');
      expect(sliders[0]).toHaveAttribute('aria-valuetext', '20%');
      expect(sliders[1]).toHaveAttribute('aria-valuetext', '40%');
      for (const [, value, index] of getAriaValueText.mock.calls) {
        expect(value).not.toBeUndefined();
        expect(index).toBeGreaterThanOrEqual(0);
      }
    });

    it('does not call getAriaLabel before a range thumb index is registered', async () => {
      const labels = [{ name: 'Minimum' }, { name: 'Maximum' }];
      const getAriaLabel = vi.fn((index: number) => labels[index].name);

      await render(
        <Slider.Root defaultValue={[20, 40]}>
          <Slider.Control>
            <Slider.Thumb getAriaLabel={getAriaLabel} />
            <Slider.Thumb getAriaLabel={getAriaLabel} />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliders = screen.getAllByRole('slider');
      expect(sliders[0]).toHaveAttribute('aria-label', 'Minimum');
      expect(sliders[1]).toHaveAttribute('aria-label', 'Maximum');
      for (const [index] of getAriaLabel.mock.calls) {
        expect(index).toBeGreaterThanOrEqual(0);
      }
    });

    it('does not call getAriaLabel when thumb index exceeds slider values', async () => {
      const labels = [{ name: 'Minimum' }, { name: 'Maximum' }];
      const getAriaLabel = vi.fn((index: number) => labels[index].name);

      await render(
        <Slider.Root defaultValue={[20, 40]}>
          <Slider.Control>
            <Slider.Thumb getAriaLabel={getAriaLabel} />
            <Slider.Thumb getAriaLabel={getAriaLabel} />
            <Slider.Thumb getAriaLabel={getAriaLabel} />
          </Slider.Control>
        </Slider.Root>,
      );

      const sliders = screen.getAllByRole('slider');
      expect(sliders[0]).toHaveAttribute('aria-label', 'Minimum');
      expect(sliders[1]).toHaveAttribute('aria-label', 'Maximum');
      expect(sliders[2]).not.toHaveAttribute('aria-label');
      for (const [index] of getAriaLabel.mock.calls) {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(labels.length);
      }
    });
  });

  describe('prop: onKeyDown', () => {
    it('forwards key events that the slider does not handle', async () => {
      const handleKeyDown = vi.fn();
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb onKeyDown={handleKeyDown} />
          </Slider.Control>
        </Slider.Root>,
      );

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });
      fireEvent.keyDown(slider, { key: 'Enter' });
      expect(handleKeyDown).toHaveBeenCalledTimes(1);
    });

    it.each([{ key: 'ArrowRight' }, { key: 'PageUp' }])(
      'forwards handled $key key events',
      async ({ key }) => {
        const handleKeyDown = vi.fn();
        await render(
          <Slider.Root defaultValue={50}>
            <Slider.Control>
              <Slider.Thumb onKeyDown={handleKeyDown} />
            </Slider.Control>
          </Slider.Root>,
        );

        const slider = screen.getByRole('slider');
        await act(async () => {
          slider.focus();
        });
        fireEvent.keyDown(slider, { key });

        expect(handleKeyDown).toHaveBeenCalledTimes(1);
      },
    );

    it('allows preventing the internal key handling', async () => {
      const handleKeyDown = vi.fn((event: React.KeyboardEvent<HTMLInputElement>) => {
        event.preventDefault();
      });

      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb onKeyDown={handleKeyDown} />
          </Slider.Control>
        </Slider.Root>,
      );

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });
      fireEvent.keyDown(slider, { key: 'ArrowRight' });

      expect(handleKeyDown).toHaveBeenCalledTimes(1);
      expect(slider).toHaveAttribute('aria-valuenow', '50');
    });

    it('does not commit NaN when more thumbs are rendered than values', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      await render(
        <Slider.Root
          defaultValue={[10, 20]}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <Slider.Control>
            <Slider.Thumb />
            <Slider.Thumb />
            <Slider.Thumb />
          </Slider.Control>
        </Slider.Root>,
      );

      const extraThumb = screen.getAllByRole('slider')[2];
      await act(async () => {
        extraThumb.focus();
      });
      fireEvent.keyDown(extraThumb, { key: 'ArrowRight' });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });
  });

  // AT (e.g. Android Talkback) may use increase/decrease actions to interact
  // with the slider which works on `input type="range"` via change events, but
  // not pure ARIA implementations using `div role="slider"`. The `input`
  // element(s) must be the only focusable element(s).
  // See:
  // - https://issues.chromium.org/issues/40816094
  // - https://github.com/mui/material-ui/issues/23506
  describe('events', () => {
    describe.skipIf(isJSDOM)('focus and blur', () => {
      it('single thumb', async () => {
        const focusAndBlurSpy = vi.fn((event) => event.target);
        const { user } = await render(
          <Slider.Root defaultValue={50}>
            <Slider.Control>
              <Slider.Thumb onFocus={focusAndBlurSpy} onBlur={focusAndBlurSpy} />
            </Slider.Control>
          </Slider.Root>,
        );
        expect(document.body).toHaveFocus();
        const input = screen.getByRole('slider');
        expect(input.tagName).toBe('INPUT');
        expect(input).toHaveAttribute('type', 'range');

        await user.keyboard('[Tab]');
        // We assert above that the tabbable elements of the slider are
        // input[type="range"] because TalkBack doesn't simulate keyboard events for increments
        // or decrements (proof: https://issues.chromium.org/issues/40816094). Instead, it triggers change events on those native slider inputs.
        expect(input).toHaveFocus();
        expect(focusAndBlurSpy.mock.calls.length).toBe(1);
        expect(focusAndBlurSpy.mock.results[0]?.value).toBe(input);

        await user.keyboard('[Tab]');
        expect(document.body).toHaveFocus();
        expect(focusAndBlurSpy.mock.calls.length).toBe(2);
        expect(focusAndBlurSpy.mock.results.at(-1)?.value).toBe(input);
      });

      it('multiple thumbs', async () => {
        const focusSpy = vi.fn((event) => event.target);
        const blurSpy = vi.fn((event) => event.target);
        const { user } = await render(
          <Slider.Root defaultValue={[50, 70]}>
            <Slider.Control>
              <Slider.Thumb onFocus={focusSpy} onBlur={blurSpy} />
              <Slider.Thumb onFocus={focusSpy} onBlur={blurSpy} />
            </Slider.Control>
          </Slider.Root>,
        );
        expect(document.body).toHaveFocus();
        const [slider1, slider2] = screen.getAllByRole('slider');
        expect(slider1).toHaveProperty('tagName', 'INPUT');
        expect(slider1).toHaveAttribute('type', 'range');
        expect(slider2).toHaveProperty('tagName', 'INPUT');
        expect(slider2).toHaveAttribute('type', 'range');

        await user.keyboard('[Tab]');
        expect(slider1).toHaveFocus();
        expect(focusSpy.mock.calls.length).toBe(1);
        expect(focusSpy.mock.results.at(-1)?.value).toBe(slider1);

        await user.keyboard('[Tab]');
        expect(blurSpy.mock.calls.length).toBe(1);
        expect(blurSpy.mock.results.at(-1)?.value).toBe(slider1);
        expect(slider2).toHaveFocus();
        expect(focusSpy.mock.calls.length).toBe(2);
        expect(focusSpy.mock.results.at(-1)?.value).toBe(slider2);

        await user.keyboard('[Tab]');
        expect(blurSpy.mock.calls.length).toBe(2);
        expect(blurSpy.mock.results.at(-1)?.value).toBe(slider2);
        expect(document.body).toHaveFocus();
      });

      it('does not emit extra blur and focus events when restoring focus-visible', async () => {
        const focusSpy = vi.fn((event) => event.target);
        const blurSpy = vi.fn((event) => event.target);

        await render(
          <Slider.Root defaultValue={40}>
            <Slider.Control data-testid="control">
              <Slider.Thumb onFocus={focusSpy} onBlur={blurSpy} />
            </Slider.Control>
          </Slider.Root>,
        );

        const sliderControl = screen.getByTestId('control');
        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(
          getHorizontalSliderRect,
        );

        const slider = screen.getByRole('slider');

        sliderControl.setPointerCapture = () => {};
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
        expect(focusSpy).toHaveBeenCalledTimes(1);
        expect(focusSpy.mock.results[0]?.value).toBe(slider);
        expect(blurSpy).not.toHaveBeenCalled();

        fireEvent.keyDown(slider, { key: 'ArrowRight' });

        expect(focusSpy).toHaveBeenCalledTimes(1);
        expect(blurSpy).not.toHaveBeenCalled();
      });

      it('forwards focus and blur to the input so `currentTarget` is the input', async () => {
        const focusSpy = vi.fn();
        const blurSpy = vi.fn();
        const { user } = await render(
          <Slider.Root defaultValue={50}>
            <Slider.Control>
              <Slider.Thumb
                onFocus={(event) => focusSpy(event.currentTarget)}
                onBlur={(event) => blurSpy(event.currentTarget)}
              />
            </Slider.Control>
          </Slider.Root>,
        );

        await user.keyboard('[Tab]');
        expect(focusSpy).toHaveBeenCalledTimes(1);
        expect(focusSpy.mock.calls[0][0]).toHaveProperty('tagName', 'INPUT');

        await user.keyboard('[Tab]');
        expect(blurSpy).toHaveBeenCalledTimes(1);
        expect(blurSpy.mock.calls[0][0]).toHaveProperty('tagName', 'INPUT');
      });

      it('does not commit field validation when moving focus between range thumbs', async () => {
        const validateSpy = vi.fn(() => null);
        const { user } = await render(
          <Field.Root validationMode="onBlur" validate={validateSpy}>
            <Slider.Root defaultValue={[20, 50]}>
              <Slider.Control>
                <Slider.Thumb index={0} />
                <Slider.Thumb index={1} />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>,
        );

        const [thumb0, thumb1] = screen.getAllByRole('slider');

        await user.keyboard('[Tab]');
        expect(thumb0).toHaveFocus();

        validateSpy.mockClear();

        await user.keyboard('[Tab]');
        expect(thumb1).toHaveFocus();
        expect(validateSpy).not.toHaveBeenCalled();

        await user.keyboard('[Tab]');
        expect(thumb1).not.toHaveFocus();
        await waitFor(() => {
          expect(validateSpy).toHaveBeenCalledTimes(1);
        });
      });

      it.skipIf(isJSDOM)(
        'commits field validation when focus moves from a thumb to an arbitrary Control child',
        async () => {
          const validateSpy = vi.fn(() => null);
          const { user } = await render(
            <React.Fragment>
              <Field.Root validationMode="onBlur" validate={validateSpy} data-testid="field">
                <Slider.Root defaultValue={[20, 50]}>
                  <Slider.Control>
                    <Slider.Thumb index={0} />
                    <Slider.Thumb index={1} />
                    <button type="button">Help</button>
                  </Slider.Control>
                </Slider.Root>
              </Field.Root>
              <button type="button">Outside</button>
            </React.Fragment>,
          );

          const [thumb0, thumb1] = screen.getAllByRole('slider');

          await user.keyboard('[Tab]');
          expect(thumb0).toHaveFocus();
          validateSpy.mockClear();

          await user.keyboard('[Tab]');
          expect(thumb1).toHaveFocus();
          expect(validateSpy).not.toHaveBeenCalled();

          await user.keyboard('[Tab]');
          expect(screen.getByRole('button', { name: 'Help' })).toHaveFocus();
          await waitFor(() => {
            expect(validateSpy).toHaveBeenCalledTimes(1);
          });
          expect(screen.getByTestId('field')).toHaveAttribute('data-touched');
          expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');

          await user.keyboard('[Tab]');
          expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();
          expect(validateSpy).toHaveBeenCalledTimes(1);
        },
      );
    });

    describe('change', () => {
      it('handles change events', async () => {
        const handleValueChange = vi.fn();
        await render(
          <Slider.Root defaultValue={50} onValueChange={handleValueChange}>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>,
        );

        const slider = screen.getByRole('slider');
        expect(slider).toHaveAttribute('aria-valuenow', '50');
        fireEvent.change(slider, { target: { value: '51' } });
        expect(handleValueChange.mock.calls.length).toBe(1);
        expect(slider).toHaveAttribute('aria-valuenow', '51');
      });

      it('does not change the value beyond min and max', async () => {
        const handleValueChange = vi.fn();
        await render(
          <Slider.Root defaultValue={50} min={40} max={60} onValueChange={handleValueChange}>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>,
        );

        const slider = screen.getByRole('slider');
        expect(slider).toHaveAttribute('aria-valuenow', '50');

        fireEvent.change(slider, { target: { value: '30' } });
        expect(slider).toHaveAttribute('aria-valuenow', '40');
        expect(handleValueChange.mock.calls.length).toBe(1);
        fireEvent.change(slider, { target: { value: '30' } });
        expect(handleValueChange.mock.calls.length).toBe(1);

        fireEvent.change(slider, { target: { value: '70' } });
        expect(slider).toHaveAttribute('aria-valuenow', '60');
        expect(handleValueChange.mock.calls.length).toBe(2);
        fireEvent.change(slider, { target: { value: '70' } });
        expect(handleValueChange.mock.calls.length).toBe(2);
      });

      it('handles non-integer values', async () => {
        const handleValueChange = vi.fn();
        await render(
          <Slider.Root
            defaultValue={50}
            min={-100}
            max={100}
            step={0.00000001}
            onValueChange={handleValueChange}
          >
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>,
        );

        const slider = screen.getByRole('slider');
        expect(slider).toHaveAttribute('aria-valuenow', '50');
        expect(slider).toHaveAttribute('step', '1e-8');

        fireEvent.change(slider, { target: { value: '51.1' } });
        expect(slider).toHaveAttribute('aria-valuenow', '51.1');

        fireEvent.change(slider, { target: { value: '0.00000005' } });
        expect(slider).toHaveAttribute('aria-valuenow', '5e-8');

        fireEvent.change(slider, { target: { value: '1e-7' } });
        expect(slider).toHaveAttribute('aria-valuenow', '1e-7');
      });
    });
  });

  describe('prop: tabIndex', () => {
    it('does not apply tabIndex to the thumb element by default', async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb data-testid="thumb" />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByTestId('thumb')).not.toHaveAttribute('tabindex');
      expect(screen.getByRole('slider')).toHaveProperty('tabIndex', 0);
    });

    it('can be removed from the tab sequence', async () => {
      const { user } = await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb tabIndex={-1} />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByRole('slider')).toHaveProperty('tabIndex', -1);
      expect(document.body).toHaveFocus();
      await user.keyboard('[Tab]');
      expect(document.body).toHaveFocus();
    });
  });

  describe('prop: children', () => {
    it('renders the nested input as a sibling to children', async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb data-testid="thumb">
              <span data-testid="child" />
            </Slider.Thumb>
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      expect(thumb.querySelector('input[type="range"]')).toBe(screen.getByRole('slider'));
      expect(thumb.querySelector('[data-testid="child"]')).toBe(screen.getByTestId('child'));
    });

    it('renders the nested input when using the short form render prop', async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb render={<div data-testid="thumb" />}>
              <span data-testid="child" />
            </Slider.Thumb>
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      expect(thumb.querySelector('input[type="range"]')).toBe(screen.getByRole('slider'));
      expect(thumb.querySelector('[data-testid="child"]')).toBe(screen.getByTestId('child'));
    });

    it('renders the nested input when using the long form render prop', async () => {
      await render(
        <Slider.Root defaultValue={50}>
          <Slider.Control>
            <Slider.Thumb render={(props) => <div data-testid="thumb" {...props} />}>
              <span data-testid="child" />
            </Slider.Thumb>
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      expect(thumb.querySelector('input[type="range"]')).toBe(screen.getByRole('slider'));
      expect(thumb.querySelector('[data-testid="child"]')).toBe(screen.getByTestId('child'));
    });
  });

  describe('prop: inputRef', () => {
    it('can focus the input element', async () => {
      function App() {
        const inputRef = React.useRef<HTMLInputElement>(null);
        return (
          <React.Fragment>
            <Slider.Root defaultValue={50}>
              <Slider.Control>
                <Slider.Thumb inputRef={inputRef} />
              </Slider.Control>
            </Slider.Root>
            <button
              onClick={() => {
                if (inputRef.current) {
                  inputRef.current.focus();
                }
              }}
            >
              Button
            </button>
          </React.Fragment>
        );
      }
      const { user } = await render(<App />);

      expect(document.body).toHaveFocus();
      await user.click(screen.getByText('Button'));
      expect(screen.getByRole('slider')).toHaveFocus();
    });
  });

  // So VoiceOver's focus indicator lines up with the thumb.
  it.skipIf(isJSDOM)('places the hidden input exactly over the thumb', async () => {
    await render(
      <Slider.Root defaultValue={50}>
        <Slider.Control style={{ position: 'relative', width: 100, height: 10 }}>
          <Slider.Thumb data-testid="thumb" style={{ width: 10, height: 10 }} />
        </Slider.Control>
      </Slider.Root>,
    );

    const thumbRect = screen.getByTestId('thumb').getBoundingClientRect();
    const inputRect = screen.getByRole('slider').getBoundingClientRect();

    expect(inputRect.top).toBe(thumbRect.top);
    expect(inputRect.left).toBe(thumbRect.left);
    expect(inputRect.width).toBe(thumbRect.width);
    expect(inputRect.height).toBe(thumbRect.height);
  });

  it('preserves the grab offset when dragging a vertical thumb', async () => {
    const onValueChange = vi.fn();

    await render(
      <Slider.Root defaultValue={50} orientation="vertical" onValueChange={onValueChange}>
        <Slider.Control data-testid="control">
          <Slider.Thumb data-testid="thumb" />
        </Slider.Control>
      </Slider.Root>,
    );

    const control = screen.getByTestId('control');
    const thumb = screen.getByTestId('thumb');
    vi.spyOn(control, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 100));
    vi.spyOn(thumb, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 40, 10, 20));

    control.setPointerCapture = () => {};
    fireEvent.pointerDown(thumb, { button: 0, buttons: 1, clientX: 5, clientY: 60 });
    fireEvent.pointerMove(document.body, { buttons: 1, clientX: 5, clientY: 80 });

    expect(onValueChange).toHaveBeenLastCalledWith(
      30,
      expect.objectContaining({ activeThumbIndex: 0, reason: 'drag' }),
    );
  });

  describe('stacking order', () => {
    it('relies on DOM order before any thumb is used', async () => {
      await render(
        <Slider.Root defaultValue={[20, 20]}>
          <Slider.Control>
            <Slider.Thumb data-testid="thumb-0" />
            <Slider.Thumb data-testid="thumb-1" />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByTestId('thumb-0').style.zIndex).toBe('');
      expect(screen.getByTestId('thumb-1').style.zIndex).toBe('');
    });

    it('keeps the most recently active thumb on top after focus moves away', async () => {
      const { user } = await render(
        <Slider.Root defaultValue={[20, 20]}>
          <Slider.Control>
            <Slider.Thumb data-testid="thumb-0" />
            <Slider.Thumb data-testid="thumb-1" />
          </Slider.Control>
        </Slider.Root>,
      );

      const [thumb0, thumb1] = [screen.getByTestId('thumb-0'), screen.getByTestId('thumb-1')];

      await user.keyboard('[Tab]');
      expect(screen.getAllByRole('slider')[0]).toHaveFocus();
      expect(thumb0.style.zIndex).toBe('2');

      await user.keyboard('[Tab]');
      expect(screen.getAllByRole('slider')[1]).toHaveFocus();
      expect(thumb1.style.zIndex).toBe('2');

      await user.keyboard('[Tab]');
      expect(document.body).toHaveFocus();
      expect(thumb1.style.zIndex).toBe('1');
      expect(thumb0.style.zIndex).toBe('');
    });
  });

  describe('prop: thumbAlignment', () => {
    function getCenter(element: HTMLElement) {
      const rect = element.getBoundingClientRect();
      return rect.left + rect.width / 2;
    }

    it.skipIf(isJSDOM).each([
      { name: 'single', value: 30 },
      { name: 'range', value: [30, 70] },
    ])(
      'aligns the indicator with the thumb centers when a hidden $name slider becomes visible',
      async ({ value }) => {
        function App() {
          const [visible, setVisible] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setVisible(true)}>
                show
              </button>
              <div style={{ display: visible ? 'block' : 'none' }}>
                <Slider.Root defaultValue={value} thumbAlignment="edge" style={{ width: '100px' }}>
                  <Slider.Control
                    data-testid="control"
                    style={{ position: 'relative', width: '100%', height: '10px' }}
                  >
                    <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                      <Slider.Indicator data-testid="indicator" />
                      <Slider.Thumb index={0} style={{ width: '10px', height: '10px' }} />
                      {Array.isArray(value) && (
                        <Slider.Thumb index={1} style={{ width: '10px', height: '10px' }} />
                      )}
                    </Slider.Track>
                  </Slider.Control>
                </Slider.Root>
              </div>
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);

        const control = screen.getByTestId('control');
        const indicator = screen.getByTestId('indicator');
        expect(control.getBoundingClientRect().width).toBe(0);

        await user.click(screen.getByRole('button', { name: 'show' }));

        const controlLeft = control.getBoundingClientRect().left;
        const thumbs = screen.getAllByRole('slider').map((input) => input.parentElement!);
        await waitFor(() => {
          expect(getCenter(thumbs[0]) - controlLeft).toBeCloseTo(32);
        });

        const range = Array.isArray(value);
        await waitFor(() => {
          expect(indicator.getBoundingClientRect().right - controlLeft).toBeCloseTo(
            range ? 68 : 32,
          );
        });
        expect(indicator.getBoundingClientRect().left - controlLeft).toBeCloseTo(range ? 32 : 0);
      },
    );

    it.skipIf(isJSDOM)('measures thumbs in a portal attached after the slider mounts', async () => {
      const host = document.createElement('div');
      function Portal() {
        useIsoLayoutEffect(() => {
          document.body.append(host);
          return () => host.remove();
        }, []);

        return ReactDOM.createPortal(
          <Slider.Root thumbAlignment="edge" defaultValue={0}>
            <Slider.Control data-testid="control" style={{ position: 'relative', width: 200 }}>
              <Slider.Indicator data-testid="indicator" />
              <Slider.Thumb data-testid="thumb" style={{ width: 20, height: 10 }} />
            </Slider.Control>
          </Slider.Root>,
          host,
        );
      }

      await render(<Portal />, { strict: false });
      const thumb = screen.getByTestId('thumb');
      const indicator = screen.getByTestId('indicator');
      await waitFor(() => {
        expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);
      });
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        screen.getByTestId('control').getBoundingClientRect().left,
      );

      thumb.style.width = '32px';
      await waitFor(() => {
        expect(indicator.getBoundingClientRect().width).toBeCloseTo(16);
      });
    });

    it.skipIf(isJSDOM)('measures a thumb rendered in a shadow root', async () => {
      function ShadowThumb() {
        const [root, setRoot] = React.useState<ShadowRoot | null>(null);
        const hostRef = React.useCallback((host: HTMLElement | null) => {
          if (host) {
            setRoot(host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
          }
        }, []);
        return (
          <div ref={hostRef}>
            {root &&
              ReactDOM.createPortal(<Slider.Thumb style={{ width: 20, height: 10 }} />, root)}
          </div>
        );
      }

      await render(
        <Slider.Root thumbAlignment="edge" defaultValue={0}>
          <Slider.Control data-testid="control" style={{ position: 'relative', width: 200 }}>
            <Slider.Indicator data-testid="indicator" />
            <ShadowThumb />
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByTestId('indicator').getBoundingClientRect().width).toBeCloseTo(10);
    });

    it.skipIf(isJSDOM)('ignores the thumbs of a nested slider', async () => {
      await render(
        <Slider.Root thumbAlignment="edge" defaultValue={0}>
          <Slider.Control data-testid="control" style={{ position: 'relative', width: 200 }}>
            <Slider.Thumb data-testid="thumb" style={{ width: 20, height: 10 }} />
            <Slider.Root thumbAlignment="edge" defaultValue={0}>
              <Slider.Control style={{ position: 'relative' }}>
                <Slider.Thumb style={{ width: 50, height: 10 }} />
              </Slider.Control>
            </Slider.Root>
          </Slider.Control>
        </Slider.Root>,
      );

      expect(screen.getByTestId('thumb').getBoundingClientRect().left).toBeCloseTo(
        screen.getByTestId('control').getBoundingClientRect().left,
      );
    });

    // WebKit rounds the box that a percentage `translate` resolves against.
    it.skipIf(isJSDOM || isWebKit).each([
      { name: 'border-box', boxSizing: 'border-box' as const, expected: 12.5 },
      { name: 'content-box', boxSizing: 'content-box' as const, expected: 16.5 },
    ])(
      'aligns fractionally sized $name thumbs with both edges',
      async ({ boxSizing, expected }) => {
        await render(
          <Slider.Root defaultValue={[0, 100]} thumbAlignment="edge" style={{ width: 200 }}>
            <Slider.Control data-testid="control" style={{ position: 'relative', height: 10 }}>
              {[0, 1].map((index) => (
                <Slider.Thumb
                  key={index}
                  index={index}
                  data-testid="thumb"
                  style={{ width: 12.5, height: 10, padding: '0 2px', boxSizing }}
                />
              ))}
            </Slider.Control>
          </Slider.Root>,
        );

        const control = screen.getByTestId('control').getBoundingClientRect();
        const [start, end] = screen
          .getAllByTestId('thumb')
          .map((thumb) => thumb.getBoundingClientRect());
        expect(start.width).toBeCloseTo(expected);
        expect(start.left).toBeCloseTo(control.left);
        expect(end.right).toBeCloseTo(control.right);
      },
    );

    it.skipIf(isJSDOM)('moves the indicator end when the thumb resizes', async () => {
      function App({ thumbWidth }: { thumbWidth: number }) {
        return (
          <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width: '200px' }}>
            <Slider.Control style={{ position: 'relative', width: '100%', height: '10px' }}>
              <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                <Slider.Indicator data-testid="indicator" />
                <Slider.Thumb style={{ width: thumbWidth, height: '10px' }} />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App thumbWidth={40} />);
      const indicator = screen.getByTestId('indicator');

      expect(indicator.getBoundingClientRect().width).toBeCloseTo(20);

      await setProps({ thumbWidth: 20 });

      await waitFor(() => {
        expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);
      });
    });

    it.skipIf(isJSDOM)('moves the indicator end when the thumb padding changes', async () => {
      await render(
        <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width: '200px' }}>
          <Slider.Control style={{ position: 'relative', width: '100%', height: '10px' }}>
            <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
              <Slider.Indicator data-testid="indicator" />
              <Slider.Thumb
                data-testid="thumb"
                style={{ boxSizing: 'content-box', width: 20, height: 10 }}
              />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );
      const indicator = screen.getByTestId('indicator');

      expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);
      await waitForResizeObserver();

      // Changes the border box but not the content box, without a render.
      screen.getByTestId('thumb').style.paddingInline = '6px';

      await waitFor(() => {
        expect(indicator.getBoundingClientRect().width).toBeCloseTo(16);
      });
    });

    it.skipIf(isJSDOM)('measures the thumb when render wraps its children', async () => {
      await render(
        <Slider.Root defaultValue={0} thumbAlignment="edge">
          <Slider.Control data-testid="control" style={{ position: 'relative', width: 200 }}>
            <Slider.Indicator data-testid="indicator" />
            <Slider.Thumb
              data-testid="thumb"
              style={{ width: 20, height: 10 }}
              render={({ children, ...props }) => (
                <div {...props}>
                  <span>{children}</span>
                </div>
              )}
            />
          </Slider.Control>
        </Slider.Root>,
      );

      const thumb = screen.getByTestId('thumb');
      const indicator = screen.getByTestId('indicator');
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        screen.getByTestId('control').getBoundingClientRect().left,
      );
      expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);

      thumb.style.width = '40px';
      await waitFor(() => {
        expect(indicator.getBoundingClientRect().width).toBeCloseTo(20);
      });
    });

    it.skipIf(isJSDOM)('measures a thumb that renders a different element', async () => {
      function App({ tag: Tag }: { tag: 'div' | 'span' }) {
        return (
          <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width: '200px' }}>
            <Slider.Control
              data-testid="control"
              style={{ position: 'relative', width: '100%', height: '10px' }}
            >
              <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                <Slider.Indicator data-testid="indicator" />
                <Slider.Thumb
                  data-testid="thumb"
                  render={<Tag />}
                  style={{ display: 'block', width: Tag === 'div' ? 36 : 20, height: 10 }}
                />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App tag="div" />);
      const indicator = screen.getByTestId('indicator');

      expect(indicator.getBoundingClientRect().width).toBeCloseTo(18);

      await setProps({ tag: 'span' });

      const thumb = screen.getByTestId('thumb');
      expect(thumb.tagName).toBe('SPAN');
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        screen.getByTestId('control').getBoundingClientRect().left,
      );
      expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);
    });

    it.skipIf(isJSDOM).each([
      { name: 'the thumb is scaled', thumbScale: '1.5' },
      // The track's own zoom can't be read without `currentCSSZoom`.
      ...('currentCSSZoom' in Element.prototype
        ? [{ name: 'only the track is zoomed', trackZoom: 0.5 }]
        : []),
      { name: 'an ancestor is zoomed', ancestorZoom: 0.5 },
      { name: 'an ancestor is scaled', ancestorScale: '0.5' },
    ])(
      'follows the pointer when $name',
      async ({ thumbScale, trackZoom, ancestorZoom, ancestorScale }) => {
        const onValueChange = vi.fn();
        await render(
          <div style={{ zoom: ancestorZoom, scale: ancestorScale, transformOrigin: '0 0' }}>
            <Slider.Root
              defaultValue={25}
              thumbAlignment="edge"
              onValueChange={onValueChange}
              style={{ width: '200px' }}
            >
              <Slider.Control style={{ paddingInline: 10 }}>
                <Slider.Track style={{ position: 'relative', height: 10, zoom: trackZoom }}>
                  <Slider.Thumb
                    data-testid="thumb"
                    style={{ width: 20, height: 10, scale: thumbScale }}
                  />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </div>,
        );

        const thumb = screen.getByTestId('thumb');
        const clientX = getCenter(thumb);
        expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '25');

        fireEvent.pointerDown(thumb, { button: 0, buttons: 1, clientX });
        fireEvent.pointerMove(document.body, { buttons: 1, clientX: clientX + 1 });
        fireEvent.pointerUp(document.body, { clientX: clientX + 1 });

        expect(onValueChange.mock.lastCall?.[0]).toBe(26);
      },
    );

    it.skipIf(isJSDOM)('measures the other axis when the orientation changes', async () => {
      function App({ orientation }: { orientation: 'horizontal' | 'vertical' }) {
        return (
          <Slider.Root defaultValue={0} orientation={orientation} thumbAlignment="edge">
            <Slider.Control
              data-testid="control"
              style={{ position: 'relative', width: 200, height: 200 }}
            >
              <Slider.Thumb data-testid="thumb" style={{ width: 40, height: 10 }} />
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App orientation="horizontal" />);
      const control = screen.getByTestId('control').getBoundingClientRect();
      const thumb = screen.getByTestId('thumb');
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(control.left);

      await setProps({ orientation: 'vertical' });
      expect(thumb.getBoundingClientRect().bottom).toBeCloseTo(control.bottom);
    });

    it.skipIf(isJSDOM)('sizes the indicator ends by thumb index, not DOM order', async () => {
      await render(
        <Slider.Root defaultValue={[20, 80]} thumbAlignment="edge" style={{ width: '200px' }}>
          <Slider.Control
            data-testid="control"
            style={{ position: 'relative', width: '100%', height: '10px' }}
          >
            <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
              <Slider.Indicator data-testid="indicator" />
              <Slider.Thumb index={1} style={{ width: 40, height: 10 }} />
              <Slider.Thumb index={0} style={{ width: 10, height: 10 }} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const controlLeft = screen.getByTestId('control').getBoundingClientRect().left;
      const indicator = screen.getByTestId('indicator').getBoundingClientRect();

      // 20% + (0.5 - 0.2) * 10px, and 80% + (0.5 - 0.8) * 40px.
      expect(indicator.left - controlLeft).toBeCloseTo(43);
      expect(indicator.right - controlLeft).toBeCloseTo(148);
    });

    it.skipIf(isJSDOM).each([
      { name: 'horizontal ltr', orientation: 'horizontal', dir: 'ltr', startSide: 'left' },
      { name: 'horizontal rtl', orientation: 'horizontal', dir: 'rtl', startSide: 'right' },
      { name: 'vertical', orientation: 'vertical', dir: 'ltr', startSide: 'bottom' },
    ] as const)(
      'keeps $name thumbs within the control at min and max',
      async ({ orientation, dir, startSide }) => {
        const vertical = orientation === 'vertical';
        const endSide = ({ left: 'right', right: 'left', bottom: 'top' } as const)[startSide];

        function App({ value }: { value: number }) {
          return (
            <div dir={dir}>
              <DirectionProvider direction={dir}>
                <Slider.Root
                  value={value}
                  orientation={orientation}
                  thumbAlignment="edge"
                  style={vertical ? { height: '200px' } : { width: '200px' }}
                >
                  <Slider.Control
                    data-testid="control"
                    style={{
                      position: 'relative',
                      width: vertical ? '10px' : '100%',
                      height: vertical ? '100%' : '10px',
                    }}
                  >
                    <Slider.Thumb
                      data-testid="thumb"
                      style={vertical ? { width: 10, height: 40 } : { width: 40, height: 10 }}
                    />
                  </Slider.Control>
                </Slider.Root>
              </DirectionProvider>
            </div>
          );
        }

        const { setProps } = await render(<App value={0} />);
        const control = screen.getByTestId('control');
        const thumb = screen.getByTestId('thumb');

        expect(thumb.getBoundingClientRect()[startSide]).toBeCloseTo(
          control.getBoundingClientRect()[startSide],
        );

        await setProps({ value: 100 });

        expect(thumb.getBoundingClientRect()[endSide]).toBeCloseTo(
          control.getBoundingClientRect()[endSide],
        );
      },
    );

    it.skipIf(isJSDOM)('recomputes inset positions when the control resizes', async () => {
      function App({ width }: { width: number }) {
        return (
          <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width }}>
            <Slider.Control
              data-testid="control"
              style={{ position: 'relative', width: '100%', height: '10px' }}
            >
              <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                <Slider.Thumb data-testid="thumb" style={{ width: '40px', height: '10px' }} />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      // StrictMode re-runs effects after the control's ref attaches, which hides a missing observer.
      const { setProps } = await render(<App width={200} />, { strict: false });

      const control = screen.getByTestId('control');
      const thumb = screen.getByTestId('thumb');
      const getThumbStartGap = () =>
        thumb.getBoundingClientRect().left - control.getBoundingClientRect().left;

      await waitFor(() => {
        expect(getThumbStartGap()).toBeCloseTo(0);
      });

      await setProps({ width: 600 });

      expect(control.getBoundingClientRect().width).toBe(600);
      await waitFor(() => {
        expect(getThumbStartGap()).toBeCloseTo(0);
      });
    });

    it.skipIf(isJSDOM)('recomputes inset positions when the value changes', async () => {
      await render(
        <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width: '200px' }}>
          <Slider.Control
            data-testid="control"
            style={{ position: 'relative', width: '100%', height: '10px' }}
          >
            <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
              <Slider.Thumb data-testid="thumb" style={{ width: '40px', height: '10px' }} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const control = screen.getByTestId('control');
      const thumb = screen.getByTestId('thumb');
      const getThumbStartGap = () =>
        thumb.getBoundingClientRect().left - control.getBoundingClientRect().left;
      const getThumbEndGap = () =>
        control.getBoundingClientRect().right - thumb.getBoundingClientRect().right;

      await waitFor(() => {
        expect(getThumbStartGap()).toBeCloseTo(0);
      });
      // Let the ResizeObserver deliver its initial callback, so it can't recompute after the key press.
      await waitForResizeObserver();

      const slider = screen.getByRole('slider');
      await act(async () => {
        slider.focus();
      });
      fireEvent.keyDown(slider, { key: 'End' });

      expect(slider).toHaveAttribute('aria-valuenow', '100');
      await waitFor(() => {
        expect(getThumbEndGap()).toBeCloseTo(0);
      });
    });

    it.skipIf(isJSDOM)('hides the thumb when min and max become equal', async () => {
      function App({ max }: { max: number }) {
        return (
          <Slider.Root value={0} min={0} max={max} thumbAlignment="edge" style={{ width: '200px' }}>
            <Slider.Control style={{ position: 'relative', width: '100%', height: '10px' }}>
              <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                <Slider.Thumb data-testid="thumb" style={{ width: '40px', height: '10px' }} />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        );
      }

      const { setProps } = await render(<App max={100} />);
      const thumb = screen.getByTestId('thumb');

      await waitFor(() => {
        expect(thumb.style.visibility).toBe('');
      });

      await expect(() => setProps({ max: 0 })).toWarnDev(
        'Base UI: Slider `max` must be greater than `min`.',
      );

      await waitFor(() => {
        expect(thumb.style.visibility).toBe('hidden');
      });
    });

    it.skipIf(isJSDOM).each([
      { name: 'with a resize', nextWidth: 600 },
      { name: 'without a resize', nextWidth: 200 },
    ])(
      'moves the indicator end to a thumb that becomes the last thumb ($name)',
      async ({ nextWidth }) => {
        function App({ value, width }: { value: number[]; width: number }) {
          return (
            <Slider.Root value={value} thumbAlignment="edge" style={{ width }}>
              <Slider.Control
                data-testid="control"
                style={{ position: 'relative', width: '100%', height: '10px' }}
              >
                <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                  <Slider.Indicator data-testid="indicator" />
                  {value.map((thumbValue, index) => (
                    <Slider.Thumb
                      key={index}
                      index={index}
                      data-testid={`thumb-${index}`}
                      style={{ width: thumbValue / 2, height: 10 }}
                    />
                  ))}
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          );
        }

        const { setProps } = await render(<App value={[20, 40, 80]} width={200} />);

        const control = screen.getByTestId('control');
        const indicator = screen.getByTestId('indicator');
        const getIndicatorEnd = () =>
          indicator.getBoundingClientRect().right - control.getBoundingClientRect().left;
        const getThumbCenter = (thumb: HTMLElement) => {
          const rect = thumb.getBoundingClientRect();
          return rect.left + rect.width / 2 - control.getBoundingClientRect().left;
        };

        await waitFor(() => {
          expect(getIndicatorEnd()).toBeCloseTo(getThumbCenter(screen.getByTestId('thumb-2')));
        });
        // Let the ResizeObserver deliver its initial callback, so it can't recompute after the update.
        await waitForResizeObserver();

        await setProps({ value: [20, 40], width: nextWidth });

        expect(screen.queryByTestId('thumb-2')).toBe(null);
        const thumb = screen.getByTestId('thumb-1');
        await waitFor(() => {
          expect(getIndicatorEnd()).toBeCloseTo(getThumbCenter(thumb));
        });
      },
    );

    it.skipIf(isJSDOM)(
      'moves the indicator start to a thumb that becomes the first thumb',
      async () => {
        function App({ value }: { value: number[] }) {
          return (
            <Slider.Root value={value} thumbAlignment="edge" style={{ width: '200px' }}>
              <Slider.Control
                data-testid="control"
                style={{ position: 'relative', width: '100%', height: '10px' }}
              >
                <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                  <Slider.Indicator data-testid="indicator" />
                  {value.map((thumbValue, index) => (
                    <Slider.Thumb
                      key={thumbValue}
                      index={index}
                      data-testid={`thumb-${thumbValue}`}
                      style={{ width: thumbValue / 2, height: 10 }}
                    />
                  ))}
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          );
        }

        const { setProps } = await render(<App value={[20, 40, 80]} />);

        const control = screen.getByTestId('control');
        const indicator = screen.getByTestId('indicator');
        const getIndicatorStart = () =>
          indicator.getBoundingClientRect().left - control.getBoundingClientRect().left;
        const getThumbCenter = (thumb: HTMLElement) => {
          const rect = thumb.getBoundingClientRect();
          return rect.left + rect.width / 2 - control.getBoundingClientRect().left;
        };

        await waitFor(() => {
          expect(getIndicatorStart()).toBeCloseTo(getThumbCenter(screen.getByTestId('thumb-20')));
        });
        // Let the ResizeObserver deliver its initial callback, so it can't recompute after the update.
        await waitForResizeObserver();

        await setProps({ value: [40, 80] });

        expect(screen.queryByTestId('thumb-20')).toBe(null);
        const thumb = screen.getByTestId('thumb-40');
        await waitFor(() => {
          expect(getIndicatorStart()).toBeCloseTo(getThumbCenter(thumb));
        });
      },
    );

    describe.skipIf(isJSDOM)('updates inset positions before the next paint', () => {
      async function renderEdgeSlider() {
        await render(
          <div data-testid="wrapper">
            <Slider.Root defaultValue={0} thumbAlignment="edge" style={{ width: '200px' }}>
              <Slider.Control
                data-testid="control"
                style={{ position: 'relative', width: '100%', height: '10px' }}
              >
                <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                  <Slider.Thumb data-testid="thumb" style={{ width: '40px', height: '10px' }} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </div>,
        );

        const control = screen.getByTestId('control');
        const thumb = screen.getByTestId('thumb');

        await waitFor(() => {
          expect(thumb.getBoundingClientRect().left - control.getBoundingClientRect().left).toBe(0);
        });
        await waitForResizeObserver();

        return { control, thumb };
      }

      // Observers are notified in creation order before paint, so this callback sees what's painted.
      function readThumbOnNextResize(control: HTMLElement, thumb: HTMLElement) {
        return new Promise<{ startGap: number; visibility: string }>((resolve) => {
          const observer = new ResizeObserver(() => {
            const controlRect = control.getBoundingClientRect();
            if (controlRect.width === 0) {
              return;
            }
            observer.disconnect();
            resolve({
              startGap: thumb.getBoundingClientRect().left - controlRect.left,
              visibility: thumb.style.visibility,
            });
          });
          observer.observe(control);
        });
      }

      it('after the control resizes', async () => {
        const { control, thumb } = await renderEdgeSlider();
        const painted = readThumbOnNextResize(control, thumb);

        control.parentElement!.style.width = '600px';
        await waitForResizeObserver();

        expect(await painted).toEqual({ startGap: 0, visibility: '' });
      });

      it('after the slider is shown again with an inset transition', async () => {
        const { control, thumb } = await renderEdgeSlider();
        const wrapper = screen.getByTestId('wrapper');
        thumb.style.transition = 'inset 150ms linear';

        wrapper.style.display = 'none';
        await waitForResizeObserver();
        expect(control.getBoundingClientRect().width).toBe(0);

        const painted = readThumbOnNextResize(control, thumb);
        wrapper.style.display = '';
        await waitForResizeObserver();

        expect(await painted).toEqual({ startGap: 0, visibility: '' });
      });
    });
  });

  /**
   * Browser tests render with 1024px width by default, so most tests here set
   * the component to `width: 100px` to make the asserted values more readable.
   */
  describe.skipIf(isJSDOM || isWebKit)('positioning styles', () => {
    describe('positions the thumb when dragged', () => {
      it('single thumb', async () => {
        await render(
          <Slider.Root
            style={{
              width: '1000px',
            }}
          >
            <Slider.Control data-testid="control">
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb data-testid="thumb" />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>,
        );

        const sliderControl = screen.getByTestId('control');

        const thumbStyles = getComputedStyle(screen.getByTestId('thumb'));

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
          getHorizontalSliderRect(1000),
        );

        fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 20, 0));
        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 199, 0));
        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 199, 0));

        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 199, 0));

        expect(thumbStyles.getPropertyValue('left')).toBe('200px');
        fireTouch(document.body, 'touchend', createTouch(sliderControl, 0, 0));
        expect(thumbStyles.getPropertyValue('left')).toBe('200px');
      });

      it('multiple thumbs', async () => {
        await render(
          <Slider.Root
            defaultValue={[20, 40]}
            style={{
              width: '1000px',
            }}
          >
            <Slider.Control data-testid="control">
              <Slider.Track>
                <Slider.Indicator />
                <Slider.Thumb data-testid="thumb" />
                <Slider.Thumb data-testid="thumb" />
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>,
        );

        const sliderControl = screen.getByTestId('control');

        const computedStyles = {
          thumb1: getComputedStyle(screen.getAllByTestId('thumb')[0]),
          thumb2: getComputedStyle(screen.getAllByTestId('thumb')[1]),
        };

        vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
          getHorizontalSliderRect(1000),
        );

        fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 400, 0));
        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 699, 0));
        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 699, 0));

        fireTouch(document.body, 'touchmove', createTouch(sliderControl, 699, 0));

        expect(computedStyles.thumb2.getPropertyValue('left')).toBe('700px');
        fireTouch(document.body, 'touchend', createTouch(sliderControl, 0, 0));
        expect(computedStyles.thumb1.getPropertyValue('left')).toBe('200px');
        expect(computedStyles.thumb2.getPropertyValue('left')).toBe('700px');
      });

      describe('prop: thumbCollisionBehavior', () => {
        function getSliderValues() {
          return screen
            .getAllByRole('slider')
            .map((input) => Number(input.getAttribute('aria-valuenow')));
        }

        it('prevents thumbs from passing each other when set to "none"', async () => {
          await render(
            <Slider.Root
              defaultValue={[20, 40]}
              thumbCollisionBehavior="none"
              style={{
                width: '1000px',
              }}
            >
              <Slider.Control data-testid="control">
                <Slider.Track>
                  <Slider.Indicator />
                  <Slider.Thumb index={0} data-testid="thumb1" />
                  <Slider.Thumb index={1} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>,
          );

          const sliderControl = screen.getByTestId('control');

          vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
            getHorizontalSliderRect(1000),
          );

          fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 200, 0));
          fireTouch(document.body, 'touchmove', createTouch(sliderControl, 600, 0));
          fireTouch(document.body, 'touchend', createTouch(sliderControl, 600, 0));

          expect(getSliderValues()).toEqual([40, 40]);
        });

        it('pushes adjacent thumbs forward when set to "push"', async () => {
          await render(
            <Slider.Root
              defaultValue={[20, 40]}
              thumbCollisionBehavior="push"
              style={{
                width: '1000px',
              }}
            >
              <Slider.Control data-testid="control">
                <Slider.Track>
                  <Slider.Indicator />
                  <Slider.Thumb index={0} data-testid="thumb1" />
                  <Slider.Thumb index={1} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>,
          );

          const sliderControl = screen.getByTestId('control');

          vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
            getHorizontalSliderRect(1000),
          );

          fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 200, 0));
          fireTouch(document.body, 'touchmove', createTouch(sliderControl, 650, 0));
          fireTouch(document.body, 'touchend', createTouch(sliderControl, 650, 0));

          expect(getSliderValues()).toEqual([65, 65]);
        });

        it('allows thumbs to swap when set to "swap"', async () => {
          await render(
            <Slider.Root
              defaultValue={[20, 40]}
              thumbCollisionBehavior="swap"
              style={{
                width: '1000px',
              }}
            >
              <Slider.Control data-testid="control">
                <Slider.Track>
                  <Slider.Indicator />
                  <Slider.Thumb index={0} data-testid="thumb1" />
                  <Slider.Thumb index={1} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>,
          );

          const sliderControl = screen.getByTestId('control');

          vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
            getHorizontalSliderRect(1000),
          );

          fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 200, 0));
          fireTouch(document.body, 'touchmove', createTouch(sliderControl, 700, 0));
          fireTouch(document.body, 'touchend', createTouch(sliderControl, 700, 0));

          expect(getSliderValues()).toEqual([40, 70]);
        });

        it('maintains minimum steps between values when swapping', async () => {
          await render(
            <Slider.Root
              defaultValue={[20, 40, 60]}
              minStepsBetweenValues={10}
              thumbCollisionBehavior="swap"
              style={{
                width: '1000px',
              }}
            >
              <Slider.Control data-testid="control">
                <Slider.Track>
                  <Slider.Indicator />
                  <Slider.Thumb index={0} data-testid="thumb1" />
                  <Slider.Thumb index={1} />
                  <Slider.Thumb index={2} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>,
          );

          const sliderControl = screen.getByTestId('control');

          vi.spyOn(sliderControl, 'getBoundingClientRect').mockImplementation(() =>
            getHorizontalSliderRect(1000),
          );

          fireTouch(sliderControl, 'touchstart', createTouch(sliderControl, 200, 0));
          fireTouch(sliderControl, 'touchmove', createTouch(sliderControl, 500, 0));
          fireTouch(sliderControl, 'touchmove', createTouch(sliderControl, 550, 0));
          fireTouch(sliderControl, 'touchmove', createTouch(sliderControl, 800, 0));
          fireTouch(sliderControl, 'touchend', createTouch(sliderControl, 800, 0));

          expect(getSliderValues()).toEqual([30, 50, 80]);
        });
      });
    });

    describe('positions the thumb when the controlled value changes externally', () => {
      it('single thumb', async () => {
        function App() {
          const [val, setVal] = React.useState(20);
          return (
            <React.Fragment>
              <button onClick={() => setVal(55)} />
              <Slider.Root
                value={val}
                onValueChange={(newVal) => setVal(newVal as number)}
                style={{
                  width: '100px',
                }}
              >
                <Slider.Control data-testid="control">
                  <Slider.Track>
                    <Slider.Indicator />
                    <Slider.Thumb data-testid="thumb" />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>
            </React.Fragment>
          );
        }
        await render(<App />);

        const thumbStyles = getComputedStyle(screen.getByTestId('thumb'));
        expect(thumbStyles.getPropertyValue('left')).toBe('20px');

        fireEvent.click(screen.getByRole('button'));
        expect(thumbStyles.getPropertyValue('left')).toBe('55px');
      });

      it('multiple thumbs', async () => {
        function App() {
          const [val, setVal] = React.useState([20, 50]);
          return (
            <React.Fragment>
              <button onClick={() => setVal([33, 72])} />
              <Slider.Root
                value={val}
                onValueChange={(newVal) => setVal(newVal as number[])}
                style={{
                  width: '100px',
                }}
              >
                <Slider.Control data-testid="control">
                  <Slider.Track>
                    <Slider.Indicator />
                    <Slider.Thumb data-testid="thumb" />
                    <Slider.Thumb data-testid="thumb" />
                  </Slider.Track>
                </Slider.Control>
              </Slider.Root>
            </React.Fragment>
          );
        }
        await render(<App />);

        const computedStyles = {
          thumb1: getComputedStyle(screen.getAllByTestId('thumb')[0]),
          thumb2: getComputedStyle(screen.getAllByTestId('thumb')[1]),
        };

        expect(computedStyles.thumb1.getPropertyValue('left')).toBe('20px');
        expect(computedStyles.thumb2.getPropertyValue('left')).toBe('50px');

        fireEvent.click(screen.getByRole('button'));
        expect(computedStyles.thumb1.getPropertyValue('left')).toBe('33px');
        expect(computedStyles.thumb2.getPropertyValue('left')).toBe('72px');
      });
    });

    it('thumb should not go out of bounds when the controlled value goes out of bounds', async () => {
      function App() {
        const [val, setVal] = React.useState(50);
        return (
          <React.Fragment>
            <button onClick={() => setVal(119.9)}>max</button>
            <button onClick={() => setVal(-7.31)}>min</button>
            <Slider.Root
              value={val}
              onValueChange={setVal}
              min={0}
              max={100}
              style={{ width: '100px' }}
            >
              <Slider.Control data-testid="control">
                <Slider.Track>
                  <Slider.Indicator />
                  <Slider.Thumb data-testid="thumb" />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          </React.Fragment>
        );
      }
      const { user } = await render(<App />);

      const thumbStyles = getComputedStyle(screen.getByTestId('thumb'));
      expect(thumbStyles.getPropertyValue('left')).toBe('50px');

      await user.click(screen.getByRole('button', { name: 'max' }));
      expect(thumbStyles.getPropertyValue('left')).toBe('100px');

      await user.click(screen.getByRole('button', { name: 'min' }));
      expect(thumbStyles.getPropertyValue('left')).toBe('0px');
    });
  });

  function EdgeAlignedSlider() {
    return (
      <Slider.Root defaultValue={30} thumbAlignment="edge" style={{ width: 100 }}>
        <Slider.Value />
        <Slider.Control data-testid="control">
          <Slider.Track>
            <Slider.Indicator data-testid="indicator" />
            <Slider.Thumb data-testid="thumb" style={{ width: 10 }} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
    );
  }

  // Only the server export embeds the script. The browser tests exercise its layout effects.
  it.skipIf(!isJSDOM)('inlines the edge-aligned thumb script in the server markup', () => {
    renderToString(<EdgeAlignedSlider />);

    expect(prehydrationScript).toMatch(/\S/);
    expect(screen.getByTestId('thumb').querySelector('script')?.textContent).toBe(
      prehydrationScript,
    );
  });

  describe.skipIf(isJSDOM)('server-side rendering', () => {
    it('single thumb', async () => {
      await renderToString(
        <Slider.Root
          defaultValue={30}
          style={{
            width: '100px',
          }}
        >
          <Slider.Value />
          <Slider.Control>
            <Slider.Track>
              <Slider.Indicator />
              <Slider.Thumb data-testid="thumb" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      expect(getComputedStyle(screen.getByTestId('thumb')).getPropertyValue('left')).toBe('30px');
    });

    it('positions an edge-aligned thumb and indicator before hydration', () => {
      renderToString(<EdgeAlignedSlider />);

      const thumb = screen.getByTestId('thumb');
      const indicator = screen.getByTestId('indicator');
      // A streamed thumb can paint before its script runs.
      expect(getComputedStyle(thumb).visibility).toBe('hidden');
      expect(getComputedStyle(indicator).visibility).toBe('hidden');

      // The browser export stubs the script. Execute the server build in the
      // rendered slot so document.currentScript points to the right thumb.
      const executable = document.createElement('script');
      executable.textContent = prehydrationScript;
      const slot = thumb.querySelector('script');
      expect(slot).not.toBe(null);
      slot!.replaceWith(executable);

      // 5px inset + 30% of the remaining 90px.
      const { left } = screen.getByTestId('control').getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      expect((thumbRect.left + thumbRect.right) / 2 - left).toBeCloseTo(32);
      expect(indicator.getBoundingClientRect().right - left).toBeCloseTo(32);
      expect(getComputedStyle(thumb).visibility).toBe('visible');
      expect(getComputedStyle(indicator).visibility).toBe('visible');
    });

    it('hides edge-client-only parts until hydration without emitting a script', async () => {
      const { container, hydrate } = await renderToString(
        <Slider.Root defaultValue={0} thumbAlignment="edge-client-only">
          <Slider.Control data-testid="control" style={{ position: 'relative', width: 100 }}>
            <Slider.Indicator data-testid="indicator" />
            <Slider.Thumb data-testid="thumb" style={{ width: 20, height: 10 }} />
          </Slider.Control>
        </Slider.Root>,
      );

      // eslint-disable-next-line testing-library/no-container -- script elements have no accessible role
      expect(container.querySelector('script')).toBe(null);
      const thumb = screen.getByTestId('thumb');
      const indicator = screen.getByTestId('indicator');
      expect(thumb.style.visibility).toBe('hidden');
      expect(indicator.style.visibility).toBe('hidden');

      await hydrate();

      expect(thumb.style.visibility).toBe('');
      expect(indicator.style.visibility).toBe('');
      expect(thumb.getBoundingClientRect().left).toBeCloseTo(
        screen.getByTestId('control').getBoundingClientRect().left,
      );
      expect(indicator.getBoundingClientRect().width).toBeCloseTo(10);
    });

    it('multiple thumbs', async () => {
      renderToString(
        <Slider.Root
          defaultValue={[30, 40]}
          style={{
            width: '100px',
          }}
        >
          <Slider.Value />
          <Slider.Control>
            <Slider.Track>
              <Slider.Thumb index={0} data-testid="thumb" />
              <Slider.Thumb index={1} data-testid="thumb" />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      );

      const [thumb0, thumb1] = Array.from(await screen.findAllByTestId('thumb'));

      expect(getComputedStyle(thumb0).getPropertyValue('left')).toBe('30px');
      expect(getComputedStyle(thumb1).getPropertyValue('left')).toBe('40px');
    });
  });
});
