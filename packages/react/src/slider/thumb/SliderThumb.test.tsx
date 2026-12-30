import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Slider } from '@base-ui/react/slider';
import { Field } from '@base-ui/react/field';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  mergeRefs,
  mockRuntimeLocale,
  fireTouch,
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
    async function waitForFrames() {
      await act(async () => {
        await new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        });
      });
    }

    it.skipIf(isJSDOM).each([{ strict: true }, { strict: false }])(
      'recomputes inset positions when the slider becomes visible (strict: $strict)',
      async ({ strict }) => {
        function App() {
          const [visible, setVisible] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setVisible(true)}>
                show
              </button>
              <div style={{ display: visible ? 'block' : 'none' }}>
                <Slider.Root defaultValue={30} thumbAlignment="edge" style={{ width: '100px' }}>
                  <Slider.Control
                    data-testid="control"
                    style={{ position: 'relative', width: '100%', height: '10px' }}
                  >
                    <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                      <Slider.Indicator data-testid="indicator" />
                      <Slider.Thumb data-testid="thumb" style={{ width: '10px', height: '10px' }} />
                    </Slider.Track>
                  </Slider.Control>
                </Slider.Root>
              </div>
            </React.Fragment>
          );
        }

        const { user } = await render(<App />, { strict });

        const thumb = screen.getByTestId('thumb');
        const indicator = screen.getByTestId('indicator');
        // Read the thumb and indicator together so each poll checks one consistent snapshot.
        const getInsetStyles = () => ({
          thumbVisibility: thumb.style.visibility,
          thumbPosition: thumb.style.getPropertyValue('--position'),
          indicatorVisibility: indicator.style.visibility,
          indicatorStartPosition: indicator.style.getPropertyValue('--start-position'),
        });

        await waitFor(() => {
          expect(getInsetStyles()).toEqual({
            thumbVisibility: 'hidden',
            thumbPosition: '0%',
            indicatorVisibility: 'hidden',
            indicatorStartPosition: '0%',
          });
        });

        await user.click(screen.getByRole('button', { name: 'show' }));

        await waitFor(() => {
          expect(getInsetStyles()).toEqual({
            thumbVisibility: '',
            thumbPosition: '32%',
            indicatorVisibility: '',
            indicatorStartPosition: '32%',
          });
        });
      },
    );

    it.skipIf(isJSDOM).each([{ strict: true }, { strict: false }])(
      'recomputes range inset positions when the slider becomes visible (strict: $strict)',
      async ({ strict }) => {
        function App() {
          const [visible, setVisible] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setVisible(true)}>
                show
              </button>
              <div style={{ display: visible ? 'block' : 'none' }}>
                <Slider.Root
                  defaultValue={[30, 70]}
                  thumbAlignment="edge"
                  style={{ width: '100px' }}
                >
                  <Slider.Control
                    data-testid="control"
                    style={{ position: 'relative', width: '100%', height: '10px' }}
                  >
                    <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                      <Slider.Indicator data-testid="indicator" />
                      <Slider.Thumb
                        data-testid="start-thumb"
                        style={{ width: '10px', height: '10px' }}
                      />
                      <Slider.Thumb
                        data-testid="end-thumb"
                        style={{ width: '10px', height: '10px' }}
                      />
                    </Slider.Track>
                  </Slider.Control>
                </Slider.Root>
              </div>
            </React.Fragment>
          );
        }

        const { user } = await render(<App />, { strict });

        const startThumb = screen.getByTestId('start-thumb');
        const endThumb = screen.getByTestId('end-thumb');
        const indicator = screen.getByTestId('indicator');
        // Read the thumbs and indicator together so each poll checks one consistent snapshot.
        const getInsetStyles = () => ({
          startThumbVisibility: startThumb.style.visibility,
          startThumbPosition: startThumb.style.getPropertyValue('--position'),
          endThumbVisibility: endThumb.style.visibility,
          endThumbPosition: endThumb.style.getPropertyValue('--position'),
          indicatorVisibility: indicator.style.visibility,
          indicatorStartPosition: indicator.style.getPropertyValue('--start-position'),
          indicatorRelativeSize: indicator.style.getPropertyValue('--relative-size'),
        });

        await waitFor(() => {
          expect(getInsetStyles()).toEqual({
            startThumbVisibility: 'hidden',
            startThumbPosition: '0%',
            endThumbVisibility: 'hidden',
            endThumbPosition: '0%',
            indicatorVisibility: 'hidden',
            indicatorStartPosition: '0%',
            indicatorRelativeSize: '0%',
          });
        });

        await user.click(screen.getByRole('button', { name: 'show' }));

        await waitFor(() => {
          expect(getInsetStyles()).toEqual({
            startThumbVisibility: '',
            startThumbPosition: '32%',
            endThumbVisibility: '',
            endThumbPosition: '68%',
            indicatorVisibility: '',
            indicatorStartPosition: '32%',
            indicatorRelativeSize: '36%',
          });
        });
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
      await waitForFrames();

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
                  {value.map((_, index) => (
                    <Slider.Thumb
                      key={index}
                      index={index}
                      data-testid={`thumb-${index}`}
                      style={{ width: '40px', height: '10px' }}
                    />
                  ))}
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          );
        }

        const { setProps } = await render(<App value={[20, 50, 80]} width={200} />);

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
        await waitForFrames();

        await setProps({ value: [20, 50], width: nextWidth });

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
                      style={{ width: '40px', height: '10px' }}
                    />
                  ))}
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          );
        }

        const { setProps } = await render(<App value={[20, 50, 80]} />);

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
        await waitForFrames();

        await setProps({ value: [50, 80] });

        expect(screen.queryByTestId('thumb-20')).toBe(null);
        const thumb = screen.getByTestId('thumb-50');
        await waitFor(() => {
          expect(getIndicatorStart()).toBeCloseTo(getThumbCenter(thumb));
        });
      },
    );

    it.skipIf(isJSDOM)(
      'disconnects its ResizeObserver when the slider unmounts during the mount measurement',
      async () => {
        const proto = ResizeObserver.prototype;
        const originalObserve = proto.observe;
        const originalDisconnect = proto.disconnect;
        const observedTargets = new Map<ResizeObserver, Element[]>();
        const disconnected = new Set<ResizeObserver>();
        vi.spyOn(proto, 'observe').mockImplementation(function observe(
          this: ResizeObserver,
          target: Element,
          options?: ResizeObserverOptions,
        ) {
          observedTargets.set(this, [...(observedTargets.get(this) ?? []), target]);
          return originalObserve.call(this, target, options);
        });
        vi.spyOn(proto, 'disconnect').mockImplementation(function disconnect(this: ResizeObserver) {
          disconnected.add(this);
          return originalDisconnect.call(this);
        });

        const handleShown = vi.fn();

        // Unmounts the slider from a layout effect once the indicator is positioned,
        // which happens inside the mount measurement's synchronous flush.
        function UnmountOnShow(props: React.ComponentProps<'div'> & { onShown: () => void }) {
          const { onShown, ...other } = props;
          const shown = other.style?.visibility !== 'hidden';
          React.useLayoutEffect(() => {
            if (shown) {
              onShown();
            }
          }, [shown, onShown]);
          return <div {...other} />;
        }

        function App() {
          const [mounted, setMounted] = React.useState(true);
          const onShown = React.useCallback(() => {
            handleShown();
            setMounted(false);
          }, []);

          if (!mounted) {
            return null;
          }

          return (
            <Slider.Root defaultValue={30} thumbAlignment="edge" style={{ width: '200px' }}>
              <Slider.Control
                data-testid="control"
                style={{ position: 'relative', width: '100%', height: '10px' }}
              >
                <Slider.Track style={{ position: 'relative', width: '100%', height: '10px' }}>
                  <Slider.Indicator
                    render={(props) => <UnmountOnShow {...props} onShown={onShown} />}
                  />
                  <Slider.Thumb style={{ width: '40px', height: '10px' }} />
                </Slider.Track>
              </Slider.Control>
            </Slider.Root>
          );
        }

        await render(<App />, { strict: false });
        await waitForFrames();

        expect(handleShown).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('control')).toBe(null);

        const controlObservers = [...observedTargets].filter(([, targets]) =>
          targets.some((target) => target.getAttribute('data-testid') === 'control'),
        );
        expect(controlObservers.filter(([observer]) => !disconnected.has(observer))).toEqual([]);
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
        // Let the slider's ResizeObserver deliver its initial callback.
        await waitForFrames();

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
        await waitForFrames();

        expect(await painted).toEqual({ startGap: 0, visibility: '' });
      });

      it('after the slider is shown again', async () => {
        const { control, thumb } = await renderEdgeSlider();
        const wrapper = screen.getByTestId('wrapper');

        wrapper.style.display = 'none';
        await waitForFrames();
        expect(control.getBoundingClientRect().width).toBe(0);

        const painted = readThumbOnNextResize(control, thumb);
        wrapper.style.display = '';
        await waitForFrames();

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
        <Slider.Control>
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
      // The browser export stubs the script. Execute the server build in the
      // rendered slot so document.currentScript points to the right thumb.
      const executable = document.createElement('script');
      executable.textContent = prehydrationScript;
      const slot = thumb.querySelector('script');
      expect(slot).not.toBe(null);
      slot!.replaceWith(executable);

      // 5px inset + 30% of the remaining 90px.
      expect(thumb.style.getPropertyValue('--position')).toBe('32%');
      expect(indicator.style.getPropertyValue('--start-position')).toBe('32%');
      expect(thumb.style.visibility).toBe('');
      expect(indicator.style.visibility).toBe('');
    });

    it('renders a single pre-hydration script with the last thumb', async () => {
      const { container } = await renderToString(
        <Slider.Root
          defaultValue={[30, 40]}
          thumbAlignment="edge"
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

      // eslint-disable-next-line testing-library/no-container -- script elements have no accessible role
      const scripts = container.querySelectorAll('script');
      expect(scripts).toHaveLength(1);

      // The script must render with the last thumb so all preceding thumbs are already in the DOM.
      const thumbs = await screen.findAllByTestId('thumb');
      expect(thumbs[thumbs.length - 1].contains(scripts[0])).toBe(true);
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
