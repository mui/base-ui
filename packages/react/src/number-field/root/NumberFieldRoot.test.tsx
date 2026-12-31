import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, screen, fireEvent, flushMicrotasks, waitFor } from '@mui/internal-test-utils';
import { NumberField as NumberFieldBase } from '@base-ui/react/number-field';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';
import {
  createRenderer,
  describeConformance,
  hiddenInputSizeTests,
  isJSDOM,
  pasteText,
} from '#test-utils';
import { REASONS } from '../../internals/reasons';

describe('<NumberField />', () => {
  const { render } = createRenderer();

  describeConformance(<NumberFieldBase.Root />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

  hiddenInputSizeTests({
    render,
    createComponent: (props) => (
      <NumberFieldBase.Root {...props}>
        <NumberFieldBase.Input />
      </NumberFieldBase.Root>
    ),
  });

  function NumberField(props: NumberFieldBase.Root.Props) {
    return (
      <NumberFieldBase.Root {...props}>
        <NumberFieldBase.Group>
          <NumberFieldBase.Input />
          <NumberFieldBase.Increment />
          <NumberFieldBase.Decrement />
          <NumberFieldBase.ScrubArea />
        </NumberFieldBase.Group>
      </NumberFieldBase.Root>
    );
  }

  describe('prop: defaultValue', () => {
    it('should accept a number value', async () => {
      await render(<NumberField defaultValue={1} />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('1');
    });

    it('should accept an `undefined` value', async () => {
      await render(<NumberField />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('');
    });
  });

  describe('prop: value', () => {
    it('should accept a number value that can change over time', async () => {
      const { rerender } = await render(<NumberField value={1} />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('1');
      await rerender(<NumberField value={2} />);
      expect(input).toHaveValue('2');
    });

    it('should accept an `undefined` value', async () => {
      await render(<NumberField />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('');
    });

    it('should accept a `null` value', async () => {
      await render(<NumberField value={null} />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('');
    });

    it('should be `null` when the input is empty but not trimmed', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField value={1} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '  ' } });
      expect(onValueChange.mock.calls[0][0]).toBe(null);
    });
  });

  describe('parent updates while editing', () => {
    it.each([
      {
        name: 'while handling the edit',
        useClampedValue: () => {
          const [value, setValue] = React.useState<number | null>(20);
          return [value, (next: number | null) => setValue(next && Math.max(next, 10))] as const;
        },
      },
      {
        name: 'in an effect',
        useClampedValue: () => {
          const [value, setValue] = React.useState<number | null>(20);
          React.useEffect(() => {
            setValue((prev) => prev && Math.max(prev, 10));
          }, [value]);
          return [value, setValue] as const;
        },
      },
      {
        name: 'late',
        useClampedValue: () => {
          const [value, setValue] = React.useState<number | null>(20);
          const setLate = (next: number | null) => {
            setTimeout(() => setValue(next && Math.max(next, 10)), 10);
          };
          return [value, setLate] as const;
        },
      },
    ])('keeps the typed text when the parent clamps $name', async ({ useClampedValue }) => {
      const onValueCommitted = vi.fn();
      function App() {
        const [value, setValue] = useClampedValue();
        return (
          <div>
            <NumberField
              value={value}
              onValueChange={setValue}
              onValueCommitted={onValueCommitted}
            />
            <output>{value}</output>
          </div>
        );
      }

      const { user } = await render(<App />);
      const input = screen.getByRole('textbox');
      await user.click(input);
      await user.clear(input);
      await user.keyboard('1');
      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('10');
      });
      expect(input).toHaveValue('1');

      await user.keyboard('5');
      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('15');
      });
      await user.tab();
      expect(input).toHaveValue('15');
      expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([15]);
    });

    it('keeps the typed text when the parent mirrors each value late', async () => {
      const { setProps } = await render(<NumberField value={null} />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '1' } });
      fireEvent.change(input, { target: { value: '12' } });

      await setProps({ value: 1 });
      expect(input).toHaveValue('12');

      await setProps({ value: 12 });
      expect(input).toHaveValue('12');
    });
  });

  it('blocks submission when step mismatch occurs', async () => {
    await render(
      <form data-testid="form">
        <NumberFieldBase.Root name="quantity" min={0} step={0.1}>
          <NumberFieldBase.Group>
            <NumberFieldBase.Input />
          </NumberFieldBase.Group>
        </NumberFieldBase.Root>
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '0.11' } });

    const hiddenInput = document.querySelector(
      'input[type="number"][name="quantity"]',
    ) as HTMLInputElement;
    expect(hiddenInput).not.toBe(null);
    expect(hiddenInput.validity.stepMismatch).toBe(true);

    const form = screen.getByTestId<HTMLFormElement>('form');
    expect(form.checkValidity()).toBe(false);
  });

  it.skipIf(isJSDOM)('blocks submission when step mismatch occurs with default step', async () => {
    await render(
      <form data-testid="form">
        <NumberFieldBase.Root name="quantity" min={0}>
          <NumberFieldBase.Group>
            <NumberFieldBase.Input />
          </NumberFieldBase.Group>
        </NumberFieldBase.Root>
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '0.11' } });

    const hiddenInput = document.querySelector(
      'input[type="number"][name="quantity"]',
    ) as HTMLInputElement;
    expect(hiddenInput).not.toBe(null);
    expect(hiddenInput.validity.stepMismatch).toBe(true);

    const form = screen.getByTestId<HTMLFormElement>('form');
    expect(form.checkValidity()).toBe(false);
  });

  it('does not block submission when step="any"', async () => {
    await render(
      <form data-testid="form">
        <NumberFieldBase.Root name="quantity" min={0} step="any">
          <NumberFieldBase.Group>
            <NumberFieldBase.Input />
          </NumberFieldBase.Group>
        </NumberFieldBase.Root>
        <button type="submit">Submit</button>
      </form>,
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '0.11' } });

    const hiddenInput = document.querySelector(
      'input[type="number"][name="quantity"]',
    ) as HTMLInputElement;
    expect(hiddenInput).not.toBe(null);
    expect(hiddenInput.validity.stepMismatch).toBe(false);

    const form = screen.getByTestId<HTMLFormElement>('form');
    expect(form.checkValidity()).toBe(true);
  });

  describe('prop: onValueChange', () => {
    it('should be called when the value changes', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(1);
        return (
          <NumberField
            value={value}
            onValueChange={(val) => {
              onValueChange(val);
              setValue(val);
            }}
          />
        );
      }
      await render(<App />);
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '2' } });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(2);
    });

    it('should be called with a number when transitioning from `null`', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(val) => {
              onValueChange(val);
              setValue(val);
            }}
          />
        );
      }
      await render(<App />);
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '5' } });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(5);
    });

    it('should be called with `null` when empty and transitioning from a number', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <NumberField
            value={value}
            onValueChange={(val) => {
              onValueChange(val);
              setValue(val);
            }}
          />
        );
      }
      await render(<App />);
      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '' } });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(null);
    });

    it('includes the reason for parseable typing', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '12' } });

      expect(onValueChange).toHaveBeenCalledTimes(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe(REASONS.inputChange);
    });

    it('includes the reason when clearing the value', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={5} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '' } });

      expect(onValueChange).toHaveBeenCalledTimes(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe(REASONS.inputClear);
    });

    it('includes the reason for keyboard increments', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={1} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      await act(async () => {
        input.focus();
      });
      fireEvent.keyDown(input, { key: 'ArrowUp' });

      expect(onValueChange).toHaveBeenCalledTimes(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe('keyboard');
    });

    it('includes the reason for increment button presses', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={1} onValueChange={onValueChange} />);
      const incrementButton = screen.getByRole('button', { name: 'Increase' });

      fireEvent.click(incrementButton);

      expect(onValueChange.mock.calls.length).toBe(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe('increment-press');
    });

    it('includes the reason for decrement button presses', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={1} onValueChange={onValueChange} />);
      const decrementButton = screen.getByRole('button', { name: 'Decrease' });

      fireEvent.click(decrementButton);

      expect(onValueChange.mock.calls.length).toBe(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe('decrement-press');
    });

    it('includes the reason for wheel scrubbing', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField allowWheelScrub defaultValue={4} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      await act(async () => {
        input.focus();
      });
      fireEvent.wheel(input, { deltaY: -100 });

      expect(onValueChange.mock.calls.length).toBe(1);
      const [, details] = onValueChange.mock.calls[0] as [
        number | null,
        NumberFieldBase.Root.ChangeEventDetails,
      ];
      expect(details.reason).toBe('wheel');
    });
  });

  describe('typing behavior (parseable changes)', () => {
    it('fires onValueChange for each parseable change while typing', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField onValueChange={onValueChange} onValueCommitted={onValueCommitted} />,
      );
      const input = screen.getByRole('textbox');

      // Type '1' -> parseable
      fireEvent.change(input, { target: { value: '1' } });
      // Type '12' -> parseable
      fireEvent.change(input, { target: { value: '12' } });
      // Type '12.' -> parseable (treated as 12)
      fireEvent.change(input, { target: { value: '12.' } });
      // Type '12.a' -> not parseable, should not fire
      fireEvent.change(input, { target: { value: '12.a' } });

      expect(onValueChange.mock.calls.length).toBe(3);
      expect(onValueChange.mock.calls[0][0]).toBe(1);
      expect(onValueChange.mock.calls[1][0]).toBe(12);
      expect(onValueChange.mock.calls[2][0]).toBe(12);

      expect(onValueCommitted.mock.calls.length).toBe(0);
    });

    it('does not fire onValueChange for non-numeric composition/partial input', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField onValueChange={onValueChange} onValueCommitted={onValueCommitted} />,
      );
      const input = screen.getByRole('textbox');

      // Simulate IME composition of non-numeric text; intermediate values like 'ni'
      fireEvent.compositionStart(input);
      fireEvent.change(input, { target: { value: 'n' } });
      fireEvent.change(input, { target: { value: 'ni' } });
      fireEvent.compositionEnd(input);

      expect(onValueChange.mock.calls.length).toBe(0);

      // Now enter a Han numeral which is parseable
      fireEvent.change(input, { target: { value: '一' } });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(1);

      expect(onValueCommitted.mock.calls.length).toBe(0);
      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(1);
    });

    it('handles sign and decimal partials vs. parseable numbers', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField onValueChange={onValueChange} onValueCommitted={onValueCommitted} min={-10} />,
      );
      const input = screen.getByRole('textbox');

      // '-' or '.' alone aren't parseable
      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.change(input, { target: { value: '.' } });
      // '0.' is parseable (-> 0)
      fireEvent.change(input, { target: { value: '0.' } });
      fireEvent.change(input, { target: { value: '-1' } });
      fireEvent.change(input, { target: { value: '-1.5' } });

      expect(onValueChange.mock.calls.length).toBe(3);
      expect(onValueChange.mock.calls[0][0]).toBe(0);
      expect(onValueChange.mock.calls[1][0]).toBe(-1);
      expect(onValueChange.mock.calls[2][0]).toBe(-1.5);

      // No commit until blur
      expect(onValueCommitted.mock.calls.length).toBe(0);

      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(-1.5);
    });

    it('allows typing a decimal while replacing a selection', async () => {
      await render(<NumberField defaultValue={12.3} locale="en-US" />);
      const input = screen.getByRole<HTMLInputElement>('textbox');

      await act(async () => {
        input.focus();
      });

      const decimalIndex = input.value.indexOf('.');
      expect(decimalIndex).toBeGreaterThan(-1);
      await act(async () => {
        input.setSelectionRange(1, decimalIndex + 2);
      });

      const keydownResult = fireEvent.keyDown(input, { key: '.' });
      expect(keydownResult).toBe(true);
    });

    it('accepts grouping while typing and parses progressively', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      const groupSeparator =
        new Intl.NumberFormat().formatToParts(10000).find((part) => part.type === 'group')?.value ??
        '';
      expect(groupSeparator).not.toBe('');

      await render(
        <NumberField onValueChange={onValueChange} onValueCommitted={onValueCommitted} />,
      );
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '1' } }); // 1
      fireEvent.change(input, { target: { value: `1${groupSeparator}` } }); // 1 (group symbol)
      fireEvent.change(input, { target: { value: `1${groupSeparator}2` } }); // 12
      fireEvent.change(input, { target: { value: `1${groupSeparator}23` } }); // 123
      fireEvent.change(input, { target: { value: `1${groupSeparator}234` } }); // 1234

      expect(onValueChange.mock.calls.length).toBe(5);
      expect(onValueChange.mock.calls[0][0]).toBe(1);
      expect(onValueChange.mock.calls[1][0]).toBe(1);
      expect(onValueChange.mock.calls[2][0]).toBe(12);
      expect(onValueChange.mock.calls[3][0]).toBe(123);
      expect(onValueChange.mock.calls[4][0]).toBe(1234);

      expect(onValueCommitted.mock.calls.length).toBe(0);
      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(1234);
    });

    it('respects locale decimal separator while typing (de-DE)', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
          locale="de-DE"
        />,
      );
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '1' } }); // 1
      fireEvent.change(input, { target: { value: '1,' } }); // 1 (decimal separator typed)
      fireEvent.change(input, { target: { value: '1,5' } }); // 1.5

      expect(onValueChange.mock.calls.length).toBe(3);
      expect(onValueChange.mock.calls[0][0]).toBe(1);
      expect(onValueChange.mock.calls[1][0]).toBe(1);
      expect(onValueChange.mock.calls[2][0]).toBe(1.5);

      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(1.5);
    });

    it('parses percent while typing and commits canonical percent value', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
          format={{ style: 'percent' }}
        />,
      );
      const input = screen.getByRole('textbox');

      // Typing digits in percent style represents a fraction (12 -> 0.12)
      fireEvent.change(input, { target: { value: '12' } });
      // Typing with explicit percent sign also remains 0.12
      fireEvent.change(input, { target: { value: '12%' } });

      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.calls[0][0]).toBe(0.12);
      expect(onValueChange.mock.calls[1][0]).toBe(0.12);
      expect(onValueCommitted.mock.calls.length).toBe(0);

      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(0.12);
    });

    it('parses an interleaved percent sign while typing (1%2 -> 12%)', async () => {
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={0.01}
          format={{ style: 'percent' }}
          locale="en-US"
          onValueCommitted={onValueCommitted}
        />,
      );

      const input = screen.getByRole('textbox');
      expect(input).toHaveValue('1%');

      // Typing `2` after the rendered `1%` yields `1%2`, which must reformat to `12%` on blur.
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '1%2' } });
      fireEvent.blur(input);

      expect(input).toHaveValue('12%');
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(0.12);
    });

    it('accepts currency symbol while typing and parses numeric value', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD' };
      const formatter = new Intl.NumberFormat(undefined, format);
      const parts = formatter.formatToParts(12345);
      const groupSeparator = parts.find((part) => part.type === 'group')?.value ?? '';
      expect(groupSeparator).not.toBe('');

      function formatPartialValue(value: string) {
        let valueInserted = false;
        return parts
          .map((part) => {
            if (
              part.type === 'integer' ||
              part.type === 'group' ||
              part.type === 'decimal' ||
              part.type === 'fraction'
            ) {
              if (!valueInserted) {
                valueInserted = true;
                return value;
              }
              return '';
            }
            return part.value;
          })
          .join('');
      }

      await render(<NumberField onValueChange={onValueChange} format={format} />);
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: formatPartialValue('1') } });
      fireEvent.change(input, {
        target: { value: formatPartialValue(`1${groupSeparator}2`) },
      });

      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.calls[0][0]).toBe(1);
      expect(onValueChange.mock.calls[1][0]).toBe(12);
    });

    it('accepts multi-character currency symbols while typing (e.g. pt-BR BRL)', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = { style: 'currency', currency: 'BRL' };
      await render(
        <NumberField
          defaultValue={1234.56}
          locale="pt-BR"
          format={format}
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole('textbox');
      const formatted = new Intl.NumberFormat('pt-BR', format).format(1234.56);

      // Type a trailing digit. Previously every keystroke was rejected because the multi-character
      // `R$` symbol failed the per-character validation in the change handler.
      fireEvent.change(input, { target: { value: `${formatted}7` } });

      expect(input).toHaveValue(`${formatted}7`);
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(1234.567);
    });

    it('accepts multi-character unit symbols while typing (e.g. km/h)', async () => {
      const onValueChange = vi.fn();
      await render(
        <NumberField
          locale="en-US"
          format={{ style: 'unit', unit: 'kilometer-per-hour' }}
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole('textbox');

      // The `km/h` unit must not block editing the numeric region.
      fireEvent.change(input, { target: { value: '1 km/h' } });
      fireEvent.change(input, { target: { value: '12 km/h' } });

      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.calls[0][0]).toBe(1);
      expect(onValueChange.mock.calls[1][0]).toBe(12);
    });

    it('accepts exponent separators while typing (scientific notation)', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = { notation: 'scientific' };
      await render(<NumberField locale="en-US" format={format} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      // `1.5E3` should parse to 1500 rather than being rejected for the `E` separator.
      fireEvent.change(input, { target: { value: '1.5E3' } });

      expect(input).toHaveValue('1.5E3');
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(1500);
    });

    it('ignores bidi/format control characters in the value (e.g. RTL exponent signs)', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = { notation: 'scientific' };
      await render(<NumberField locale="en-US" format={format} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      // RTL locales (e.g. fa-IR) insert a U+200E LEFT-TO-RIGHT MARK around the exponent sign in
      // scientific notation. Inject one into an otherwise-valid value so the test is deterministic
      // across ICU versions: the validator must ignore the control character rather than reject it.
      fireEvent.change(input, { target: { value: '5E\u200E-1' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(0.5);
    });

    it('allows deleting trailing currency symbols with locale literals', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      };
      const formatter = new Intl.NumberFormat('de-DE', format);

      await render(
        <NumberField
          defaultValue={12.34}
          locale="de-DE"
          format={format}
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole('textbox');
      const formatted = formatter.format(12.34);
      const withoutCurrency = formatted.replace('€', '');

      fireEvent.change(input, { target: { value: withoutCurrency } });

      expect(input).toHaveValue(withoutCurrency);
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(12.34);
    });

    it('allows backspace to remove trailing currency symbol that follows a locale literal', async () => {
      const onValueChange = vi.fn();
      const format: Intl.NumberFormatOptions = {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      };
      const formatter = new Intl.NumberFormat('de-DE', format);

      await render(
        <NumberField
          defaultValue={12.34}
          locale="de-DE"
          format={format}
          onValueChange={onValueChange}
        />,
      );

      const input = screen.getByRole('textbox');
      const formatted = formatter.format(12.34);
      const afterBackspace = formatted.slice(0, -1);

      await act(async () => {
        input.focus();
      });

      const keydownResult = fireEvent.keyDown(input, { key: 'Backspace' });
      expect(keydownResult).toBe(true);

      fireEvent.change(input, { target: { value: afterBackspace } });

      expect(input).toHaveValue(afterBackspace);
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(12.34);
    });

    it('does not commit on blur for invalid input', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '.' } });
      expect(input).toHaveValue('.');
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(0);
    });
  });

  describe('prop: onValueCommitted', () => {
    it('fires on blur with committed numeric value', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '123.' } });
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(1);
      // Canonicalizes to 123
      expect(onValueCommitted.mock.calls[0][0]).toBe(123);
    });

    it('fires null on blur when input is cleared', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField defaultValue={5} onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(null);
      expect(onValueCommitted.mock.calls[0][1].reason).toBe(REASONS.inputClear);
    });

    it('reports and displays the clamped value on blur, not the raw input', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField max={10} onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '1000' } });
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(10);
      expect(input).toHaveValue('10');
    });

    it('reports and displays the min-clamped value on blur, not the raw input', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField min={0} onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '-50' } });
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.calls[0][0]).toBe(0);
      expect(input).toHaveValue('0');
    });

    it('fires on keyboard interactions (ArrowUp/Down/Home/End)', async () => {
      const onValueCommitted = vi.fn();
      await render(
        <NumberField defaultValue={0} min={-10} max={10} onValueCommitted={onValueCommitted} />,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(1);

      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(onValueCommitted.mock.calls.length).toBe(2);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(0);

      fireEvent.keyDown(input, { key: 'Home' });
      expect(onValueCommitted.mock.calls.length).toBe(3);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(-10);

      fireEvent.keyDown(input, { key: 'End' });
      expect(onValueCommitted.mock.calls.length).toBe(4);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(10);
    });

    it('fires when using increment/decrement buttons', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField defaultValue={0} onValueCommitted={onValueCommitted} />);

      const input = screen.getByRole('textbox');
      const inc = screen.getByLabelText('Increase');
      const dec = screen.getByLabelText('Decrease');

      fireEvent.click(inc);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(1);
      expect(input).toHaveValue('1');

      fireEvent.click(dec);
      expect(onValueCommitted.mock.calls.length).toBe(2);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(0);
      expect(input).toHaveValue('0');
    });

    it('includes the correct reason for increment and decrement button presses', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField defaultValue={0} onValueCommitted={onValueCommitted} />);

      const inc = screen.getByLabelText('Increase');
      const dec = screen.getByLabelText('Decrease');

      fireEvent.click(inc);
      expect(onValueCommitted.mock.lastCall?.[1].reason).toBe(REASONS.incrementPress);

      fireEvent.click(dec);
      expect(onValueCommitted.mock.lastCall?.[1].reason).toBe(REASONS.decrementPress);
    });

    it('does not fire when blurring an untouched empty field', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField onValueCommitted={onValueCommitted} />);
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(0);
    });

    it('does not fire on keyboard steps that do not change the value', async () => {
      const onValueCommitted = vi.fn();
      await render(
        <NumberField defaultValue={5} min={0} max={5} onValueCommitted={onValueCommitted} />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      fireEvent.keyDown(input, { key: 'End' });
      expect(onValueCommitted.mock.calls.length).toBe(0);

      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(4);
    });

    it('fires once per press-release even after mouseleave/mouseenter during a hold', async () => {
      const onValueCommitted = vi.fn();
      await render(<NumberField defaultValue={0} onValueCommitted={onValueCommitted} />);
      const inc = screen.getByLabelText('Increase');

      fireEvent.pointerDown(inc, { button: 0 });
      fireEvent.mouseLeave(inc);
      fireEvent.mouseEnter(inc, { buttons: 1 });
      fireEvent.pointerUp(inc, { button: 0 });

      expect(onValueCommitted.mock.calls.length).toBe(1);
    });

    it('does not commit a canceled keyboard change', async () => {
      const onValueChange = vi.fn((_value, details) => details.cancel());
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={0}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.keyDown(input, { key: 'ArrowUp' });

      expect(input).toHaveValue('0');
      expect(onValueCommitted.mock.calls.length).toBe(0);
    });

    it('does not commit a canceled clear on blur', async () => {
      const onValueChange = vi.fn((_value, details) => details.cancel());
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={5}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.blur(input);

      expect(onValueCommitted.mock.calls.length).toBe(0);
    });
  });

  describe('prop: disabled', () => {
    it('should disable the input', async () => {
      await render(<NumberField disabled />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('disabled');
    });
  });

  describe('prop: readOnly', () => {
    it('should mark the input as readOnly', async () => {
      await render(<NumberField readOnly />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('readonly');
    });

    it('keeps focus state in sync on a readOnly field', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root readOnly>
            <NumberFieldBase.Input data-testid="input" />
          </NumberFieldBase.Root>
        </Field.Root>,
      );
      const input = screen.getByTestId('input');

      fireEvent.focus(input);
      expect(input).toHaveAttribute('data-focused', '');

      fireEvent.blur(input);
      expect(input).not.toHaveAttribute('data-focused');
    });

    it('does not render aria-readonly on stepper buttons', async () => {
      await render(<NumberField readOnly />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });
      const decrement = screen.getByRole('button', { name: 'Decrease' });

      // `aria-readonly` isn't valid on the `button` role; the readonly state lives on the input,
      // and the steppers are exposed as unavailable via disabled semantics instead.
      expect(input).toHaveAttribute('readonly');
      expect(increment).not.toHaveAttribute('aria-readonly');
      expect(decrement).not.toHaveAttribute('aria-readonly');
      expect(increment).toHaveAttribute('aria-disabled', 'true');
      expect(decrement).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('prop: required', () => {
    it('should mark the input as required', async () => {
      await render(<NumberField required />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('required');
    });
  });

  describe('prop: name', () => {
    it('should set the name attribute on the hidden input', async () => {
      await render(<NumberField name="test" />);
      const hiddenInput = screen.getByText('', {
        selector: 'input[aria-hidden][type=number]',
      });
      expect(hiddenInput).toHaveAttribute('name', 'test');
    });

    it('marks the hidden input readOnly when the field is readOnly', async () => {
      await render(<NumberField name="test" readOnly />);
      const hiddenInput = screen.getByText('', {
        selector: 'input[aria-hidden][type=number]',
      });
      expect(hiddenInput).toHaveAttribute('readonly');
    });
  });

  describe('prop: min', () => {
    it('prevents the raw value from going below the `min` prop', async () => {
      const fn = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              fn(v);
              setValue(v);
            }}
            min={5}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '4' } });

      expect(input).toHaveValue('4');
      expect(fn.mock.calls[0][0]).toBe(5);
    });

    it('allows the value to go above the `min` prop', async () => {
      const fn = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              fn(v);
              setValue(v);
            }}
            min={5}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '6' } });

      expect(input).toHaveValue('6');
    });
  });

  describe('prop: max', () => {
    it('prevents the value from going above the `max` prop', async () => {
      const fn = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              fn(v);
              setValue(v);
            }}
            max={5}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '6' } });

      expect(input).toHaveValue('6');
      expect(fn.mock.calls[0][0]).toBe(5);
    });

    it('allows the value to go below the `max` prop', async () => {
      const fn = vi.fn();

      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              fn(v);
              setValue(v);
            }}
            max={5}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '4' } });

      expect(input).toHaveValue('4');
      expect(fn.mock.calls[0][0]).toBe(4);
    });
  });

  describe('prop: allowOutOfRange', () => {
    it('allows typing a negative value via keyboard when min is 0', async () => {
      await render(<NumberField min={0} allowOutOfRange />);
      const input = screen.getByRole('textbox') as HTMLInputElement;
      input.focus();

      // The minus key must not be blocked, so native underflow validation is reachable.
      // `fireEvent` returns `false` when the event's default action was prevented.
      expect(fireEvent.keyDown(input, { key: '-' })).toBe(true);
    });

    it('allows range overflow validation when true', async () => {
      await render(
        <form data-testid="form">
          <NumberFieldBase.Root name="quantity" max={5} allowOutOfRange>
            <NumberFieldBase.Group>
              <NumberFieldBase.Input />
            </NumberFieldBase.Group>
          </NumberFieldBase.Root>
          <button type="submit">Submit</button>
        </form>,
      );

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '6' } });

      const hiddenInput = document.querySelector(
        'input[type="number"][name="quantity"]',
      ) as HTMLInputElement;

      expect(hiddenInput).not.toBe(null);
      expect(hiddenInput.value).toBe('6');
      expect(hiddenInput.validity.rangeOverflow).toBe(true);

      const form = screen.getByTestId<HTMLFormElement>('form');
      expect(form.checkValidity()).toBe(false);
    });

    it('still clamps step interactions when true', async () => {
      const onValueChange = vi.fn();
      await render(
        <form data-testid="form">
          <NumberField
            defaultValue={4}
            step={2}
            max={5}
            onValueChange={onValueChange}
            allowOutOfRange
            name="quantity"
          />
          <button type="submit">Submit</button>
        </form>,
      );

      const input = screen.getByRole('textbox');
      const increase = screen.getByLabelText('Increase');
      expect(input).toHaveValue('4');
      expect(increase).toBeEnabled();
      fireEvent.click(increase);

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith(5, expect.anything());

      const hiddenInput = document.querySelector(
        'input[type="number"][name="quantity"]',
      ) as HTMLInputElement;

      expect(input).toHaveValue('5');
      expect(hiddenInput).not.toBe(null);
      expect(hiddenInput.value).toBe('5');
      expect(hiddenInput.validity.rangeOverflow).toBe(false);

      const form = screen.getByTestId<HTMLFormElement>('form');
      expect(form.checkValidity()).toBe(true);
    });

    it('clamps to range when false', async () => {
      await render(
        <form data-testid="form">
          <NumberFieldBase.Root name="quantity" max={5} allowOutOfRange={false}>
            <NumberFieldBase.Group>
              <NumberFieldBase.Input />
            </NumberFieldBase.Group>
          </NumberFieldBase.Root>
          <button type="submit">Submit</button>
        </form>,
      );

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '6' } });

      const hiddenInput = document.querySelector(
        'input[type="number"][name="quantity"]',
      ) as HTMLInputElement;

      expect(hiddenInput).not.toBe(null);
      expect(hiddenInput.value).toBe('5');
      expect(hiddenInput.validity.rangeOverflow).toBe(false);

      const form = screen.getByTestId<HTMLFormElement>('form');
      expect(form.checkValidity()).toBe(true);
    });
  });

  describe('prop: step', () => {
    it.each([
      { name: 'from one tenth', start: 0.1, expected: [0.1000000000000001, 0.1000000000000002] },
      { name: 'from one quarter', start: 0.25, expected: [0.2500000000000001, 0.2500000000000002] },
    ])('preserves consecutive tiny steps $name', async ({ start, expected }) => {
      const onValueChange = vi.fn();

      await render(<NumberField defaultValue={start} step={1e-16} onValueChange={onValueChange} />);

      const increase = screen.getByLabelText('Increase');
      fireEvent.click(increase);
      fireEvent.click(increase);

      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(expected);
    });

    describe.each([
      { name: 'with snapping', snapOnStep: true },
      { name: 'without snapping', snapOnStep: false },
    ])('controlled keyboard stepping $name', ({ snapOnStep }) => {
      it.each([
        {
          name: 'increment from a computed price',
          start: 0.1 + 0.7,
          props: { step: 0.1 },
          key: '{ArrowUp}',
          snapped: 0.9,
          unsnapped: 0.9,
        },
        {
          name: 'decrement from a computed price',
          start: 7 * 0.1,
          props: { step: 0.1 },
          key: '{ArrowDown}',
          snapped: 0.6,
          unsnapped: 0.6,
        },
        {
          name: 'small step from a computed fraction',
          start: 0.7 * 0.1,
          props: { step: 1, smallStep: 0.01 },
          key: '{Alt>}{ArrowUp}{/Alt}',
          snapped: 0.08,
          unsnapped: 0.08,
        },
        {
          name: 'large step with explicit rounding',
          start: 0.1 + 0.7,
          props: {
            step: 0.01,
            largeStep: 0.1,
            format: { maximumFractionDigits: 2, roundingMode: 'floor' },
          },
          key: '{Shift>}{ArrowUp}{/Shift}',
          snapped: 0.9,
          unsnapped: 0.9,
        },
        {
          name: 'deliberately off-grid start',
          start: 0.71,
          props: { step: 0.1 },
          key: '{ArrowDown}',
          snapped: 0.7,
          unsnapped: 0.61,
        },
        {
          name: 'offset grid',
          start: 0.72,
          props: { min: 0.05, step: 0.1 },
          key: '{ArrowDown}',
          snapped: 0.65,
          unsnapped: 0.62,
        },
        {
          name: 'computed minimum',
          start: 0.08,
          props: { min: 0.7 * 0.1, step: 0.01 },
          key: '{ArrowUp}',
          snapped: 0.09,
          unsnapped: 0.09,
        },
        {
          name: 'non-aligned bound with out-of-range entry allowed',
          start: 0.1 + 0.7,
          props: { max: 0.85, allowOutOfRange: true, step: 0.1 },
          key: '{ArrowUp}',
          snapped: 0.85,
          unsnapped: 0.85,
        },
        {
          name: 'meaningful digits beyond the step precision',
          start: 0.1000000000000001,
          props: { step: 0.1 },
          key: '{ArrowUp}',
          snapped: 0.2,
          unsnapped: 0.2000000000000001,
        },
      ])('$name', async ({ start, props, key, snapped, unsnapped }) => {
        const change = vi.fn();
        const commit = vi.fn();

        function Controlled() {
          const [value, setValue] = React.useState<number | null>(start);
          return (
            <form aria-label="Amount">
              <NumberField
                {...props}
                name="amount"
                value={value}
                snapOnStep={snapOnStep}
                onValueChange={(next) => {
                  change(next);
                  setValue(next);
                }}
                onValueCommitted={commit}
              />
            </form>
          );
        }

        const { user } = await render(<Controlled />);
        const input = screen.getByRole('textbox');
        const form = screen.getByRole<HTMLFormElement>('form');
        expect(new FormData(form).get('amount')).toBe(String(start));

        await user.click(input);
        await user.keyboard(key);

        const expected = snapOnStep ? snapped : unsnapped;
        expect(change.mock.calls).toEqual([[expected]]);
        expect(commit.mock.lastCall?.[0]).toBe(expected);
        expect(input).toHaveValue(new Intl.NumberFormat(undefined, props.format).format(expected));
        expect(new FormData(form).get('amount')).toBe(String(expected));
      });
    });

    it('defaults to 1', async () => {
      await render(<NumberField defaultValue={5} />);
      const input = screen.getByRole('textbox');
      fireEvent.click(screen.getByLabelText('Increase'));
      expect(input).toHaveValue('6');
    });

    it('should increment the value by the `step` prop', async () => {
      await render(<NumberField defaultValue={4} step={2} />);
      const input = screen.getByRole('textbox');
      fireEvent.click(screen.getByLabelText('Increase'));
      expect(input).toHaveValue('6');
    });

    it('should snap when incrementing to the nearest multiple of the `step` prop', async () => {
      await render(<NumberField defaultValue={5} step={2} snapOnStep />);
      const input = screen.getByRole('textbox');
      fireEvent.click(screen.getByLabelText('Increase'));
      expect(input).toHaveValue('6');
    });

    it('should decrement the value by the `step` prop', async () => {
      await render(<NumberField defaultValue={6} step={2} />);
      const input = screen.getByRole('textbox');
      fireEvent.click(screen.getByLabelText('Decrease'));
      expect(input).toHaveValue('4');
    });

    it('should snap when decrementing to the nearest multiple of the `step` prop', async () => {
      await render(<NumberField defaultValue={5} step={2} snapOnStep />);
      const input = screen.getByRole('textbox');
      fireEvent.click(screen.getByLabelText('Decrease'));
      expect(input).toHaveValue('4');
    });

    it('advances by a step finer than 3 fraction digits', async () => {
      const onValueChange = vi.fn();

      function Controlled() {
        const [value, setValue] = React.useState<number | null>(0);
        return (
          <NumberField
            value={value}
            step={0.0001}
            onValueChange={(val) => {
              onValueChange(val);
              setValue(val);
            }}
          />
        );
      }

      const { user } = await render(<Controlled />);
      const input = screen.getByRole('textbox');
      const increase = screen.getByLabelText('Increase');

      // A step smaller than the old 3-digit default used to round back to 0, making this a no-op.
      await user.click(increase);
      expect(onValueChange.mock.lastCall?.[0]).toBe(0.0001);
      expect(input).toHaveValue('0');

      await user.click(increase);
      expect(onValueChange.mock.lastCall?.[0]).toBe(0.0002);
      expect(input).toHaveValue('0');
    });

    it('cleans binary floating point noise introduced by stepping', async () => {
      const onValueChange = vi.fn();

      await render(<NumberField defaultValue={0.7} step={0.1} onValueChange={onValueChange} />);

      fireEvent.click(screen.getByLabelText('Increase'));

      // 0.7 + 0.1 === 0.7999999999999999 in binary floating point.
      expect(onValueChange.mock.lastCall?.[0]).toBe(0.8);
    });

    it('cleans cancellation noise when a step leaves a much smaller value', async () => {
      const onValueChange = vi.fn();

      await render(<NumberField defaultValue={10.1} step={10} onValueChange={onValueChange} />);

      fireEvent.click(screen.getByLabelText('Decrease'));

      // 10.1 - 10 === 0.09999999999999964 in binary floating point.
      expect(onValueChange.mock.lastCall?.[0]).toBe(0.1);
    });

    it('keeps a small difference when the previous value has more than 15 significant digits', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField
          defaultValue={100000.00000000006}
          step={100000}
          onValueChange={onValueChange}
        />,
      );

      fireEvent.click(screen.getByLabelText('Decrease'));

      expect(onValueChange.mock.lastCall?.[0]).toBe(5.82076609134674e-11);
    });

    it('cleans cancellation noise when snapping to a step grid based at `min`', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField
          defaultValue={-0.1}
          min={-0.3}
          step={0.1}
          snapOnStep
          onValueChange={onValueChange}
        />,
      );

      fireEvent.click(screen.getByLabelText('Increase'));

      // -0.3 + 3 * 0.1 === 5.551115123125783e-17 in binary floating point.
      expect(onValueChange.mock.lastCall?.[0]).toBe(0);
    });

    it('advances on consecutive steps when snapping to a grid based at a distant `min`', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField
          name="amount"
          defaultValue={0}
          min={-10_000_000}
          step={0.01}
          snapOnStep
          onValueChange={onValueChange}
        />,
      );

      const increase = screen.getByLabelText('Increase');
      fireEvent.click(increase);
      fireEvent.click(increase);

      // (0.02 + 10000000) / 0.01 === 1000000001.9999999 in binary floating point, and
      // -10000000 + 1000000001 * 0.01 === 0.009999999776482582.
      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([0.01, 0.02]);
      expect(
        document.querySelector<HTMLInputElement>('input[type="number"][name="amount"]')?.value,
      ).toBe('0.02');
    });

    it('increments a price calculated by subtraction from its displayed cent', async () => {
      const change = vi.fn();
      const commit = vi.fn();
      const start = 19.99 - 19.95;

      const { user } = await render(
        <form aria-label="Price">
          <NumberField
            name="price"
            defaultValue={start}
            step={0.01}
            snapOnStep
            onValueChange={change}
            onValueCommitted={commit}
          />
        </form>,
      );

      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      expect(input).toHaveValue(new Intl.NumberFormat().format(0.04));
      expect(new FormData(form).get('price')).toBe(String(start));

      await user.click(input);
      await user.keyboard('{ArrowUp}');

      expect(change.mock.lastCall?.[0]).toBe(0.05);
      expect(commit.mock.lastCall?.[0]).toBe(0.05);
      expect(new FormData(form).get('price')).toBe('0.05');
    });

    it('advances when dividing by the step lands just short of a tick', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField
          defaultValue={16384}
          min={0}
          step={0.01}
          snapOnStep
          onValueChange={onValueChange}
        />,
      );

      fireEvent.click(screen.getByLabelText('Increase'));

      expect(onValueChange.mock.lastCall?.[0]).toBe(16384.01);
    });

    it('preserves large fractional values when stepping cleanup would be too coarse', async () => {
      const onValueChange = vi.fn();

      function Controlled() {
        const [value, setValue] = React.useState<number | null>(100000000000000.1);
        return (
          <NumberField
            value={value}
            step={0.1}
            onValueChange={(val) => {
              onValueChange(val);
              setValue(val);
            }}
          />
        );
      }

      const { user } = await render(<Controlled />);

      await user.click(screen.getByLabelText('Increase'));

      // 100000000000000.1 + 0.1 === 100000000000000.19 in binary floating point.
      expect(onValueChange.mock.lastCall?.[0]).toBe(100000000000000.2);
    });
  });

  describe.skipIf(isJSDOM)('prop: largeStep', () => {
    it('should increment the value by the default `largeStep` prop of 10 while holding the shift key', async () => {
      await render(<NumberField defaultValue={5} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { shiftKey: true });
      expect(input).toHaveValue('15');
    });

    it('should decrement the value by the default `largeStep` prop of 10 while holding the shift key', async () => {
      await render(<NumberField defaultValue={6} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Decrease'), { shiftKey: true });
      expect(input).toHaveValue('-4');
    });

    it('should use explicit `largeStep` value if provided while holding the shift key', async () => {
      await render(<NumberField defaultValue={5} largeStep={5} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { shiftKey: true });
      expect(input).toHaveValue('10');
    });

    it('should not use the `largeStep` prop if no longer holding the shift key', async () => {
      await render(<NumberField defaultValue={5} largeStep={5} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { shiftKey: true });
      expect(input).toHaveValue('10');
      fireEvent.keyUp(input, { shiftKey: true });
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { shiftKey: true });
      expect(input).toHaveValue('15');
    });
  });

  describe.skipIf(isJSDOM)('prop: smallStep', () => {
    it('should increment the value by the default `smallStep` prop of 0.1 while holding the alt key', async () => {
      await render(<NumberField defaultValue={5} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { altKey: true });
      expect(input).toHaveValue((5.1).toLocaleString());
    });

    it('should decrement the value by the default `smallStep` prop of 0.1 while holding the alt key', async () => {
      await render(<NumberField defaultValue={6} />);
      const input = screen.getByRole('textbox');
      fireEvent.pointerDown(screen.getByLabelText('Decrease'), { altKey: true });
      expect(input).toHaveValue((5.9).toLocaleString());
    });

    it('should use explicit `smallStep` value if provided while holding the alt key', async () => {
      await render(<NumberField defaultValue={5} smallStep={0.5} />);
      const input = screen.getByRole('textbox');
      fireEvent.keyDown(document.body, { altKey: true });
      fireEvent.pointerDown(screen.getByLabelText('Increase'), { altKey: true });
      expect(input).toHaveValue((5.5).toLocaleString());
    });

    it('should not use the `smallStep` prop if no longer holding the alt key', async () => {
      await render(<NumberField defaultValue={5} smallStep={0.5} />);
      const input = screen.getByRole('textbox');
      const button = screen.getByLabelText('Increase');
      fireEvent.pointerDown(button, { altKey: true });
      expect(input).toHaveValue((5.5).toLocaleString());
      fireEvent.keyUp(input, { altKey: false });
      fireEvent.pointerDown(button);
      expect(input).toHaveValue((6.5).toLocaleString());
    });
  });

  describe('prop: format', () => {
    const clipboardCases: {
      name: string;
      locale: string;
      display?: Intl.NumberFormatOptions;
      source?: Intl.NumberFormatOptions;
      amount?: number;
    }[] = [
      { name: 'comma grouping', locale: 'en-US' },
      {
        name: 'a percentage with one thousands group',
        locale: 'de-DE',
        display: { style: 'percent' },
        source: { style: 'percent' },
        amount: 12.34,
      },
      { name: 'space grouping', locale: 'fr-FR' },
      { name: 'apostrophe grouping', locale: 'de-CH' },
      { name: 'scientific display', locale: 'en-US', display: { notation: 'scientific' } },
      { name: 'engineering display', locale: 'fr-FR', display: { notation: 'engineering' } },
      { name: 'compact display', locale: 'de-CH', display: { notation: 'compact' } },
      {
        name: 'a plain Belgian amount with English currency formatting',
        locale: 'en-BE',
        display: { style: 'currency', currency: 'EUR' },
      },
      {
        name: 'a Belgian currency amount with English formatting',
        locale: 'en-BE',
        display: { style: 'currency', currency: 'EUR' },
        source: { style: 'currency', currency: 'EUR' },
      },
      {
        name: 'a plain Austrian amount in a currency field',
        locale: 'de-AT',
        display: { style: 'currency', currency: 'EUR' },
      },
      {
        name: 'an Austrian currency amount',
        locale: 'de-AT',
        display: { style: 'currency', currency: 'EUR' },
        source: { style: 'currency', currency: 'EUR' },
      },
      {
        name: 'Cape Verdean monetary cents',
        locale: 'pt-CV',
        display: { style: 'currency', currency: 'CVE' },
        source: { style: 'currency', currency: 'CVE' },
      },
      {
        name: 'a native amount with a numbering-system override',
        locale: 'bn-BD-u-nu-beng',
        display: { style: 'currency', currency: 'EUR', numberingSystem: 'arab' },
      },
    ];

    it.each(clipboardCases)(
      'pastes and submits $name with grouping disabled',
      async ({ locale, source, display, amount = 12345.67 }) => {
        const onValueChange = vi.fn();
        const onValueCommitted = vi.fn();
        const format = { ...display, useGrouping: false };

        const { user } = await render(
          <form aria-label="Amount">
            <NumberField
              name="amount"
              locale={locale}
              format={format}
              onValueChange={onValueChange}
              onValueCommitted={onValueCommitted}
            />
          </form>,
        );

        const input = screen.getByRole('textbox');
        await user.click(input);
        pasteText(input, new Intl.NumberFormat(locale, source).format(amount));
        expect(onValueChange.mock.lastCall?.[0]).toBe(amount);

        await user.tab();
        expect(input).toHaveValue(new Intl.NumberFormat(locale, format).format(amount));
        expect(onValueCommitted.mock.lastCall?.[0]).toBe(amount);
        expect(new FormData(screen.getByRole<HTMLFormElement>('form')).get('amount')).toBe(
          String(amount),
        );
      },
    );

    it('accepts either Swiss grouping apostrophe while editing with grouping disabled', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <NumberField
          locale="de-CH"
          format={{ useGrouping: false }}
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole('textbox');
      await user.type(input, "1'234’567");
      expect(input).toHaveValue("1'234’567");
      expect(onValueChange.mock.lastCall?.[0]).toBe(1234567);
    });

    it('commits a typed comma group and dot decimal in a comma-decimal locale with grouping disabled', async () => {
      const onValueCommitted = vi.fn();
      const format = { useGrouping: false };
      const { user } = await render(
        <NumberField locale="de-DE" format={format} onValueCommitted={onValueCommitted} />,
      );
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('1,234.56');
      expect(input).toHaveValue('1,234.56');

      await user.tab();
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(1234.56);
      expect(input).toHaveValue(new Intl.NumberFormat('de-DE', format).format(1234.56));
    });

    it('keeps the thousands when the fraction is deleted after a US decimal in de-DE', async () => {
      const onValueCommitted = vi.fn();
      const { user } = await render(
        <form data-testid="form">
          <NumberField
            name="amount"
            locale="de-DE"
            format={{ useGrouping: false }}
            onValueCommitted={onValueCommitted}
          />
        </form>,
      );
      const input = screen.getByRole('textbox');
      const form = screen.getByTestId<HTMLFormElement>('form');
      await user.type(input, '100,000.00');
      expect(new FormData(form).get('amount')).toBe('100000');

      await user.keyboard('{Backspace}{Backspace}');
      expect(input).toHaveValue('100,000.');
      await user.tab();

      expect(onValueCommitted.mock.lastCall?.[0]).toBe(100000);
      expect(new FormData(form).get('amount')).toBe('100000');
    });

    it('reformats the visible text when the format prop changes at the same value', async () => {
      const { setProps } = await render(<NumberField value={1000} />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveValue(new Intl.NumberFormat().format(1000));

      await setProps({ format: { style: 'currency', currency: 'USD' } });
      expect(input).toHaveValue(
        new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(1000),
      );
    });

    it('should format the value using the provided options', async () => {
      await render(
        <NumberField defaultValue={1000} format={{ style: 'currency', currency: 'USD' }} />,
      );
      const input = screen.getByRole('textbox');
      const expectedValue = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: 'USD',
      }).format(1000);
      expect(input).toHaveValue(expectedValue);
    });

    it('reflects controlled value changes in the textbox', async () => {
      function App() {
        const [val, setVal] = React.useState<number | null>(1);
        return (
          <div>
            <NumberField value={val} onValueChange={setVal} />
            <button onClick={() => setVal(1234)}>set</button>
          </div>
        );
      }

      const { user } = await render(<App />);
      const input = screen.getByRole('textbox');

      expect(input).toHaveValue('1');

      await user.click(screen.getByText('set'));
      expect(input).toHaveValue((1234).toLocaleString());
    });
  });

  describe('stepping from unsaved typed text', () => {
    it.each([
      {
        name: 'wheel',
        step: (input: HTMLElement) => fireEvent.wheel(input, { deltaY: -1 }),
      },
      {
        name: 'ArrowUp',
        step: (input: HTMLElement) => fireEvent.keyDown(input, { key: 'ArrowUp' }),
      },
      {
        name: 'increment button',
        step: () => fireEvent.click(screen.getByRole('button', { name: 'Increase' })),
      },
    ])('$name steps from typed text whose change was canceled', async ({ step }) => {
      const onValueChange = vi.fn((_value, details) => {
        if (details.reason === REASONS.inputChange) {
          details.cancel();
        }
      });
      await render(<NumberField defaultValue={1} allowWheelScrub onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.change(input, { target: { value: '5' } });
      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([5]);
      expect(input).toHaveValue('5');
      onValueChange.mockClear();

      step(input);

      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([6]);
      expect(input).toHaveValue('6');
    });
  });

  describe('prop: allowWheelScrub', () => {
    it('does not scrub on wheel when disabled', async () => {
      const onValueChange = vi.fn();
      await render(
        <NumberField defaultValue={5} allowWheelScrub disabled onValueChange={onValueChange} />,
      );
      fireEvent.wheel(screen.getByRole('textbox'), { deltaY: 1 });
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('does not scrub on wheel when readOnly', async () => {
      const onValueChange = vi.fn();
      await render(
        <NumberField defaultValue={5} allowWheelScrub readOnly onValueChange={onValueChange} />,
      );
      const input = screen.getByRole('textbox');
      // Focus the input so the wheel handler's focus guard doesn't mask the readOnly guard.
      await act(async () => input.focus());

      fireEvent.wheel(input, { deltaY: 1 });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('5');
    });

    it('should allow the user to scrub the input value with the mouse wheel', async () => {
      await render(<NumberField defaultValue={5} allowWheelScrub />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.wheel(input, { deltaY: 1 });
      expect(input).toHaveValue('4');
      fireEvent.wheel(input, { deltaY: -1 });
      expect(input).toHaveValue('5');
    });

    it('should not allow the user to scrub the input value with the mouse wheel if `allowWheelScrub` is `false`', async () => {
      await render(<NumberField defaultValue={5} allowWheelScrub={false} />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.wheel(input, { deltaY: 1 });
      expect(input).toHaveValue('5');
      fireEvent.wheel(input, { deltaY: -5 });
      expect(input).toHaveValue('5');
    });

    it('does not scrub on wheel while pinch-zooming (ctrlKey)', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={5} allowWheelScrub onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.wheel(input, { deltaY: 1, ctrlKey: true });
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('does not scrub on wheel when the input is not focused', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={5} allowWheelScrub onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      fireEvent.wheel(input, { deltaY: 1 });
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('does not scrub on a horizontal wheel event, and lets it scroll the page', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={5}
          allowWheelScrub
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      // `fireEvent` returns false when the event was canceled with `preventDefault`.
      expect(fireEvent.wheel(input, { deltaY: 0, deltaX: 100 })).toBe(true);
      expect(fireEvent.wheel(input, { deltaY: 0, deltaX: -100 })).toBe(true);
      // A precision touchpad emits sub-pixel noise on the cross axis during a sideways swipe.
      expect(fireEvent.wheel(input, { deltaY: -0.5, deltaX: 100 })).toBe(true);
      expect(fireEvent.wheel(input, { deltaY: 0.5, deltaX: -100 })).toBe(true);
      // An event with no movement at all.
      expect(fireEvent.wheel(input, { deltaY: 0, deltaX: 0 })).toBe(true);

      expect(input).toHaveValue('5');
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it('scrubs on a vertical wheel event that carries horizontal noise', async () => {
      await render(<NumberField defaultValue={5} allowWheelScrub />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      // `fireEvent` returns false when the event was canceled, which is what stops the page
      // from scrolling out from under the user while the value scrubs.
      expect(fireEvent.wheel(input, { deltaY: 1, deltaX: -0.5 })).toBe(false);
      expect(input).toHaveValue('4');

      expect(fireEvent.wheel(input, { deltaY: -1, deltaX: 0.5 })).toBe(false);
      expect(input).toHaveValue('5');

      expect(fireEvent.wheel(input, { deltaY: 1 })).toBe(false);
      expect(input).toHaveValue('4');
    });

    it('uses largeStep when shift is held and the browser swaps the wheel axis', async () => {
      await render(<NumberField defaultValue={0} largeStep={10} allowWheelScrub />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      // Chromium delivers shift + wheel as a horizontal event, so the horizontal delta carries
      // the intended direction: positive is "down", which steps the value down.
      expect(fireEvent.wheel(input, { deltaY: 0, deltaX: -100, shiftKey: true })).toBe(false);
      expect(input).toHaveValue('10');

      expect(fireEvent.wheel(input, { deltaY: 0, deltaX: 100, shiftKey: true })).toBe(false);
      expect(input).toHaveValue('0');

      // Cross-axis noise must not flip the direction of the same physical gesture, so the noise
      // here opposes the horizontal delta: the dominant axis has to win.
      expect(fireEvent.wheel(input, { deltaY: 0.5, deltaX: -100, shiftKey: true })).toBe(false);
      expect(input).toHaveValue('10');

      expect(fireEvent.wheel(input, { deltaY: -0.5, deltaX: 100, shiftKey: true })).toBe(false);
      expect(input).toHaveValue('0');
    });

    it('uses largeStep when shift is held during wheel', async () => {
      const onValueChange = vi.fn();
      await render(
        <NumberField
          defaultValue={0}
          largeStep={10}
          allowWheelScrub
          onValueChange={onValueChange}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.wheel(input, { deltaY: -1, shiftKey: true });
      expect(onValueChange.mock.lastCall?.[0]).toBe(10);
    });

    it('calls onValueChange and onValueCommitted on wheel', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={5}
          allowWheelScrub
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.wheel(input, { deltaY: 1 });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.lastCall?.[0]).toBe(4);
      expect(onValueCommitted.mock.calls.length).toBe(1);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(4);
      expect(onValueCommitted.mock.lastCall?.[1].reason).toBe(REASONS.wheel);

      fireEvent.wheel(input, { deltaY: -1 });
      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.lastCall?.[0]).toBe(5);
      expect(onValueCommitted.mock.calls.length).toBe(2);
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(5);

      // Blur doesn't commit again; the wheel changes were already committed.
      fireEvent.blur(input);
      expect(onValueCommitted.mock.calls.length).toBe(2);
    });

    it('does not commit when a wheel step is a no-op at the boundary', async () => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();
      await render(
        <NumberField
          defaultValue={5}
          max={5}
          allowWheelScrub
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.wheel(input, { deltaY: -1 });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(input).toHaveValue('5');
    });

    it('syncs the visible input value when using the mouse wheel after pasting', async () => {
      const onValueChange = vi.fn();

      await render(<NumberField defaultValue={10} allowWheelScrub onValueChange={onValueChange} />);

      const input = screen.getByRole('textbox') as HTMLInputElement;
      await act(async () => input.focus());

      // Select the existing value so the paste replaces it rather than inserting at the caret.
      input.select();
      pasteText(input, '20');

      expect(input).toHaveValue('20');
      expect(onValueChange.mock.lastCall?.[0]).toBe(20);

      fireEvent.wheel(input, { deltaY: -1 });

      expect(onValueChange.mock.lastCall?.[0]).toBe(21);
      expect(input).toHaveValue('21');
    });
  });

  describe('submitting unparseable text', () => {
    it('submits an empty value instead of the previous number', async () => {
      const onValueChange = vi.fn();
      await render(
        <form aria-label="Order">
          <NumberField name="amount" defaultValue={5} onValueChange={onValueChange} />
        </form>,
      );
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());
      expect(new FormData(form).get('amount')).toBe('5');

      fireEvent.change(input, { target: { value: '-' } });
      expect(new FormData(form).get('amount')).toBe('');
      expect(onValueChange).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: '-5' } });
      expect(new FormData(form).get('amount')).toBe('-5');
      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([-5]);
    });

    it('submits a number the parent sets while the text is unparseable', async () => {
      function App(props: NumberFieldBase.Root.Props) {
        return (
          <form aria-label="Order">
            <NumberField name="amount" {...props} />
          </form>
        );
      }

      const { setProps } = await render(<App value={5} />);
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });

      await setProps({ value: 7 });
      expect(input).toHaveValue('-');
      expect(new FormData(form).get('amount')).toBe('7');
    });

    it('submits a number the parent sets back while the text is unparseable', async () => {
      const submitted: Array<number | null> = [];
      function App(props: NumberFieldBase.Root.Props) {
        return (
          <Form
            aria-label="Order"
            onFormSubmit={(values) => submitted.push(values.amount as number | null)}
          >
            <Field.Root name="amount">
              <NumberField required {...props} />
            </Field.Root>
          </Form>
        );
      }

      const { setProps } = await render(<App value={5} />);
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      expect(new FormData(form).get('amount')).toBe('');
      fireEvent.submit(form);
      expect(submitted).toEqual([]);

      await setProps({ value: 7 });
      fireEvent.submit(form);
      expect(submitted).toEqual([7]);

      await setProps({ value: 5 });
      expect(input).toHaveValue('-');
      expect(new FormData(form).get('amount')).toBe('5');
      fireEvent.submit(form);
      expect(submitted).toEqual([7, 5]);

      // Typing it again starts over.
      fireEvent.change(input, { target: { value: '--' } });
      expect(new FormData(form).get('amount')).toBe('');
    });

    it.each([
      {
        name: 'pasted',
        enter: (input: HTMLInputElement) => {
          input.select();
          pasteText(input, '7');
        },
      },
      {
        name: 'autofilled',
        enter: () =>
          fireEvent.change(document.querySelector('input[type=number]')!, {
            target: { value: '7' },
          }),
      },
    ])('submits a number $name over the text from inside onValueChange', async ({ enter }) => {
      const onFormSubmit = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <Form aria-label="Order" onFormSubmit={onFormSubmit}>
            <Field.Root name="amount">
              <NumberField
                value={value}
                required
                onValueChange={(nextValue) => {
                  ReactDOM.flushSync(() => setValue(nextValue));
                  fireEvent.submit(screen.getByRole('form'));
                }}
              />
            </Field.Root>
          </Form>
        );
      }

      await render(<App />);
      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      enter(input);

      expect(input).toHaveValue('7');
      expect(onFormSubmit.mock.calls.map((call) => call[0])).toEqual([{ amount: 7 }]);
    });

    it('submits the previous number again once its text is restored on blur', async () => {
      const onFormSubmit = vi.fn();
      await render(
        <Form aria-label="Order" onFormSubmit={onFormSubmit}>
          <Field.Root name="amount">
            <NumberField defaultValue={5} />
          </Field.Root>
        </Form>,
      );
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());

      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.submit(form);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ amount: null });

      await act(async () => input.blur());
      expect(input).toHaveValue('5');
      fireEvent.submit(form);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ amount: 5 });
    });

    describe('submitting while the input blurs', () => {
      const usd = { style: 'currency', currency: 'USD' } as const;

      it.each([
        { name: 'the form', from: 'form', text: '-', format: undefined },
        { name: 'the input', from: 'input', text: '-', format: undefined },
        { name: 'the form with only a currency symbol', from: 'form', text: '$', format: usd },
      ])('submits the restored number from onBlur on $name', async ({ from, text, format }) => {
        const submitted: Array<[unknown, unknown]> = [];
        const onFormSubmit = vi.fn();
        const onValueChange = vi.fn();
        const validate = vi.fn(() => null);
        function submit(event: React.FocusEvent<HTMLElement>) {
          const form = event.currentTarget.closest('form')!;
          const nativeValue = new FormData(form).get('amount');
          fireEvent.submit(form);
          submitted.push([nativeValue, onFormSubmit.mock.lastCall?.[0]]);
        }

        await render(
          <Form onFormSubmit={onFormSubmit} onBlur={from === 'form' ? submit : undefined}>
            <Field.Root name="amount" validate={validate} data-testid="field">
              <NumberFieldBase.Root
                defaultValue={5}
                required
                locale="en-US"
                format={format}
                onValueChange={onValueChange}
              >
                <NumberFieldBase.Input onBlur={from === 'input' ? submit : undefined} />
              </NumberFieldBase.Root>
            </Field.Root>
          </Form>,
        );
        const input = screen.getByRole<HTMLInputElement>('textbox');
        const initialText = input.value;
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: text } });
        expect(input).toHaveValue(text);

        await act(async () => input.blur());
        expect(submitted).toEqual([['5', { amount: 5 }]]);
        expect(input).toHaveValue(initialText);
        expect(onValueChange).not.toHaveBeenCalled();
        // Only the submit validates.
        expect(validate.mock.calls.map((call: unknown[]) => call[0])).toEqual([5]);
      });

      it('leaves a required field valid in onBlur mode', async () => {
        await render(
          <Field.Root validationMode="onBlur" data-testid="field">
            <NumberField defaultValue={5} required />
            <Field.Error data-testid="error" />
          </Field.Root>,
        );
        const input = screen.getByRole('textbox');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        await act(async () => input.blur());

        expect(input).toHaveValue('5');
        expect(document.querySelector('input[type=number]')).toHaveValue(5);
        expect(screen.queryByTestId('error')).toBe(null);
        expect(screen.getByTestId('field')).not.toHaveAttribute('data-invalid');
      });

      it.each([
        { name: 'disabled', busyProps: { disabled: true } },
        { name: 'read-only', busyProps: { readOnly: true } },
      ])('keeps submitting empty after a blur while $name', async ({ busyProps }) => {
        const onFormSubmit = vi.fn();
        function App(props: NumberFieldBase.Root.Props) {
          return (
            <Form aria-label="Order" onFormSubmit={onFormSubmit}>
              <Field.Root name="amount">
                <NumberField defaultValue={5} {...props} />
              </Field.Root>
            </Form>
          );
        }

        const { setProps } = await render(<App />);
        const input = screen.getByRole('textbox');
        const form = screen.getByRole('form');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        fireEvent.submit(form);

        await setProps(busyProps);
        fireEvent.blur(input);
        await setProps({ disabled: false, readOnly: false });
        expect(input).toHaveValue('-');

        fireEvent.submit(form);
        expect(onFormSubmit.mock.calls.map((call) => call[0])).toEqual([
          { amount: null },
          { amount: null },
        ]);
      });

      it('keeps submitting empty without a Field.Root, where the text stays', async () => {
        await render(
          <form aria-label="Order">
            <NumberField name="amount" defaultValue={5} />
          </form>,
        );
        const input = screen.getByRole('textbox');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        await act(async () => input.blur());

        expect(input).toHaveValue('-');
        expect(new FormData(screen.getByRole<HTMLFormElement>('form')).get('amount')).toBe('');
      });
    });

    it('blocks submission of a required field until its text is restored', async () => {
      const onFormSubmit = vi.fn();
      await render(
        <Form aria-label="Order" onFormSubmit={onFormSubmit}>
          <Field.Root name="amount">
            <NumberField defaultValue={5} required />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.submit(screen.getByRole('form'));
      expect(onFormSubmit).not.toHaveBeenCalled();
      expect(screen.queryByTestId('error')).not.toBe(null);

      await act(async () => input.blur());
      expect(input).toHaveValue('5');
      expect(screen.queryByTestId('error')).toBe(null);
    });
  });

  describe('Form', () => {
    it('should include the input value in the form submission', async ({ skip }) => {
      if (isJSDOM) {
        // FormData is not available in JSDOM
        skip();
      }

      let fieldValue = '';

      await render(
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            fieldValue = formData.get('test') as string;
          }}
        >
          <Field.Root name="test">
            <NumberFieldBase.Root defaultValue={undefined}>
              <NumberFieldBase.Input />
            </NumberFieldBase.Root>
            <button type="submit">Submit</button>
          </Field.Root>
        </Form>,
      );

      const submitButton = screen.getByText('Submit');
      await act(async () => submitButton.click());
      expect(fieldValue).toBe('');

      fireEvent.change(screen.getByRole('textbox'), { target: { value: '50' } });
      await act(async () => submitButton.click());
      expect(fieldValue).toBe('50');
    });

    it('should not include formatting in the submitted value', async ({ skip }) => {
      if (isJSDOM) {
        // FormData is not available in JSDOM
        skip();
      }

      const format: Intl.NumberFormatOptions = {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      };

      let fieldValue = '';

      await render(
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            fieldValue = formData.get('test') as string;
          }}
        >
          <Field.Root name="test">
            <NumberFieldBase.Root defaultValue={54.5} format={format} locale="de-DE">
              <NumberFieldBase.Input />
            </NumberFieldBase.Root>
            <button type="submit">Submit</button>
          </Field.Root>
        </Form>,
      );

      const input = screen.getByRole('textbox');
      const expectedValue = new Intl.NumberFormat('de-DE', format).format(54.5);
      expect(input).toHaveValue(expectedValue);

      const submitButton = screen.getByText('Submit');

      await act(async () => submitButton.click());

      expect(fieldValue).toBe('54.5');
    });

    it.skipIf(isJSDOM)('submits to an external form when `form` is provided', async () => {
      let fieldValue = '';

      await render(
        <React.Fragment>
          <form
            id="external-form"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              fieldValue = formData.get('test') as string;
            }}
          >
            <button type="submit">Submit</button>
          </form>
          <NumberFieldBase.Root name="test" form="external-form" defaultValue={54.5}>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </React.Fragment>,
      );

      await act(async () => screen.getByText('Submit').click());

      expect(fieldValue).toBe('54.5');
    });

    it.skipIf(isJSDOM)('only validates the form specified by `form`', async () => {
      const onParentSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
      });
      const onExternalSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return new FormData(event.currentTarget).getAll('quantity');
      });
      const { user } = await render(
        <React.Fragment>
          <form id="external-form" onSubmit={onExternalSubmit}>
            <button type="submit">Submit external</button>
          </form>
          <form onSubmit={onParentSubmit}>
            <NumberFieldBase.Root name="quantity" form="external-form" required>
              <NumberFieldBase.Input />
            </NumberFieldBase.Root>
            <button type="submit">Submit parent</button>
          </form>
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Submit parent' }));
      expect(onParentSubmit).toHaveBeenCalledOnce();

      await user.click(screen.getByRole('button', { name: 'Submit external' }));
      expect(onExternalSubmit).not.toHaveBeenCalled();

      await user.type(screen.getByRole('textbox'), '12');
      await user.click(screen.getByRole('button', { name: 'Submit external' }));
      expect(onExternalSubmit).toHaveBeenCalledOnce();
      expect(onExternalSubmit).toHaveReturnedWith(['12']);
    });

    it('updates both input form owners when `form` changes or is removed', async () => {
      const inputRef = React.createRef<HTMLInputElement>();
      function TestCase({ form }: { form?: string }) {
        return (
          <React.Fragment>
            <form id="first-form" data-testid="first-form" />
            <form id="second-form" data-testid="second-form" />
            <form data-testid="parent-form">
              <NumberFieldBase.Root form={form} inputRef={inputRef}>
                <NumberFieldBase.Input />
              </NumberFieldBase.Root>
            </form>
          </React.Fragment>
        );
      }

      const { rerender } = await render(<TestCase form="first-form" />);
      const input = screen.getByRole<HTMLInputElement>('textbox');
      expect(input.form).toBe(screen.getByTestId('first-form'));
      expect(inputRef.current?.form).toBe(input.form);

      await rerender(<TestCase form="second-form" />);
      expect(input.form).toBe(screen.getByTestId('second-form'));
      expect(inputRef.current?.form).toBe(input.form);

      await rerender(<TestCase />);
      expect(input.form).toBe(screen.getByTestId('parent-form'));
      expect(inputRef.current?.form).toBe(input.form);
    });

    it('triggers native HTML validation on submit', async () => {
      const { user } = await render(
        <Form>
          <Field.Root name="test" data-testid="field">
            <NumberField required />
            <Field.Error match="valueMissing" data-testid="error">
              required
            </Field.Error>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const submit = screen.getByText('Submit');

      expect(screen.queryByTestId('error')).toBe(null);

      await user.click(submit);

      const error = screen.getByTestId('error');
      expect(error).toHaveTextContent('required');
    });

    it('focuses the input when the field receives an error from Form', async () => {
      function App() {
        const [errors, setErrors] = React.useState<Form.Props['errors']>({});
        return (
          <Form
            errors={errors}
            onSubmit={(event) => {
              event.preventDefault();
              setErrors({ quantity: 'server error' });
            }}
          >
            <Field.Root name="quantity" data-testid="field">
              <NumberField defaultValue={1} />
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>
        );
      }

      const { user } = await render(<App />);
      expect(screen.queryByTestId('error')).toBe(null);
      const submit = screen.getByText('Submit');
      await user.click(submit);

      const input = screen.getByRole('textbox');
      expect(input).toHaveFocus();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByTestId('error')).toHaveTextContent('server error');
    });

    it('clears external errors on change', async () => {
      await render(
        <Form
          errors={{
            test: 'test',
          }}
        >
          <Field.Root name="test" data-testid="field">
            <NumberField defaultValue={1} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      const input = screen.getByRole('textbox');

      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByTestId('error')).toHaveTextContent('test');

      fireEvent.change(input, { target: { value: '5' } });

      expect(input).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByTestId('error')).toBe(null);
    });

    it('revalidates immediately after form submission errors using increment button', async () => {
      const { user } = await render(
        <Form>
          <Field.Root name="quantity">
            <NumberField required />
            <Field.Error match="valueMissing" data-testid="error">
              required
            </Field.Error>
          </Field.Root>
          <button type="submit" data-testid="submit">
            Submit
          </button>
        </Form>,
      );

      const submit = screen.getByTestId('submit');
      await user.click(submit);

      expect(screen.getByTestId('error')).toHaveTextContent('required');
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('aria-invalid', 'true');

      const incrementButton = screen.getByLabelText('Increase');
      await user.click(incrementButton);

      expect(screen.queryByTestId('error')).toBe(null);
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    it('should handle browser autofill', async () => {
      const onValueChange = vi.fn();

      await render(
        <Field.Root name="quantity">
          <NumberFieldBase.Root onValueChange={onValueChange}>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByRole('textbox');
      const hiddenInput = document.querySelector('input[type="number"][name="quantity"]');

      expect(hiddenInput).not.toBe(null);
      fireEvent.change(hiddenInput!, { target: { value: '42' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(42);
      expect(input).toHaveValue('42');
    });

    it('validates the parsed number when handling browser autofill', async () => {
      const validate = vi.fn((_value: unknown) => null);

      await render(
        <Field.Root name="quantity" validationMode="onChange" validate={validate}>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const hiddenInput = document.querySelector('input[type="number"][name="quantity"]');

      expect(hiddenInput).not.toBe(null);
      fireEvent.change(hiddenInput!, { target: { value: '42' } });

      expect(validate).toHaveBeenCalled();
      expect(validate.mock.calls.every(([value]) => value === 42)).toBe(true);
      expect(validate.mock.lastCall?.[0]).toBe(42);
    });

    it.each([
      { lockState: 'readOnly', ariaInvalid: 'true' },
      { lockState: 'disabled', ariaInvalid: null },
    ] as const)(
      'ignores hidden-input autofill when $lockState inside Field',
      async ({ lockState, ariaInvalid }) => {
        const onValueChange = vi.fn();

        await render(
          <Form errors={{ quantity: 'test' }}>
            <Field.Root name="quantity">
              <NumberFieldBase.Root
                defaultValue={1}
                readOnly={lockState === 'readOnly'}
                disabled={lockState === 'disabled'}
                onValueChange={onValueChange}
              >
                <NumberFieldBase.Input />
              </NumberFieldBase.Root>
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>,
        );

        const input = screen.getByRole('textbox');
        const hiddenInput = document.querySelector(
          'input[type="number"][name="quantity"]',
        ) as HTMLInputElement;

        expect(hiddenInput).not.toBe(null);
        expect(screen.getByTestId('error')).toHaveTextContent('test');
        // A disabled control is not marked invalid.
        expect(input.getAttribute('aria-invalid')).toBe(ariaInvalid);

        fireEvent.change(hiddenInput, { target: { value: '42' } });

        expect(onValueChange).not.toHaveBeenCalled();
        expect(input).toHaveValue('1');
        expect(screen.getByTestId('error')).toHaveTextContent('test');
      },
    );

    it.each([{ lockState: 'readOnly' }, { lockState: 'disabled' }] as const)(
      'ignores hidden-input autofill when $lockState outside Field',
      async ({ lockState }) => {
        const onValueChange = vi.fn();

        await render(
          <NumberFieldBase.Root
            name="quantity"
            defaultValue={1}
            readOnly={lockState === 'readOnly'}
            disabled={lockState === 'disabled'}
            onValueChange={onValueChange}
          >
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>,
        );

        const input = screen.getByRole('textbox');
        const hiddenInput = document.querySelector(
          'input[type="number"][name="quantity"]',
        ) as HTMLInputElement;

        expect(hiddenInput).not.toBe(null);

        fireEvent.change(hiddenInput, { target: { value: '42' } });

        expect(onValueChange).not.toHaveBeenCalled();
        expect(input).toHaveValue('1');
      },
    );
  });

  describe('Field', () => {
    it('[data-touched]', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(input).toHaveAttribute('data-touched', '');
    });

    it('[data-dirty]', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      expect(input).not.toHaveAttribute('data-dirty');

      fireEvent.change(input, { target: { value: '1' } });

      expect(input).toHaveAttribute('data-dirty', '');
    });

    it('updates [data-dirty] when the controlled value changes externally', async () => {
      function App() {
        const [value, setValue] = React.useState<number | null>(1);
        return (
          <Field.Root>
            <NumberField value={value} onValueChange={setValue} />
            <button onClick={() => setValue(2)}>change</button>
            <button onClick={() => setValue(1)}>reset</button>
          </Field.Root>
        );
      }

      await render(<App />);
      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('data-dirty');

      fireEvent.click(screen.getByText('change'));
      expect(input).toHaveAttribute('data-dirty', '');

      fireEvent.click(screen.getByText('reset'));
      expect(input).not.toHaveAttribute('data-dirty');

      fireEvent.change(input, { target: { value: '7' } });
      expect(input).toHaveAttribute('data-dirty', '');

      fireEvent.click(screen.getByText('reset'));
      expect(input).not.toHaveAttribute('data-dirty');
    });

    it('validates a required field when its first edit clears the initial number', async () => {
      await render(
        <Field.Root validationMode="onChange">
          <NumberField defaultValue={5} required />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('aria-invalid');
      fireEvent.change(input, { target: { value: '' } });
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it('marks a controlled change dirty when the input remounts', async () => {
      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <Field.Root data-testid="field">
            <NumberFieldBase.Root value={value} onValueChange={setValue}>
              <NumberFieldBase.Input key={value} />
            </NumberFieldBase.Root>
          </Field.Root>
        );
      }

      const { user } = await render(<App />);
      const field = screen.getByTestId('field');
      expect(field).not.toHaveAttribute('data-dirty');
      await user.click(screen.getByRole('textbox'));
      await user.keyboard('[ArrowUp]');
      expect(screen.getByRole('textbox')).toHaveValue('6');
      expect(field).toHaveAttribute('data-dirty');
    });

    it('does not set [data-dirty] when the parent rejects a change', async () => {
      const onValueChange = vi.fn();
      await render(
        <Field.Root>
          <NumberField value={1} onValueChange={onValueChange} />
        </Field.Root>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Increase' }));

      expect(onValueChange.mock.lastCall?.[0]).toBe(2);
      expect(screen.getByRole('textbox')).not.toHaveAttribute('data-dirty');
    });

    it('sets [data-dirty] when blur rounds the initial value', async () => {
      await render(
        <Field.Root>
          <NumberField defaultValue={1.239} format={{ maximumFractionDigits: 2 }} />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      expect(input).not.toHaveAttribute('data-dirty');

      await act(async () => input.blur());
      expect(input).toHaveAttribute('data-dirty', '');
    });

    it('keeps updating [data-dirty] while the field is disabled after being enabled', async () => {
      function App(props: NumberFieldBase.Root.Props) {
        return (
          <Field.Root>
            <NumberField {...props} />
          </Field.Root>
        );
      }

      const { setProps } = await render(<App value={1} disabled={false} />);
      const input = screen.getByRole('textbox');
      expect(input).not.toHaveAttribute('data-dirty');

      await setProps({ value: 2, disabled: false });
      expect(input).toHaveAttribute('data-dirty', '');

      await setProps({ value: 2, disabled: true });
      expect(input).toHaveAttribute('data-dirty', '');

      await setProps({ value: 1, disabled: true });
      expect(input).not.toHaveAttribute('data-dirty');

      await setProps({ value: 1, disabled: false });
      expect(input).not.toHaveAttribute('data-dirty');
    });

    it('keeps a field pristine when it is enabled with a new value', async () => {
      function App(props: { value: number; disabled: boolean }) {
        return (
          <Field.Root>
            <NumberField {...props} />
          </Field.Root>
        );
      }

      const { setProps } = await render(<App value={1} disabled />);
      const input = screen.getByRole('textbox');

      await setProps({ value: 2, disabled: true });
      expect(input).not.toHaveAttribute('data-dirty');

      await setProps({ value: 1, disabled: false });
      expect(input).not.toHaveAttribute('data-dirty');

      await setProps({ value: 2, disabled: false });
      expect(input).toHaveAttribute('data-dirty', '');
    });

    describe('[data-filled]', () => {
      it('adds [data-filled] attribute when filled', async () => {
        await render(
          <Field.Root>
            <NumberFieldBase.Root>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
          </Field.Root>,
        );

        const input = screen.getByTestId('input');

        expect(input).not.toHaveAttribute('data-filled');

        fireEvent.change(input, { target: { value: '1' } });

        expect(input).toHaveAttribute('data-filled', '');

        fireEvent.change(input, { target: { value: '' } });

        expect(input).not.toHaveAttribute('data-filled');
      });

      it('has [data-filled] attribute when already filled', async () => {
        await render(
          <Field.Root>
            <NumberFieldBase.Root defaultValue={1}>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
          </Field.Root>,
        );

        const input = screen.getByTestId('input');

        expect(input).toHaveAttribute('data-filled');

        fireEvent.change(input, { target: { value: '' } });

        expect(input).not.toHaveAttribute('data-filled');
      });
    });

    it('[data-filled]', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input data-testid="input" />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('data-focused');

      fireEvent.focus(input);

      expect(input).toHaveAttribute('data-focused', '');

      fireEvent.blur(input);

      expect(input).not.toHaveAttribute('data-focused');
    });

    it('adds [data-focused] attribute on every focus', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input data-testid="input" />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      fireEvent.focus(input);
      expect(input).toHaveAttribute('data-focused', '');

      fireEvent.blur(input);
      expect(input).not.toHaveAttribute('data-focused');

      fireEvent.focus(input);
      expect(input).toHaveAttribute('data-focused', '');
    });

    describe('[data-focused] without a blur event', () => {
      function NumberFields(props: { firstMounted?: boolean; firstDisabled?: boolean }) {
        const { firstMounted = true, firstDisabled = false } = props;
        return (
          <Field.Root data-testid="root">
            {firstMounted && (
              <NumberFieldBase.Root disabled={firstDisabled}>
                <NumberFieldBase.Input data-testid="first" />
              </NumberFieldBase.Root>
            )}
          </Field.Root>
        );
      }

      it('is removed when the focused input becomes disabled', async () => {
        const { setProps } = await render(<NumberFields />);

        const input = screen.getByTestId('first');
        act(() => {
          input.focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
        expect(input).not.toHaveAttribute('data-focused');
      });

      it('is removed when the focused input unmounts', async () => {
        const { setProps } = await render(<NumberFields />);

        act(() => {
          screen.getByTestId('first').focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
      });
    });

    it('prop: validate', async () => {
      await render(
        <Field.Root validationMode="onBlur" validate={() => 'error'}>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
          <Field.Error data-testid="error" />
        </Field.Root>,
      );

      const input = screen.getByRole('textbox');

      expect(input).not.toHaveAttribute('aria-invalid');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    describe('prop: validationMode', () => {
      it('onSubmit', async () => {
        await render(
          <Form>
            <Field.Root validate={(value) => (value === 1 ? 'custom error' : null)}>
              <NumberFieldBase.Root required data-testid="root">
                <NumberFieldBase.Input data-testid="input" />
              </NumberFieldBase.Root>
              <Field.Error data-testid="error" match="valueMissing">
                valueMissing error
              </Field.Error>
              <Field.Error data-testid="error" match="customError" />
            </Field.Root>
            <button type="submit">submit</button>
          </Form>,
        );

        const input = screen.getByRole('textbox');
        expect(input).not.toHaveAttribute('aria-invalid');

        fireEvent.change(input, { target: { value: '1' } });
        fireEvent.blur(input);
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);

        fireEvent.change(input, { target: { value: '' } });
        fireEvent.blur(input);
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);

        fireEvent.click(screen.getByText('submit'));
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByTestId('error')).toHaveTextContent('valueMissing error');
        expect(screen.getByTestId('root')).toHaveAttribute('data-invalid');
        expect(input).toHaveAttribute('data-invalid');

        fireEvent.change(input, { target: { value: '2' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);
        expect(screen.getByTestId('root')).not.toHaveAttribute('data-invalid');
        expect(input).not.toHaveAttribute('data-invalid');
        expect(screen.getByTestId('root')).toHaveAttribute('data-valid');
        expect(input).toHaveAttribute('data-valid');
        // re-invalidate the field value
        fireEvent.change(input, { target: { value: '1' } });
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByTestId('error')).toHaveTextContent('custom error');

        fireEvent.change(input, { target: { value: '3' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);

        fireEvent.change(input, { target: { value: '' } });
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByTestId('error')).toHaveTextContent('valueMissing error');
      });

      it('onChange', async () => {
        await render(
          <Field.Root
            validationMode="onChange"
            validate={(value) => {
              return value === 1 ? 'error' : null;
            }}
          >
            <NumberFieldBase.Root>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
          </Field.Root>,
        );

        const input = screen.getByTestId('input');

        expect(input).not.toHaveAttribute('aria-invalid');

        fireEvent.change(input, { target: { value: '1' } });

        expect(input).toHaveAttribute('aria-invalid', 'true');
      });

      it('revalidates when the controlled value changes externally', async () => {
        const validateSpy = vi.fn((value: unknown) =>
          (value as number | null) === 5 ? 'error' : null,
        );

        function App() {
          const [value, setValue] = React.useState<number | null>(null);

          return (
            <React.Fragment>
              <Field.Root validationMode="onChange" validate={validateSpy} name="quantity">
                <NumberFieldBase.Root value={value} onValueChange={(next) => setValue(next)}>
                  <NumberFieldBase.Input data-testid="input" />
                </NumberFieldBase.Root>
              </Field.Root>
              <button type="button" onClick={() => setValue(5)}>
                Set externally
              </button>
            </React.Fragment>
          );
        }

        await render(<App />);

        const input = screen.getByTestId('input');
        const toggle = screen.getByText('Set externally');

        expect(input).not.toHaveAttribute('aria-invalid');
        const initialCallCount = validateSpy.mock.calls.length;

        fireEvent.click(toggle);

        expect(validateSpy.mock.calls.length).toBe(initialCallCount + 1);
        expect(validateSpy.mock.lastCall?.[0]).toBe(5);
        expect(input).toHaveAttribute('aria-invalid', 'true');
      });

      it('onBlur', async () => {
        await render(
          <Field.Root
            validationMode="onBlur"
            validate={(value) => {
              return value === 1 ? 'error' : null;
            }}
          >
            <NumberFieldBase.Root required>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
            <Field.Error data-testid="error" />
          </Field.Root>,
        );

        const input = screen.getByTestId('input');
        expect(input).not.toHaveAttribute('aria-invalid');

        fireEvent.change(input, { target: { value: '1' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        fireEvent.blur(input);
        expect(input).toHaveAttribute('aria-invalid', 'true');
        // revalidation
        fireEvent.change(input, { target: { value: '2' } });
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByTestId('error')).toBe(null);
      });
    });

    // Chromium shows a native validation popup when stepMismatch occurs that blocks the test
    it.skipIf(!isJSDOM)(
      'prevents form submission when the value does not match the step',
      async () => {
        const handleSubmit = vi.fn();
        await render(
          <form onSubmit={handleSubmit}>
            <NumberFieldBase.Root name="quantity" defaultValue={0} min={0} step={0.1}>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
            <button type="submit">submit</button>
          </form>,
        );

        const input = screen.getByTestId('input');

        await act(async () => {
          input.focus();
        });

        fireEvent.change(input, { target: { value: '0.11' } });
        fireEvent.click(screen.getByText('submit'));

        expect(handleSubmit.mock.calls.length).toBe(0);

        fireEvent.change(input, { target: { value: '0.1' } });
        fireEvent.click(screen.getByText('submit'));

        expect(handleSubmit.mock.calls.length).toBe(1);
        expect(new FormData(handleSubmit.mock.calls[0][0].target).get('quantity')).toBe('0.1');
      },
    );

    it('prevents Form/Field submission when the value does not match the step', async () => {
      const handleSubmit = vi.fn();
      await render(
        <Form onFormSubmit={handleSubmit}>
          <Field.Root name="quantity">
            <NumberFieldBase.Root defaultValue={0} min={0} step={0.1}>
              <NumberFieldBase.Input data-testid="input" />
            </NumberFieldBase.Root>
            <Field.Error match="stepMismatch" data-testid="error">
              step mismatch
            </Field.Error>
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const input = screen.getByTestId('input');

      await act(async () => {
        input.focus();
      });

      expect(screen.queryByTestId('error')).toBe(null);

      fireEvent.change(input, { target: { value: '0.11' } });
      fireEvent.click(screen.getByText('submit'));

      expect(handleSubmit.mock.calls.length).toBe(0);
      expect(screen.getByTestId('error')).toHaveTextContent('step mismatch');

      fireEvent.change(input, { target: { value: '0.1' } });
      fireEvent.click(screen.getByText('submit'));

      expect(handleSubmit.mock.calls.length).toBe(1);
      expect(handleSubmit.mock.calls[0][0].quantity).toBe(0.1);
    });

    it('disables the input when disabled=true', async () => {
      await render(
        <Field.Root disabled>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      expect(input).toHaveAttribute('disabled', '');
    });

    it('does not disable the input when disabled=false', async () => {
      await render(
        <Field.Root disabled={false}>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      expect(input).not.toHaveAttribute('disabled');
    });

    it('keeps the error of the number restored on blur', async () => {
      await render(
        <form aria-label="Order">
          <Field.Root
            validationMode="onBlur"
            validate={(value) => (value === 5 ? 'Unavailable' : null)}
          >
            <NumberField name="amount" defaultValue={5} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </form>,
      );
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());
      await act(async () => input.blur());
      expect(screen.getByTestId('error')).toHaveTextContent('Unavailable');

      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      expect(input).toHaveValue('-');
      await act(async () => input.blur());

      expect(input).toHaveValue('5');
      expect(screen.queryByTestId('error')).not.toBe(null);
      expect(form.checkValidity()).toBe(false);
    });

    it.each([
      {
        name: 'typed',
        restore: (input: HTMLInputElement) => fireEvent.change(input, { target: { value: '5' } }),
      },
      {
        name: 'pasted',
        restore: (input: HTMLInputElement) => {
          input.select();
          pasteText(input, '5');
        },
      },
      {
        name: 'set with Home',
        restore: (input: HTMLInputElement) => fireEvent.keyDown(input, { key: 'Home' }),
      },
    ])('clears the error of submitted text once the number is $name again', async ({ restore }) => {
      await render(
        <Form aria-label="Order">
          <Field.Root name="amount">
            <NumberField defaultValue={5} min={5} allowOutOfRange required />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.submit(screen.getByRole('form'));
      expect(screen.queryByTestId('error')).not.toBe(null);

      restore(input);
      expect(input).toHaveValue('5');
      expect(screen.queryByTestId('error')).toBe(null);
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    it.each([
      {
        name: 'typed',
        restore: (input: HTMLInputElement) => fireEvent.change(input, { target: { value: '5' } }),
      },
      { name: 'restored on blur', restore: (input: HTMLInputElement) => input.blur() },
    ])('clears the server error of empty text once the number is $name', async ({ restore }) => {
      const submitted: unknown[] = [];
      function App() {
        const [errors, setErrors] = React.useState<Form.Props['errors']>({});
        return (
          <Form
            aria-label="Order"
            errors={errors}
            onFormSubmit={({ amount }) => {
              submitted.push(amount);
              setErrors(amount == null ? { amount: 'Amount is required' } : {});
            }}
          >
            <Field.Root name="amount">
              <NumberField defaultValue={5} />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>
        );
      }

      await render(<App />);
      const input = screen.getByRole<HTMLInputElement>('textbox');
      const form = screen.getByRole('form');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.submit(form);
      expect(screen.queryByTestId('error')).not.toBe(null);

      await act(async () => {
        restore(input);
      });
      expect(input).toHaveValue('5');
      expect(screen.queryByTestId('error')).toBe(null);

      fireEvent.submit(form);
      expect(submitted).toEqual([null, 5]);
    });

    it.each([{ validationMode: 'onSubmit' as const }, { validationMode: 'onBlur' as const }])(
      'ignores a pending $validationMode validation of empty text once the number is typed again',
      async ({ validationMode }) => {
        const pending: Array<() => void> = [];
        await render(
          <Form aria-label="Order" validationMode={validationMode} onFormSubmit={() => {}}>
            <Field.Root
              name="amount"
              validate={(value) =>
                new Promise<string | null>((resolve) => {
                  pending.push(() => resolve(value === null ? 'Required' : null));
                })
              }
            >
              <NumberField defaultValue={5} />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>,
        );
        const input = screen.getByRole('textbox');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        fireEvent.submit(screen.getByRole('form'));
        expect(pending).toHaveLength(1);

        fireEvent.change(input, { target: { value: '5' } });
        await act(async () => pending.forEach((resolve) => resolve()));
        expect(screen.queryByTestId('error')).toBe(null);
      },
    );

    it('still validates a debounced number that is typed again', async () => {
      const validate = vi.fn(() => null);
      await render(
        <Field.Root validationMode="onChange" validationDebounceTime={10} validate={validate}>
          <NumberField defaultValue={5} />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '6' } });
      fireEvent.change(input, { target: { value: '-' } });
      expect(validate).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: '6' } });
      await waitFor(() => {
        expect(validate).toHaveBeenCalledExactlyOnceWith(6, expect.anything());
      });
    });

    it.each([
      {
        name: 'typed again',
        restore: (input: HTMLInputElement) => fireEvent.change(input, { target: { value: '5' } }),
      },
      { name: 'restored on blur', restore: (input: HTMLInputElement) => input.blur() },
    ])('keeps the server error of a number that is $name without a submit', async ({ restore }) => {
      await render(
        <Form errors={{ amount: 'Taken' }}>
          <Field.Root name="amount">
            <NumberField defaultValue={5} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      expect(input).toHaveValue('-');
      await act(async () => {
        restore(input);
      });

      expect(input).toHaveValue('5');
      expect(screen.getByTestId('error')).toHaveTextContent('Taken');
    });

    it.each([
      { when: 'after', resolveFirst: false, calls: 1 },
      // It read the empty input, so the number is checked again.
      { when: 'before', resolveFirst: true, calls: 2 },
    ])(
      'keeps a pending validation that resolves $when the number is restored on blur',
      async ({ resolveFirst, calls }) => {
        const pending: Array<() => void> = [];
        await render(
          <Field.Root
            validationMode="onBlur"
            validate={(value) =>
              new Promise<string | null>((resolve) => {
                pending.push(() => resolve(value === 5 ? 'Unavailable' : null));
              })
            }
          >
            <NumberField defaultValue={5} />
            <Field.Error data-testid="error" />
          </Field.Root>,
        );
        const input = screen.getByRole('textbox');
        const resolveAll = () => act(async () => pending.forEach((resolve) => resolve()));
        await act(async () => input.focus());
        await act(async () => input.blur());

        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        if (resolveFirst) {
          await resolveAll();
        }
        await act(async () => input.blur());
        expect(input).toHaveValue('5');

        await resolveAll();
        expect(screen.getByTestId('error')).toHaveTextContent('Unavailable');
        expect(pending).toHaveLength(calls);
      },
    );

    it.each([
      { name: 'rechecks the same number', emptyError: 'Required', text: '5', calls: [null, 5] },
      { name: 'does not check a new number', emptyError: 'Required', text: '7', calls: [null] },
      { name: 'does not check the number', emptyError: null, text: '5', calls: [null] },
    ])(
      '$name typed after empty text was validated as $emptyError',
      async ({ emptyError, text, calls }) => {
        const actionsRef = React.createRef<Field.Root.Actions>();
        const validate = vi.fn((value: unknown) => (value === null ? emptyError : 'Unavailable'));
        await render(
          <Field.Root actionsRef={actionsRef} validate={validate}>
            <NumberField defaultValue={5} />
          </Field.Root>,
        );
        const input = screen.getByRole('textbox');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-' } });
        await act(async () => actionsRef.current?.validate());
        fireEvent.change(input, { target: { value: text } });

        expect(validate.mock.calls.map((call) => call[0])).toEqual(calls);
      },
    );

    it('validates a number on change when it is typed again after empty text was validated', async () => {
      const actionsRef = React.createRef<Field.Root.Actions>();
      await render(
        <Field.Root
          actionsRef={actionsRef}
          validationMode="onChange"
          validate={(value) => (value === 5 ? 'Unavailable' : null)}
        >
          <NumberField defaultValue={5} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      await act(async () => actionsRef.current?.validate());
      expect(screen.queryByTestId('error')).toBe(null);

      fireEvent.change(input, { target: { value: '5' } });
      expect(screen.getByTestId('error')).toHaveTextContent('Unavailable');
    });

    it.each([
      {
        name: 'typed again',
        restore: (input: HTMLInputElement) => fireEvent.change(input, { target: { value: '-5' } }),
      },
      { name: 'restored on blur', restore: (input: HTMLInputElement) => input.blur() },
    ])(
      'clears the required error of a debounced validation once the number is $name',
      async ({ restore }) => {
        const validate = vi.fn(() => null);
        await render(
          <Field.Root validationMode="onChange" validationDebounceTime={10} validate={validate}>
            <NumberField required />
            <Field.Error data-testid="error" />
          </Field.Root>,
        );
        const input = screen.getByRole<HTMLInputElement>('textbox');
        await act(async () => input.focus());
        fireEvent.change(input, { target: { value: '-5' } });
        fireEvent.change(input, { target: { value: '-' } });
        await waitFor(() => {
          expect(screen.queryByTestId('error')).not.toBe(null);
        });
        validate.mockClear();

        await act(async () => {
          restore(input);
        });
        expect(input).toHaveValue('-5');
        await waitFor(() => {
          expect(validate).toHaveBeenCalledWith(-5, expect.anything());
        });
        expect(screen.queryByTestId('error')).toBe(null);
      },
    );

    it('restores the range error after a validation finished over unparseable text', async () => {
      const pending: Array<() => void> = [];
      await render(
        <Field.Root
          validationMode="onChange"
          validate={() =>
            new Promise<null>((resolve) => {
              pending.push(() => resolve(null));
            })
          }
        >
          <NumberField max={10} allowOutOfRange />
          <Field.Error match="rangeOverflow" data-testid="error" />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      const resolveAll = () => act(async () => pending.forEach((resolve) => resolve()));
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '50' } });
      fireEvent.change(input, { target: { value: '-' } });
      await resolveAll();
      expect(screen.queryByTestId('error')).toBe(null);

      fireEvent.change(input, { target: { value: '50' } });
      await resolveAll();
      expect(screen.queryByTestId('error')).not.toBe(null);
    });

    it('keeps the server error of a number whose validation finishes over unparseable text', async () => {
      const pending: Array<() => void> = [];
      function App(props: { errors?: Form.Props['errors'] }) {
        return (
          <Form aria-label="Order" onFormSubmit={() => {}} {...props}>
            <Field.Root
              name="amount"
              validate={() =>
                new Promise<null>((resolve) => {
                  pending.push(() => resolve(null));
                })
              }
            >
              <NumberField defaultValue={5} />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>
        );
      }

      const { setProps } = await render(<App />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.submit(screen.getByRole('form'));
      expect(pending).toHaveLength(1);
      await setProps({ errors: { amount: 'Taken' } });

      fireEvent.change(input, { target: { value: '-' } });
      await act(async () => pending.forEach((resolve) => resolve()));
      fireEvent.change(input, { target: { value: '5' } });
      expect(screen.getByTestId('error')).toHaveTextContent('Taken');
    });

    it('ignores a pending actionsRef validation of empty text once the number is typed again', async () => {
      const actionsRef = React.createRef<Field.Root.Actions>();
      const pending: Array<() => void> = [];
      await render(
        <Field.Root
          actionsRef={actionsRef}
          validate={(value) =>
            new Promise<string | null>((resolve) => {
              pending.push(() => resolve(value === null ? 'Required' : null));
            })
          }
        >
          <NumberField defaultValue={5} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      await act(async () => actionsRef.current?.validate());
      expect(pending).toHaveLength(1);

      fireEvent.change(input, { target: { value: '5' } });
      await act(async () => pending.forEach((resolve) => resolve()));
      expect(screen.queryByTestId('error')).toBe(null);
    });

    it('keeps the error of an invalid number that is typed again', async () => {
      const actionsRef = React.createRef<Field.Root.Actions>();
      await render(
        <form aria-label="Order">
          <Field.Root
            actionsRef={actionsRef}
            validate={(value) => (value === 5 ? 'Unavailable' : null)}
          >
            <NumberField name="amount" defaultValue={5} />
            <Field.Error data-testid="error" />
          </Field.Root>
        </form>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => actionsRef.current?.validate());
      expect(screen.queryByTestId('error')).not.toBe(null);

      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      expect(input).toHaveValue('-');
      fireEvent.change(input, { target: { value: '5' } });

      expect(screen.queryByTestId('error')).not.toBe(null);
      expect(screen.getByRole<HTMLFormElement>('form').checkValidity()).toBe(false);
    });

    it('does not validate the number restored on blur before a submit', async () => {
      const validate = vi.fn(() => 'Unavailable');
      const { user } = await render(
        <Form aria-label="Order">
          <Field.Root validate={validate}>
            <NumberField defaultValue={5} />
          </Field.Root>
        </Form>,
      );
      const input = screen.getByRole('textbox');
      await user.click(input);
      fireEvent.change(input, { target: { value: '-' } });
      expect(input).toHaveValue('-');
      await act(async () => input.blur());

      expect(input).toHaveValue('5');
      expect(validate).not.toHaveBeenCalled();

      fireEvent.submit(screen.getByRole('form'));
      expect(validate).toHaveBeenCalledOnce();
    });

    it('waits for blur to validate a number typed over an invalid one', async () => {
      const validate = vi.fn((value: unknown) => (value === 5 ? 'Unavailable' : null));
      await render(
        <Field.Root validationMode="onBlur" validate={validate}>
          <NumberField defaultValue={5} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      await act(async () => input.blur());
      expect(screen.queryByTestId('error')).not.toBe(null);
      validate.mockClear();

      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.change(input, { target: { value: '-5' } });
      expect(validate).not.toHaveBeenCalled();

      await act(async () => input.blur());
      expect(validate.mock.calls.map((call) => call[0])).toEqual([-5]);
    });

    it('is validated with latest value when validationMode=onBlur', async () => {
      const validate = vi.fn(() => 'error');

      await render(
        <Form>
          <Field.Root validationMode="onBlur" validate={validate} name="quantity">
            <NumberFieldBase.Root defaultValue={undefined}>
              <NumberFieldBase.Input />
            </NumberFieldBase.Root>
          </Field.Root>
        </Form>,
      );

      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '1' } });
      fireEvent.blur(input);

      expect(validate.mock.calls.length).toBe(1);
      expect(validate.mock.calls[0]).toEqual([1, { quantity: 1 }]);
    });

    it('is validated with clamped value when validationMode=onBlur', async () => {
      const validate = vi.fn(() => null);

      await render(
        <Form>
          <Field.Root validationMode="onBlur" validate={validate} name="quantity">
            <NumberFieldBase.Root max={10}>
              <NumberFieldBase.Input />
            </NumberFieldBase.Root>
          </Field.Root>
        </Form>,
      );

      const input = screen.getByRole('textbox');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '1000' } });
      fireEvent.blur(input);

      expect(validate.mock.calls.length).toBe(1);
      expect(validate.mock.calls[0]).toEqual([10, { quantity: 10 }]);
      expect(input).toHaveValue('10');
    });

    it('revalidates an external change after a blur that normalizes back to the current value', async () => {
      const validate = (value: unknown) => (value === 5 ? 'error' : null);

      function App() {
        const [value, setValue] = React.useState<number | null>(5);
        return (
          <Form>
            <Field.Root validationMode="onBlur" validate={validate} name="quantity">
              <NumberFieldBase.Root value={value} onValueChange={setValue} max={5}>
                <NumberFieldBase.Input />
              </NumberFieldBase.Root>
            </Field.Root>
            <button type="button" onClick={() => setValue(3)}>
              external
            </button>
          </Form>
        );
      }

      const { user } = await render(<App />);
      const input = screen.getByRole('textbox');

      // Blur after typing a value that clamps back to the current value (5). This sets the
      // internal block-revalidation flag and commits an error, but since the stored value is
      // unchanged `useValueChanged` won't fire to reset the flag.
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '9' } });
      fireEvent.blur(input);
      expect(input).toHaveValue('5');
      expect(input).toHaveAttribute('aria-invalid', 'true');

      // The flag must have been reset on blur so the next external change revalidates and
      // clears the error rather than being swallowed.
      await user.click(screen.getByText('external'));
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    it('Field.Label', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input />
          </NumberFieldBase.Root>
          <Field.Label data-testid="label" />
        </Field.Root>,
      );

      expect(screen.getByTestId('label')).toHaveAttribute('for', screen.getByRole('textbox').id);
    });

    it('Field.Description', async () => {
      await render(
        <Field.Root>
          <NumberFieldBase.Root>
            <NumberFieldBase.Input aria-describedby="external-description" />
          </NumberFieldBase.Root>
          <Field.Description data-testid="description" />
        </Field.Root>,
      );

      expect(screen.getByRole('textbox')).toHaveAttribute(
        'aria-describedby',
        `external-description ${screen.getByTestId('description').id}`,
      );
    });
  });

  describe('prop: inputMode', () => {
    it('should set the inputMode to numeric', async () => {
      await render(<NumberField />);
      const input = screen.getByRole('textbox');
      expect(input).toHaveAttribute('inputmode', 'numeric');
    });
  });

  describe('hidden input', () => {
    function getHiddenInput() {
      const hiddenInput = document.querySelector<HTMLInputElement>(
        'input[aria-hidden][type=number]',
      );
      if (!hiddenInput) {
        throw new Error('Expected a hidden number input.');
      }
      return hiddenInput;
    }

    it('forwards focus to the visible input', async () => {
      await render(<NumberField defaultValue={5} />);

      await act(async () => getHiddenInput().focus());

      expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('places the caret at the end of the visible input when forwarding focus', async () => {
      await render(<NumberField defaultValue={100} />);

      const input = screen.getByRole<HTMLInputElement>('textbox');
      input.setSelectionRange(0, 0);

      await act(async () => getHiddenInput().focus());

      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(input.value.length);
      expect(input.selectionEnd).toBe(input.value.length);
    });

    it('keeps a selection the consumer sets in onFocus when forwarding focus', async () => {
      await render(
        <NumberFieldBase.Root defaultValue={100}>
          <NumberFieldBase.Input onFocus={(event) => event.currentTarget.select()} />
        </NumberFieldBase.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      await act(async () => getHiddenInput().focus());

      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(input.value.length);
    });

    it('clears the value when autofill empties the hidden input', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={5} onValueChange={onValueChange} />);

      fireEvent.change(getHiddenInput(), { target: { value: '' } });

      expect(screen.getByRole('textbox')).toHaveValue('');
      expect(onValueChange.mock.lastCall?.[0]).toBe(null);
    });

    it('applies an autofilled value to the visible input', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField onValueChange={onValueChange} />);

      fireEvent.change(getHiddenInput(), { target: { value: '7' } });

      expect(screen.getByRole('textbox')).toHaveValue('7');
      expect(onValueChange.mock.lastCall?.[0]).toBe(7);
    });

    it.each([
      { name: 'unparseable', text: '-' },
      { name: 'unsaved', text: '2' },
    ])('replaces $name text with an autofilled value', async ({ text }) => {
      await render(
        <form aria-label="Order">
          <NumberField name="amount" defaultValue={5} />
        </form>,
      );
      const input = screen.getByRole('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: text } });
      expect(input).toHaveValue(text);

      fireEvent.change(getHiddenInput(), { target: { value: '8' } });
      expect(new FormData(form).get('amount')).toBe('8');
      expect(input).toHaveValue('8');

      await act(async () => input.blur());
      expect(new FormData(form).get('amount')).toBe('8');
    });

    it('keeps the unsaved text when an autofill over it is canceled', async () => {
      const onValueChange = vi.fn((_value, details) => {
        if (details.reason === REASONS.none) {
          details.cancel();
        }
      });
      const { setProps } = await render(<NumberField onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '1.50' } });

      fireEvent.change(getHiddenInput(), { target: { value: '8' } });
      expect(onValueChange.mock.lastCall?.[0]).toBe(8);
      await setProps({ onValueChange });
      expect(input).toHaveValue('1.50');
    });

    it('validates the autofilled value even when the change is canceled', async () => {
      const validate = vi.fn((_value: unknown) => null);

      await render(
        <Field.Root validate={validate} validationMode="onChange">
          <NumberField onValueChange={(_value, details) => details.cancel()} />
        </Field.Root>,
      );

      fireEvent.change(getHiddenInput(), { target: { value: '7' } });

      expect(screen.getByRole('textbox')).toHaveValue('');
      expect(validate.mock.lastCall?.[0]).toBe(7);
    });

    it('does not validate a canceled autofill value after an earlier edit', async () => {
      const validate = vi.fn((value: unknown) => (value === 42 ? 'Unavailable' : null));

      await render(
        <Field.Root validate={validate} validationMode="onChange">
          <NumberField
            onValueChange={(_value, details) => {
              if (details.reason === REASONS.none) {
                details.cancel();
              }
            }}
          />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '7' } });
      await act(async () => input.blur());
      expect(validate.mock.lastCall?.[0]).toBe(7);

      fireEvent.change(getHiddenInput(), { target: { value: '42' } });
      await flushMicrotasks();

      expect(input).toHaveValue('7');
      expect(validate.mock.calls.map((call) => call[0])).not.toContain(42);
      expect(screen.queryByTestId('error')).toBe(null);
    });
  });

  describe('integration: exotic inputs and IME', () => {
    it('accepts Persian digit keyboard input', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }
      const { user } = await render(<App />);
      const input = screen.getByRole('textbox');

      await user.type(input, '۱۲۳');

      expect(onValueChange.mock.calls.at(-1)?.[0]).toBe(123);
    });

    it.each([
      ['Persian', '۱۲۳', 123],
      ['Arabic-Indic', '١٢٣', 123],
      ['fullwidth', '１２３', 123],
      ['Han', '一二三', 123],
    ] as const)('pastes %s numerals through the input contract', async (_label, text, value) => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={0} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.select();
      pasteText(input, text);

      expect(input).toHaveValue(text);
      expect(onValueChange.mock.lastCall?.[0]).toBe(value);
      expect(onValueChange.mock.lastCall?.[1].reason).toBe(REASONS.inputPaste);
    });

    it('rejects invalid pasted characters without changing the value contract', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={12} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.select();
      pasteText(input, 'abc');

      expect(input).toHaveValue('12');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('parses Persian digits and separators via change events', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }
      await render(<App />);

      const input = screen.getByRole('textbox');
      // ۱۲٫۳۴ => 12.34
      fireEvent.change(input, { target: { value: '۱۲٫۳۴' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(12.34);
    });

    it('parses Persian digits with Arabic group/decimal separators', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }
      await render(<App />);

      const input = screen.getByRole('textbox');
      // ۱۲٬۳۴۵٫۶۷ => 12345.67
      fireEvent.change(input, { target: { value: '۱۲٬۳۴۵٫۶۷' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(12345.67);
    });

    it('parses fullwidth digits and punctuation', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');

      fireEvent.change(input, { target: { value: '１，２３４．５６' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(1234.56);
    });

    it('parses percent and permille signs in exotic forms when formatted as percent', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            format={{ style: 'percent' }}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '١٢٪' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(0.12);

      // reset by typing again
      fireEvent.change(input, { target: { value: '12؉' } });
      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.calls[1][0]).toBe(0.012);
    });

    it('ignores percent and permille symbols when not formatted as percent', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField onValueChange={onValueChange} />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '12' } });
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(12);

      fireEvent.change(input, { target: { value: '12%' } });
      fireEvent.change(input, { target: { value: '12‰' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(input).toHaveValue('12');
    });

    it('parses trailing unicode minus', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '1234−' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(-1234);
    });

    it('treats parentheses negatives as invalid input', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '(1,234.5)' } });

      expect(onValueChange.mock.calls.length).toBe(0);
      expect(input).toHaveValue('');
    });

    it('collapses extra dots from mixed-locale inputs', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [value, setValue] = React.useState<number | null>(null);
        return (
          <NumberField
            value={value}
            onValueChange={(v) => {
              onValueChange(v);
              setValue(v);
            }}
          />
        );
      }

      await render(<App />);

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: '1.234.567.89' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toBe(1234567.89);
    });

    it('allows composition key events (IME) without preventing default', async () => {
      await render(<NumberField />);

      const input = screen.getByRole('textbox');

      await act(async () => input.focus());

      // keyCode 229 indicates a composition key event. React derives `which` from `keyCode`.
      // Use a single-character key that would otherwise be blocked, so only the composition
      // bypass can let it through.
      expect(fireEvent.keyDown(input, { key: 'a', keyCode: 229 })).toBe(true);
    });
  });

  describe.skipIf(isJSDOM)('pasting', () => {
    it('should allow pasting a valid number', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox');

      pasteText(input, '123');
      expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
        123,
        expect.objectContaining({ reason: REASONS.inputPaste }),
      );
      expect(input).toHaveValue('123');
    });

    it('should not allow pasting an invalid number', async () => {
      await render(<NumberField />);
      const input = screen.getByRole('textbox');

      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/plain', 'abc');

      fireEvent.paste(input, { clipboardData: dataTransfer });
      fireEvent.change(input, { target: { value: 'abc' } });
      expect(input).toHaveValue('');
      fireEvent.blur(input);
      expect(input).toHaveValue('');
    });
  });

  describe('pasting at the caret', () => {
    it('ignores a paste that does not parse to a number', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={1} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.select();
      pasteText(input, 'abc');

      expect(input).toHaveValue('1');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it.each([
      { locale: 'de-DE', text: '1 234,56' },
      { locale: 'fr-FR', text: '1 234,56' },
      { locale: 'en-US', text: new Intl.NumberFormat('fr-FR').format(1234.56) },
    ])('submits the space-grouped paste "$text" in $locale', async ({ locale, text }) => {
      const { user } = await render(
        <form aria-label="Order">
          <NumberField defaultValue={5} name="amount" locale={locale} />
        </form>,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox');
      const form = screen.getByRole<HTMLFormElement>('form');
      await user.click(input);
      input.select();
      pasteText(input, text);

      expect(input).toHaveValue(text);
      expect(new FormData(form).get('amount')).toBe('1234.56');

      await user.tab();
      expect(input).toHaveValue(new Intl.NumberFormat(locale).format(1234.56));
    });

    it('does not paste into a readOnly field', async () => {
      await render(<NumberField defaultValue={1} readOnly />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.select();
      pasteText(input, '9');

      expect(input).toHaveValue('1');
    });

    it('inserts pasted text at the caret instead of replacing the whole value', async () => {
      const onValueChange = vi.fn();
      await render(<NumberField defaultValue={123} onValueChange={onValueChange} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.setSelectionRange(3, 3);
      pasteText(input, '5');

      expect(input).toHaveValue('1235');
      expect(onValueChange.mock.lastCall?.[0]).toBe(1235);
    });

    it('leaves the field unchanged when the paste is canceled', async () => {
      const onValueChange = vi.fn((_value, details) => {
        if (details.reason === REASONS.inputPaste) {
          details.cancel();
        }
      });
      const onValueCommitted = vi.fn();
      const props = { defaultValue: 123, onValueChange, onValueCommitted };
      const { setProps } = await render(<NumberField {...props} />);
      const input = screen.getByRole<HTMLInputElement>('textbox');

      await act(async () => input.focus());
      input.setSelectionRange(1, 1);
      pasteText(input, '5');
      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([1523]);
      await setProps(props);
      expect(input).toHaveValue('123');
      expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);

      await act(async () => input.blur());
      expect(input).toHaveValue('123');
      expect(onValueChange).toHaveBeenCalledOnce();
      expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it('keeps the unsaved text when a paste over it is canceled', async () => {
      const onValueChange = vi.fn((_value, details) => {
        if (details.reason === REASONS.inputPaste) {
          details.cancel();
        }
      });
      const { setProps } = await render(<NumberField onValueChange={onValueChange} />);
      const input = screen.getByRole<HTMLInputElement>('textbox');

      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '1.50' } });
      input.setSelectionRange(4, 4);
      pasteText(input, '9');
      expect(onValueChange.mock.lastCall?.[0]).toBe(1.509);
      await setProps({ onValueChange });
      expect(input).toHaveValue('1.50');

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);
    });

    it('replaces the selected range when pasting over a selection', async () => {
      await render(<NumberField defaultValue={123} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.setSelectionRange(1, 2);
      pasteText(input, '9');

      expect(input).toHaveValue('193');
    });

    it('keeps the caret just after the pasted text', async () => {
      await render(<NumberField defaultValue={123} />);
      const input = screen.getByRole('textbox') as HTMLInputElement;

      await act(async () => input.focus());
      input.setSelectionRange(1, 2);
      pasteText(input, '9');

      expect(input).toHaveValue('193');
      expect(input.selectionStart).toBe(2);
      expect(input.selectionEnd).toBe(2);
    });
  });

  it('should allow navigation keys and not prevent their default behavior', async () => {
    await render(<NumberField />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: '123' } });

    const navigateKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter'];
    navigateKeys.forEach((key) => {
      // `fireEvent` returns `false` when the event's default action was prevented.
      expect(fireEvent.keyDown(input, { key })).toBe(true);
    });
  });

  it('does not prevent native caret movement for Home/End without min/max', async () => {
    await render(<NumberField defaultValue={5} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    input.focus();

    ['Home', 'End'].forEach((key) => {
      // `fireEvent` returns `false` when the event's default action was prevented.
      expect(fireEvent.keyDown(input, { key })).toBe(true);
    });
    expect(input).toHaveValue('5');
  });

  it('does not swallow non-printing keys it does not handle', async () => {
    await render(<NumberField defaultValue={5} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    input.focus();

    ['PageUp', 'PageDown', 'Insert', 'F5'].forEach((key) => {
      // `fireEvent` returns `false` when the event's default action was prevented.
      expect(fireEvent.keyDown(input, { key })).toBe(true);
    });
  });

  describe('prop: locale', () => {
    it('should set the locale of the input', async () => {
      await render(<NumberField defaultValue={1000.5} locale="de-DE" />);
      const input = screen.getByRole('textbox');

      // In German locale, numbers use dot as thousands separator and comma as decimal separator
      const expectedValue = new Intl.NumberFormat('de-DE').format(1000.5);
      expect(input).toHaveValue(expectedValue);
    });

    it('steps from the number typed before the locale changed', async () => {
      const onValueChange = vi.fn();
      const { setProps } = await render(
        <NumberField locale="en-US" allowWheelScrub onValueChange={onValueChange} />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.change(input, { target: { value: '1.5' } });
      expect(onValueChange.mock.lastCall?.[0]).toBe(1.5);

      await setProps({ locale: 'de-DE' });
      fireEvent.wheel(input, { deltaY: -1 });

      expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);
    });

    it('keeps the number typed before the locale changed when a wheel step is canceled and the input blurs', async () => {
      const onValueChange = vi.fn((_value, details) => {
        if (details.reason === REASONS.wheel) {
          details.cancel();
        }
      });
      const onValueCommitted = vi.fn();
      const { setProps } = await render(
        <NumberField
          locale="en-US"
          allowWheelScrub
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        />,
      );
      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      fireEvent.change(input, { target: { value: '1.5' } });
      await setProps({ locale: 'de-DE' });
      fireEvent.wheel(input, { deltaY: -1 });
      expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);

      await act(async () => input.blur());

      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([1.5, 2.5]);
      expect(onValueCommitted.mock.calls.map((call) => call[0])).not.toContain(15);
      expect(input).toHaveValue(new Intl.NumberFormat('de-DE').format(1.5));
    });

    it('should use the default locale if no locale is provided', async () => {
      await render(<NumberField defaultValue={1000.5} />);
      const input = screen.getByRole('textbox');
      const expectedValue = new Intl.NumberFormat().format(1000.5);
      expect(input).toHaveValue(expectedValue);
    });

    it('should handle locales using space as the thousands separator', async () => {
      await render(<NumberField defaultValue={12345.5} locale="pl" />);

      const input = screen.getByRole('textbox');
      const expectedValue = new Intl.NumberFormat('pl').format(12345.5);
      expect(input).toHaveValue(expectedValue);

      const incrementButton = screen.getByLabelText('Increase');
      fireEvent.click(incrementButton);

      const newExpectedValue = new Intl.NumberFormat('pl').format(12346.5);
      expect(input).toHaveValue(newExpectedValue);
    });
  });
});
