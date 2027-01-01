import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { act, screen, fireEvent } from '@mui/internal-test-utils';
import { NumberField } from '@base-ui/react/number-field';
import { Field } from '@base-ui/react/field';
import { SafeReact } from '@base-ui/utils/safeReact';
import { createRenderer, describeConformance, pasteText } from '#test-utils';
import { REASONS } from '../../internals/reasons';

describe('<NumberField.Input />', () => {
  const { render } = createRenderer();

  function pasteWithError(target: HTMLElement, error: Error) {
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData() {
          throw error;
        },
      },
    });

    fireEvent(target, pasteEvent);

    return pasteEvent;
  }

  describeConformance(<NumberField.Input />, () => ({
    refInstanceof: window.HTMLInputElement,
    render(node) {
      return render(<NumberField.Root>{node}</NumberField.Root>);
    },
  }));

  it('throws a descriptive error when rendered outside <NumberField.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<NumberField.Input />)).rejects.toThrow(
        'NumberFieldRootContext is missing. NumberField parts must be placed within <NumberField.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('has textbox role', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );
    expect(screen.queryByRole('textbox')).not.toBe(null);
  });

  it('allows overriding the form provided by the root', async () => {
    await render(
      <React.Fragment>
        <form id="root-form" />
        <form id="input-form" data-testid="input-form" />
        <NumberField.Root form="root-form">
          <NumberField.Input form="input-form" />
        </NumberField.Root>
      </React.Fragment>,
    );

    expect(screen.getByRole<HTMLInputElement>('textbox').form).toBe(
      screen.getByTestId('input-form'),
    );
  });

  it('should not allow non-numeric characters on change', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(input).toHaveValue('');
  });

  it('should not allow non-numeric characters on keydown', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'a' });
    expect(input).toHaveValue('');
  });

  it('should allow numeric characters on change', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '123' } });
    expect(input).toHaveValue('123');
  });

  it('should increment on keydown ArrowUp', async () => {
    await render(
      <NumberField.Root defaultValue={0}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveValue('1');
  });

  it('should decrement on keydown ArrowDown', async () => {
    await render(
      <NumberField.Root defaultValue={0}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveValue('-1');
  });

  it('should set the value to min on keydown Home', async () => {
    await render(
      <NumberField.Root min={-10} max={10}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'Home' });
    expect(input).toHaveValue('-10');
  });

  it('should set the value to max on keydown End', async () => {
    await render(
      <NumberField.Root min={-10} max={10}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'End' });
    expect(input).toHaveValue('10');
  });

  it('uses smallStep and snapOnStep when holding Alt with ArrowUp/ArrowDown', async () => {
    await render(
      <NumberField.Root defaultValue={0.15} smallStep={0.1} snapOnStep>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowUp', altKey: true });
    expect(input).toHaveValue(new Intl.NumberFormat().format(0.3));
    fireEvent.keyDown(input, { key: 'ArrowDown', altKey: true });
    expect(input).toHaveValue(new Intl.NumberFormat().format(0.2));
  });

  it('advances by a smallStep finer than 3 fraction digits', async () => {
    const onValueChange = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(0);
      return (
        <NumberField.Root
          value={value}
          smallStep={0.0001}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    await render(<Controlled />);

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    fireEvent.keyDown(input, { key: 'ArrowUp', altKey: true });

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.0001);
    expect(input).toHaveValue('0');
  });

  it('increments with keyboard from numeric state, not rounded display text', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root defaultValue={1.23456} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => input.focus());

    // Synced display shows the rounded `1.235`; stepping must advance the full-precision
    // numeric value (matching the button path), not the parsed display string.
    fireEvent.keyDown(input, { key: 'ArrowUp' });

    expect(onValueChange.mock.lastCall?.[0]).toBe(2.23456);
  });

  it('decrements with keyboard from numeric state, not rounded display text', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root defaultValue={1.23456} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => input.focus());

    // ArrowDown must step from the full-precision numeric value (0.23456), not the rounded
    // display (which would yield 0.235).
    fireEvent.keyDown(input, { key: 'ArrowDown' });

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.23456);
  });

  it('increments with keyboard from numeric state after a no-edit blur cycle', async () => {
    const onValueChange = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => input.focus());
    await user.keyboard('1.23456');
    fireEvent.blur(input);
    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => input.focus());
    fireEvent.keyDown(input, { key: 'ArrowUp' });

    expect(onValueChange.mock.lastCall?.[0]).toBe(2.23456);
  });

  it('steps keyboard from dirty input text when the controlled value lags onValueChange', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root value={0} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    // The parent intentionally never mirrors `onValueChange` back into `value`, so the numeric
    // state stays 0 while the visible text is dirty.
    fireEvent.change(input, { target: { value: '1.5' } });
    expect(onValueChange.mock.lastCall?.[0]).toBe(1.5);

    // ArrowUp must step from the dirty text (1.5 -> 2.5), not the stale numeric state (0 -> 1).
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);
  });

  it('does not commit a stale value when a synced keyboard step is canceled after an external change', async () => {
    const onValueCommitted = vi.fn();
    let cancelNextChange = false;

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(0);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val, details) => {
            if (cancelNextChange) {
              details.cancel();
              return;
            }
            setValue(val);
          }}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
          <button onClick={() => setValue(10)}>external</button>
        </NumberField.Root>
      );
    }

    await render(<Controlled />);
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    // A prior committed keyboard step populates the internal `lastChangedValueRef` (1).
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onValueCommitted.mock.calls.length).toBe(1);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1);

    // The controlled value changes externally to 10.
    fireEvent.click(screen.getByText('external'));

    // Canceling the next keyboard step must not commit the stale earlier value (1): the synced
    // path now refreshes the commit ref to the current value before stepping.
    cancelNextChange = true;
    fireEvent.keyDown(input, { key: 'ArrowUp' });

    expect(onValueCommitted.mock.calls.length).toBe(1);
  });

  it('keeps dirty-input authority after a non-mutating key so the next keyboard step uses dirty text', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root value={0} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    // Dirty text the parent never mirrors back into `value` (still 0).
    fireEvent.change(input, { target: { value: '1.5' } });

    // A non-mutating navigation key must not mark the input as synced.
    fireEvent.keyDown(input, { key: 'ArrowLeft' });

    // ArrowUp must still step from the dirty text (1.5 -> 2.5), not the stale numeric state.
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);
  });

  it('keeps dirty-input authority after a non-mutating key so a button step uses dirty text', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root value={0} onValueChange={onValueChange}>
        <NumberField.Input />
        <NumberField.Increment />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    fireEvent.change(input, { target: { value: '1.5' } });
    fireEvent.keyDown(input, { key: 'ArrowLeft' });

    // The button commits the dirty text before stepping, so it must step from 1.5, not 0.
    fireEvent.click(screen.getByLabelText('Increase'));
    expect(onValueChange.mock.lastCall?.[0]).toBe(2.5);
  });

  it('commits dirty text on blur after a cursor key when the controlled value does not mirror it', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root value={0} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    // Parent never mirrors onValueChange, so the numeric state stays 0 while the text is dirty.
    fireEvent.change(input, { target: { value: '5' } });
    expect(onValueChange.mock.lastCall?.[0]).toBe(5);

    // A cursor key must not clear dirty authority, so blur commits the typed text (5) rather
    // than silently reverting to the stale numeric state (0).
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    onValueChange.mockClear();
    fireEvent.blur(input);
    expect(onValueChange.mock.lastCall?.[0]).toBe(5);
  });

  it('allows unicode plus/minus, permille and fullwidth digits on keydown when formatted as percent', async () => {
    await render(
      <NumberField.Root format={{ style: 'percent' }}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    function dispatchKey(key: string) {
      const evt = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      return input.dispatchEvent(evt);
    }

    expect(dispatchKey('−')).toBe(true); // MINUS SIGN U+2212
    expect(dispatchKey('＋')).toBe(true); // FULLWIDTH PLUS SIGN U+FF0B
    expect(dispatchKey('‰')).toBe(true);
    expect(dispatchKey('１')).toBe(true);
  });

  it('blocks percent and permille symbols on keydown when not formatted as percent', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    function dispatchKey(key: string) {
      const evt = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      return input.dispatchEvent(evt);
    }

    expect(dispatchKey('%')).toBe(false);
    expect(dispatchKey('‰')).toBe(false);
  });

  it.each([
    {
      name: 'accounting with negatives',
      currencySign: 'accounting',
      min: -10,
      outOfRange: false,
      allowed: true,
    },
    {
      name: 'accounting with out-of-range entry',
      currencySign: 'accounting',
      min: 0,
      outOfRange: true,
      allowed: true,
    },
    {
      name: 'accounting without negatives',
      currencySign: 'accounting',
      min: 0,
      outOfRange: false,
      allowed: false,
    },
    {
      name: 'standard currency sign',
      currencySign: 'standard',
      min: -10,
      outOfRange: false,
      allowed: false,
    },
  ] as const)(
    'allows parentheses on keydown only for accounting formats that accept negatives ($name)',
    async ({ currencySign, min, outOfRange, allowed }) => {
      await render(
        <NumberField.Root
          min={min}
          allowOutOfRange={outOfRange}
          format={{ style: 'currency', currency: 'USD', currencySign }}
        >
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      function dispatchKey(key: string) {
        const evt = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        return input.dispatchEvent(evt);
      }

      expect(dispatchKey('(')).toBe(allowed);
      expect(dispatchKey(')')).toBe(allowed);
    },
  );

  it('accepts a typed negative exponent when negatives are not allowed', async () => {
    const format = { notation: 'scientific' } as const;
    const formatter = new Intl.NumberFormat('en-US', format);
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale="en-US"
        format={format}
        min={0}
        defaultValue={1500}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(1500));

    // Replace the exponent of `1.5E3`
    input.setSelectionRange(input.value.length - 1, input.value.length);
    await user.keyboard('-3');
    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.0015);
    expect(input).toHaveValue(formatter.format(0.0015));
  });

  it('applies locale-aware decimal/group gating (de-DE)', async () => {
    await render(
      <NumberField.Root locale="de-DE">
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    const dispatchKey = (key: string) => {
      const evt = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      return input.dispatchEvent(evt);
    };

    // de-DE: decimal is ',' and group is '.'
    // First comma is allowed
    expect(dispatchKey(',')).toBe(true);
    // Simulate a typical user value with a digit before decimal to let change handler accept it
    fireEvent.change(input, { target: { value: '1,' } });
    expect(input).toHaveValue('1,');

    // Second comma should be blocked
    expect(dispatchKey(',')).toBe(false);

    // Grouping '.' should be allowed multiple times
    expect(dispatchKey('.')).toBe(true);
    fireEvent.change(input, { target: { value: '1.,' } });
    expect(dispatchKey('.')).toBe(true);
  });

  it('allows space key when locale uses space-like grouping (pl-PL)', async () => {
    await render(
      <NumberField.Root locale="pl-PL">
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    const dispatchKey = (key: string) => {
      const evt = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      return input.dispatchEvent(evt);
    };

    // pl-PL grouping is a space-like character; typing plain space from keyboard should be allowed
    expect(dispatchKey(' ')).toBe(true);

    // Simulate a typical user value using a regular space as group
    fireEvent.change(input, { target: { value: '1 234' } });
    expect(input).toHaveValue('1 234');
  });

  it('commits formatted value only on blur', async () => {
    await render(
      <NumberField.Root>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '1234' } });
    expect(input).toHaveValue('1234');
    fireEvent.blur(input);
    expect(input).toHaveValue((1234).toLocaleString());
  });

  it('should commit validated number on blur (min)', async () => {
    await render(
      <NumberField.Root min={0}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '-1' } });
    expect(input).toHaveValue('-1');
    fireEvent.blur(input);
    expect(input).toHaveValue('0');
  });

  it('should commit validated number on blur (max)', async () => {
    await render(
      <NumberField.Root max={0}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '1' } });
    expect(input).toHaveValue('1');
    fireEvent.blur(input);
    expect(input).toHaveValue('0');
  });

  it('should not snap number to step on blur', async () => {
    await render(
      <NumberField.Root step={0.5} snapOnStep>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    // 1.3 is off the 0.5 step grid, so any snapping on blur would change it.
    fireEvent.change(input, { target: { value: '1.3' } });
    expect(input).toHaveValue('1.3');
    fireEvent.blur(input);
    expect(input).toHaveValue((1.3).toLocaleString());
  });

  it('should commit validated number on blur (step and min)', async () => {
    await render(
      <NumberField.Root min={2} step={2}>
        <NumberField.Input />
      </NumberField.Root>,
    );
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '3' } });
    expect(input).toHaveValue('3');
    fireEvent.blur(input);
    expect(input).toHaveValue('3');
  });

  it('should preserve default formatting on first blur after external value change', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.23456 });
    });

    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => {
      input.focus();
      input.blur();
    });

    // A focus/blur with no edits must not re-parse the rounded display text and overwrite the
    // numeric value: the display is purely visual formatting.
    expect(input).toHaveValue((1.23456).toLocaleString());
    expect(onValueChange.mock.calls.length).toBe(0);
  });

  it('should update input value after increment/decrement followed by external value change', async () => {
    const onValueChange = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(0);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
        >
          <NumberField.Input />
          <NumberField.Increment />
          <NumberField.Decrement />
          <button onClick={() => setValue(1.23456)}>external</button>
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');
    const incrementButton = screen.getByLabelText('Increase');

    expect(input).toHaveValue('0');

    await user.click(incrementButton);

    expect(input).toHaveValue('1');
    expect(onValueChange.mock.calls.length).toBe(1);

    await user.click(screen.getByText('external'));

    expect(input).toHaveValue((1.23456).toLocaleString());
  });

  it('should update input value after decrement followed by external value change', async () => {
    const onValueChange = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(5);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
        >
          <NumberField.Input />
          <NumberField.Increment />
          <NumberField.Decrement />
          <button onClick={() => setValue(2.98765)}>external</button>
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');
    const decrementButton = screen.getByLabelText('Decrease');

    expect(input).toHaveValue('5');

    await user.click(decrementButton);

    expect(input).toHaveValue('4');
    expect(onValueChange.mock.calls.length).toBe(1);

    await user.click(screen.getByText('external'));

    expect(input).toHaveValue((2.98765).toLocaleString());
  });

  it('should allow typing after default formatting on blur', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps, user } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.23456 });
    });

    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => {
      input.focus();
      input.blur();
    });

    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => {
      input.focus();
    });

    await user.clear(input);
    await user.keyboard('1.234567');
    expect(input).toHaveValue('1.234567');

    fireEvent.blur(input);
    expect(input).toHaveValue((1.234567).toLocaleString());
  });

  it('should format to default canonical representation on blur', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps, user } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.23456 });
    });

    expect(input).toHaveValue((1.23456).toLocaleString());

    await act(async () => {
      input.focus();
    });

    await user.clear(input);
    await user.keyboard('1.23456000');
    expect(input).toHaveValue('1.23456000');

    fireEvent.blur(input);
    expect(input).toHaveValue((1.23456).toLocaleString());
  });

  it('should handle multiple blur cycles with default formatting', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.23456789 });
    });

    expect(input).toHaveValue((1.23456789).toLocaleString());

    await act(async () => {
      input.focus();
      input.blur();
    });

    expect(input).toHaveValue((1.23456789).toLocaleString());
    expect(onValueChange.mock.calls.length).toBe(0);

    await act(async () => {
      input.focus();
      input.blur();
    });

    // Repeated no-edit blur cycles keep the full-precision numeric value; only the display
    // stays formatted to the Intl default.
    expect(input).toHaveValue((1.23456789).toLocaleString());
    expect(onValueChange.mock.calls.length).toBe(0);
  });

  it('should handle edge case where parsed value equals current value but input differs', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps, user } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.5 });
    });

    expect(input).toHaveValue((1.5).toLocaleString());

    await act(async () => {
      input.focus();
    });

    await user.clear(input);
    await user.keyboard('1.50');
    expect(input).toHaveValue('1.50');

    fireEvent.blur(input);
    expect((input as HTMLInputElement).value).toMatch(/^1[.,]5/);
  });

  it('formats an external change after clicking away from the input', async () => {
    const onValueChange = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
        >
          <NumberField.Input />
          <button onClick={() => setValue(3.14159265)}>set pi</button>
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });

    await user.keyboard('2.7');
    expect(input).toHaveValue('2.7');

    expect(input).toHaveFocus();
    await user.click(screen.getByText('set pi'));
    expect(input).not.toHaveFocus();

    expect(input).toHaveValue((3.14159265).toLocaleString());

    fireEvent.blur(input);
    expect(input).toHaveValue((3.14159265).toLocaleString());
  });

  describe('controlled value changes while the input has unsaved text', () => {
    it.each([
      { name: 'cleared', initialValue: null, newValue: null, keys: '7', text: '' },
      { name: 'set to a number', initialValue: 5, newValue: 0, keys: '{Backspace}6', text: '0' },
      {
        name: 'set to a number after the text is cleared',
        initialValue: 5,
        newValue: 8,
        keys: '{Backspace}',
        text: '8',
      },
      {
        name: 'set back to a value it held while typing',
        initialValue: null,
        newValue: null,
        keys: '1{Backspace}2',
        text: '',
      },
    ])('keeps the new value on blur when it is $name', async (testCase) => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      function Controlled() {
        const [value, setValue] = React.useState<number | null>(testCase.initialValue);
        return (
          <NumberField.Root
            value={value}
            onValueChange={(nextValue) => {
              onValueChange(nextValue);
              setValue(nextValue);
            }}
            onValueCommitted={(nextValue) => onValueCommitted(nextValue)}
          >
            <NumberField.Input
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  setValue(testCase.newValue);
                }
              }}
            />
            <output>{String(value)}</output>
          </NumberField.Root>
        );
      }

      const { user } = await render(<Controlled />);
      const input = screen.getByRole('textbox');
      const output = screen.getByRole('status');

      await user.click(input);
      await user.keyboard(testCase.keys);
      expect(output).not.toHaveTextContent(String(testCase.newValue));
      onValueChange.mockClear();

      await user.keyboard('{Enter}');
      expect(output).toHaveTextContent(String(testCase.newValue));
      expect(input).toHaveFocus();

      await user.tab();
      expect(input).not.toHaveFocus();
      expect(input).toHaveValue(testCase.text);
      expect(output).toHaveTextContent(String(testCase.newValue));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted.mock.calls).toEqual([[testCase.newValue]]);
    });

    it('commits text typed after the value is replaced', async () => {
      const onValueCommitted = vi.fn();
      const { user, setProps } = await render(
        <NumberField.Root value={null} onValueCommitted={onValueCommitted}>
          <NumberField.Input />
        </NumberField.Root>,
      );
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('1');
      await setProps({ value: 1 });
      await setProps({ value: null });
      await user.keyboard('2');

      await user.tab();
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(12);
    });

    it('commits a paste made after the value is replaced', async () => {
      const onValueCommitted = vi.fn();
      const { user, setProps } = await render(
        <NumberField.Root value={null} onValueCommitted={onValueCommitted}>
          <NumberField.Input />
        </NumberField.Root>,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox');

      await setProps({ value: 5 });
      expect(input).toHaveValue('5');

      await user.click(input);
      input.setSelectionRange(1, 1);
      await user.paste('6');
      expect(input).toHaveValue('56');

      await user.tab();
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(56);
    });

    it('leaves unparseable text typed after the value is replaced', async () => {
      const { user, setProps } = await render(
        <NumberField.Root value={null}>
          <NumberField.Input />
        </NumberField.Root>,
      );
      const input = screen.getByRole('textbox');

      await setProps({ value: 5 });
      expect(input).toHaveValue('5');

      await user.click(input);
      fireEvent.change(input, { target: { value: '-' } });
      await user.tab();
      expect(input).toHaveValue('-');
    });

    it('commits the typed number when the parent applies earlier values late', async () => {
      const onValueCommitted = vi.fn();
      const { user, setProps } = await render(
        <NumberField.Root value={null} onValueCommitted={onValueCommitted}>
          <NumberField.Input />
        </NumberField.Root>,
      );
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('12');
      await setProps({ value: 1 });
      expect(input).toHaveValue('12');

      await user.tab();
      expect(onValueCommitted.mock.lastCall?.[0]).toBe(12);
    });

    it('keeps the typed text until blur when the parent adjusts the value in an effect', async () => {
      function Clamped() {
        const [value, setValue] = React.useState<number | null>(null);
        React.useEffect(() => {
          if (value !== null && value < 10) {
            setValue(10);
          }
        }, [value]);
        return (
          <NumberField.Root value={value} onValueChange={setValue}>
            <NumberField.Input />
            <output>{String(value)}</output>
          </NumberField.Root>
        );
      }

      const { user } = await render(<Clamped />);
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('2');
      expect(screen.getByRole('status')).toHaveTextContent('10');
      expect(input).toHaveValue('2');

      await user.tab();
      expect(input).toHaveValue('10');
      expect(screen.getByRole('status')).toHaveTextContent('10');
    });
  });

  it('should round to explicit maximumFractionDigits on blur', async () => {
    const onValueChange = vi.fn();

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root
          value={props.value}
          onValueChange={onValueChange}
          format={{ maximumFractionDigits: 2 }}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.23456 });
    });

    expect(input).toHaveValue((1.23).toLocaleString());

    await act(async () => {
      input.focus();
      input.blur();
    });

    expect(input).toHaveValue((1.23).toLocaleString());
    expect(onValueChange.mock.calls.length).toBe(1);
    expect(onValueChange.mock.calls[0][0]).toBe(1.23);
  });

  async function renderControlledNumberField(
    format: Intl.NumberFormatOptions,
    locale: Intl.LocalesArgument = 'en-US',
    rootProps: { min?: number; max?: number; allowOutOfRange?: boolean } = {},
  ) {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(nextValue) => {
            onValueChange(nextValue);
            setValue(nextValue);
          }}
          onValueCommitted={onValueCommitted}
          format={format}
          locale={locale}
          {...rootProps}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });

    return { input, onValueChange, onValueCommitted, user };
  }

  it.each([
    ['en-US', '1.239'],
    ['fr-FR', '1,239'],
    ['ar-EG', '١٫٢٣٩'],
  ] as const)(
    'should respect roundingMode when rounding to explicit maximumFractionDigits on blur in %s',
    async (locale, inputText) => {
      const format = {
        maximumFractionDigits: 2,
        roundingMode: 'floor',
      };

      const { input, onValueChange, user } = await renderControlledNumberField(format, locale);

      await user.keyboard(inputText);
      fireEvent.blur(input);

      expect(onValueChange.mock.lastCall?.[0]).toBe(1.23);
      expect(input).toHaveValue(new Intl.NumberFormat(locale, format).format(1.239));
    },
  );

  it('should not throw on blur when format uses roundingIncrement with fixed fraction digits', async () => {
    const format = {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      roundingIncrement: 5,
    };

    await render(
      <NumberField.Root defaultValue={1.2} format={format}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    const expectedValue = new Intl.NumberFormat(undefined, format).format(1.2);

    expect(input).toHaveValue(expectedValue);

    await act(async () => {
      input.focus();
      input.blur();
    });

    expect(input).toHaveValue(expectedValue);
  });

  it('should commit roundingIncrement values on blur', async () => {
    const format = {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
      roundingIncrement: 5,
    };

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('1.26');
    expect(onValueCommitted).not.toHaveBeenCalled();

    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(1.5);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1.5);
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(1.26));
  });

  it('should commit significant digit rounded values on blur', async () => {
    const format = {
      maximumSignificantDigits: 3,
      roundingMode: 'floor',
    };

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('12345');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(12300);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(12300);
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(12345));
  });

  it('should preserve tiny percent significant digit rounded values on blur', async () => {
    const format = {
      style: 'percent',
      maximumSignificantDigits: 2,
    } as const;

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('0.0001234%');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.0000012);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.0000012);
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(0.000001234));
  });

  it('should commit roundingMode values on blur without explicit precision', async () => {
    const format = {
      minimumIntegerDigits: 1,
      roundingMode: 'floor',
    };

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('1.2399');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(1.239);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1.239);
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(1.2399));
  });

  it('should format controlled values with rounding options after external value changes', async () => {
    const format = {
      minimumIntegerDigits: 1,
      roundingMode: 'floor',
    };

    function Controlled(props: { value: number | null }) {
      return (
        <NumberField.Root value={props.value} format={format}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { setProps } = await render(<Controlled value={null} />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      setProps({ value: 1.2399 });
    });

    expect(input).toHaveValue(new Intl.NumberFormat(undefined, format).format(1.2399));
  });

  it.each([
    [
      'percent',
      {
        style: 'percent',
        maximumFractionDigits: 2,
        roundingMode: 'floor',
      },
      0.0123,
    ],
    [
      'percent with min-only precision',
      {
        style: 'percent',
        minimumFractionDigits: 2,
        roundingMode: 'floor',
      },
      0.0123,
    ],
    [
      'unit percent',
      {
        style: 'unit',
        unit: 'percent',
        maximumFractionDigits: 2,
        roundingMode: 'floor',
      },
      1.23,
    ],
  ] as const)('should round %s values on blur', async (_, format, expectedValue) => {
    const { input, onValueChange, user } = await renderControlledNumberField(format);

    await user.keyboard('1.239%');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(expectedValue);
    expect(input).toHaveValue('1.23%');
  });

  it('should parse locale prefix percent values on blur', async () => {
    const format = {
      style: 'percent',
      maximumFractionDigits: 2,
    } as const;
    const formatted = new Intl.NumberFormat('tr-TR', format).format(0.0123);

    const { input, onValueChange, onValueCommitted } = await renderControlledNumberField(
      format,
      'tr-TR',
    );

    fireEvent.change(input, { target: { value: formatted } });
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.0123);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.0123);
    expect(input).toHaveValue(formatted);
  });

  it('should preserve exact percent precision boundaries with directional roundingMode on blur', async () => {
    const format = {
      style: 'percent',
      maximumFractionDigits: 2,
      roundingMode: 'floor',
    } as const;

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('0.46%');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.0046);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.0046);
    expect(input).toHaveValue('0.46%');
  });

  it('should preserve high-precision percent boundaries with directional roundingMode on blur', async () => {
    const format = {
      style: 'percent',
      maximumFractionDigits: 16,
      roundingMode: 'floor',
    } as const;

    const { input, onValueChange, onValueCommitted, user } =
      await renderControlledNumberField(format);

    await user.keyboard('0.46%');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.0046);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.0046);
    expect(input).toHaveValue('0.46%');
  });

  it('should commit the clamped value when blur rounding crosses a boundary', async () => {
    const format = {
      style: 'percent',
      maximumFractionDigits: 2,
    } as const;

    const { input, onValueChange, onValueCommitted, user } = await renderControlledNumberField(
      format,
      'en-US',
      { max: 0.01235 },
    );

    await user.keyboard('1.236%');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(0.01235);
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(0.01235);
  });

  it('should round currency values on blur without percent scaling', async () => {
    const format = {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
      roundingMode: 'floor',
    } as const;

    const { input, onValueChange, user } = await renderControlledNumberField(format);

    await user.keyboard('1.239');
    fireEvent.blur(input);

    expect(onValueChange.mock.lastCall?.[0]).toBe(1.23);
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(1.239));
  });

  it('should not commit values that overflow while parsing on blur', async () => {
    const format = {
      style: 'percent',
      maximumFractionDigits: 2,
      roundingMode: 'floor',
    } as const;
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    await render(
      <NumberField.Root
        format={format}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    const formattedOverflow = new Intl.NumberFormat(undefined, format).format(Number.MAX_VALUE);

    await act(async () => {
      input.focus();
    });
    fireEvent.change(input, { target: { value: formattedOverflow } });
    fireEvent.blur(input);

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
    expect(input).toHaveValue(formattedOverflow);
  });

  it('should not commit a canceled blur change', async () => {
    const onValueChange = vi.fn((_nextValue, details) => {
      details.cancel();
    });
    const onValueCommitted = vi.fn();

    await render(
      <NumberField.Root
        value={0}
        format={{ maximumFractionDigits: 2 }}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });
    fireEvent.change(input, { target: { value: '1.239' } });
    fireEvent.blur(input);

    expect(onValueCommitted).not.toHaveBeenCalled();
    expect(input).toHaveValue('1.239');
  });

  it('reports a change when typing a trailing decimal separator over the stored value', async () => {
    const onValueChange = vi.fn();
    await render(
      <NumberField.Root defaultValue={5} locale="en-US" onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '5.' } });

    expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([5]);
    expect(input).toHaveValue('5.');
  });

  it('keeps typed text across a controlled value change while editing', async () => {
    function Controlled() {
      const [value, setValue] = React.useState<number | null>(1);
      return (
        <NumberField.Root value={value} locale="en-US" onValueChange={setValue}>
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    await render(<Controlled />);

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '2.50' } });
    expect(input).toHaveValue('2.50');

    await act(async () => input.blur());
    expect(input).toHaveValue('2.5');
  });

  it('does not commit on blur after a boundary no-op step replaces unparseable text', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();
    await render(
      <NumberField.Root
        defaultValue={10}
        max={10}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.change(input, { target: { value: '-' } });
    expect(input).toHaveValue('-');

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveValue('10');

    await act(async () => input.blur());

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  it('should preserve default numeric precision while formatting display on blur', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });

    await user.keyboard('1.23456');
    expect(input).toHaveValue('1.23456');

    // Without explicit rounding options the numeric value keeps full precision rather than
    // being truncated to the Intl display default of 3 fraction digits.
    expect(onValueChange.mock.lastCall?.[0]).toBe(1.23456);

    fireEvent.blur(input);

    // The committed value retains full precision, while the displayed text uses default formatting.
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1.23456);
    expect(input).toHaveValue((1.23456).toLocaleString());
  });

  it('should preserve values typed with more than 15 significant digits', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });

    // Parsed input gets no rounding or cleanup beyond standard JS number parsing, so every
    // digit the resulting `number` can represent is preserved (here all 16 typed digits).
    await user.keyboard('1.234567890123456');
    expect(input).toHaveValue('1.234567890123456');
    expect(onValueChange.mock.lastCall?.[0]).toBe(1.234567890123456);

    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1.234567890123456);
    expect(input).toHaveValue((1.234567890123456).toLocaleString());
  });

  it('keeps full numeric precision across no-edit focus/blur cycles and subsequent stepping', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    function Controlled() {
      const [value, setValue] = React.useState<number | null>(null);
      return (
        <NumberField.Root
          value={value}
          onValueChange={(val) => {
            onValueChange(val);
            setValue(val);
          }}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
          <NumberField.Increment />
        </NumberField.Root>
      );
    }

    const { user } = await render(<Controlled />);
    const input = screen.getByRole('textbox');

    await act(async () => {
      input.focus();
    });
    await user.keyboard('1.23456');
    fireEvent.blur(input);

    // Display rounds to the Intl default; the committed numeric value keeps full precision.
    expect(input).toHaveValue((1.23456).toLocaleString());
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(1.23456);

    // Re-focusing and blurring without edits must not re-parse the rounded display text and
    // collapse the stored value, so no new commit fires.
    await act(async () => {
      input.focus();
      input.blur();
    });
    expect(onValueCommitted.mock.calls.length).toBe(1);

    // Stepping advances from the full-precision numeric value (2.23456), not the rounded
    // display, which would have yielded 2.235.
    await user.click(screen.getByLabelText('Increase'));
    expect(onValueChange.mock.lastCall?.[0]).toBe(2.23456);
  });

  it('commits parsed value on blur and normalizes display for fr-FR', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root locale="fr-FR" onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());

    fireEvent.change(input, { target: { value: '1234,5' } });
    expect(input).toHaveValue('1234,5');

    fireEvent.blur(input);

    expect(onValueChange.mock.calls.length).toBe(1);
    expect(onValueChange.mock.calls[0][0]).toBe(1234.5);

    expect(input.value).toBe((1234.5).toLocaleString('fr-FR'));
  });

  it.each([
    {
      name: 'types an alternate decimal',
      locale: 'de-DE',
      amount: 1.5,
      startValue: 1234,
      paste: false,
      replacement: '1.5',
    },
    {
      name: 'pastes a plain amount with grouping disabled',
      locale: 'en-BE',
      amount: 12345.67,
      startValue: 1234,
      paste: true,
    },
    {
      name: 'pastes a plain amount with grouping enabled',
      locale: 'en-BE',
      amount: 12345.67,
      startValue: 1234,
      paste: true,
      useGrouping: true,
    },
    {
      name: 'deletes a digit from a thousands group',
      locale: 'en-DE',
      currency: 'JPY',
      amount: 135,
      startValue: 1235,
      paste: false,
      useGrouping: true,
      selection: '2',
      replacement: '',
    },
    {
      name: 'pastes inside negative accounting affixes',
      locale: 'en-US',
      amount: 12345.67,
      startValue: -1234,
      paste: true,
    },
  ])('$name inside the existing currency label', async (row) => {
    const { locale, amount, startValue, paste, useGrouping = false } = row;
    const format = {
      style: 'currency',
      currency: row.currency ?? 'EUR',
      useGrouping,
      currencySign: 'accounting',
    } as const;
    const formatter = new Intl.NumberFormat(locale, format);
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <form aria-label="Price">
        <NumberField.Root
          name="price"
          locale={locale}
          format={format}
          defaultValue={startValue}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
        </NumberField.Root>
      </form>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await user.click(input);
    expect(input).toHaveValue(formatter.format(startValue));

    const number = formatter
      .formatToParts(startValue)
      .filter(
        ({ type }) =>
          type === 'integer' || type === 'group' || type === 'decimal' || type === 'fraction',
      )
      .map(({ value }) => value)
      .join('');
    const selection = row.selection ?? number;
    const start = input.value.indexOf(selection);
    input.setSelectionRange(start, start + selection.length);

    const text = row.replacement ?? new Intl.NumberFormat(locale).format(amount);
    if (paste) {
      pasteText(input, text);
    } else {
      await user.keyboard(text || '{Delete}');
    }

    expect(input.value).toBe(formatter.format(startValue).replace(selection, text));
    const expected = Math.sign(startValue) * amount;
    expect(onValueChange.mock.lastCall?.[0]).toBe(expected);

    await user.tab();
    expect(input).toHaveValue(formatter.format(expected));
    expect(onValueCommitted.mock.lastCall?.[0]).toBe(expected);
    expect(new FormData(screen.getByRole<HTMLFormElement>('form')).get('price')).toBe(
      String(expected),
    );
  });

  it('commits an edited negative pt-BR currency value on blur', async () => {
    const format = { style: 'currency', currency: 'BRL' } as const;
    const formatter = new Intl.NumberFormat('pt-BR', format);
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        name="price"
        locale="pt-BR"
        format={format}
        defaultValue={-13}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(-13));

    // Replace the `3` in `-R$ 13,00`.
    const digitIndex = input.value.indexOf('13') + 1;
    input.setSelectionRange(digitIndex, digitIndex + 1);
    await user.keyboard('4');
    expect(input).toHaveValue(formatter.format(-14));
    expect(onValueChange.mock.lastCall?.[0]).toBe(-14);

    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(-14);
    expect(input).toHaveValue(formatter.format(-14));
    expect(document.querySelector<HTMLInputElement>('input[name="price"]')).toHaveValue(-14);

    await act(async () => input.focus());
    await user.keyboard('{ArrowUp}');

    expect(onValueChange.mock.lastCall?.[0]).toBe(-13);
  });

  it('commits an edited value whose unit label contains a period (pl-PL)', async () => {
    const format = { style: 'unit', unit: 'celsius' } as const;
    const formatter = new Intl.NumberFormat('pl-PL', format);
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale="pl-PL"
        format={format}
        defaultValue={21.5}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(21.5));

    // Replace the fraction digit in `21,5 st. C`.
    const digitIndex = input.value.indexOf('5');
    input.setSelectionRange(digitIndex, digitIndex + 1);
    await user.keyboard('7');
    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(21.7);
    expect(input).toHaveValue(formatter.format(21.7));
  });

  it.each([
    // Pinned because WebKit formats bn-BD with Latin digits
    { name: 'locale tag (bn-BD)', locale: 'bn-BD-u-nu-beng', format: undefined },
    { name: 'numberingSystem option', locale: 'en-US', format: { numberingSystem: 'deva' } },
  ])('accepts typed digits of the numbering system ($name)', async ({ locale, format }) => {
    const formatter = new Intl.NumberFormat(locale, format);
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale={locale}
        format={format}
        defaultValue={12}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(12));

    input.setSelectionRange(input.value.length, input.value.length);
    await user.keyboard(formatter.format(3));

    expect(input).toHaveValue(formatter.format(123));
    expect(onValueChange.mock.lastCall?.[0]).toBe(123);

    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(123);
  });

  it.each([
    {
      name: 'fraction digits',
      format: { notation: 'compact', maximumFractionDigits: 1 },
      committed: [],
    },
    {
      name: 'significant digits',
      format: { notation: 'compact', maximumSignificantDigits: 2 },
      committed: [1200],
    },
  ] as const)(
    'rounds the stored value, not the compact text, on blur ($name)',
    async ({ format, committed }) => {
      const onValueChange = vi.fn();
      const onValueCommitted = vi.fn();

      await render(
        <NumberField.Root
          locale="en-US"
          format={format}
          defaultValue={1234}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(1234));

      fireEvent.blur(input);

      // `1.2K` is never read back as 1.2: one fraction digit keeps 1234, two significant digits
      // round it to 1200
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(committed);
      expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual(committed);
    },
  );

  it('commits an edited grouped compact value (de-DE)', async () => {
    const format = { notation: 'compact' } as const;
    const formatter = new Intl.NumberFormat('de-DE', format);
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale="de-DE"
        format={format}
        defaultValue={10000}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(10000));

    // Replace the last digit of `10.000`
    input.setSelectionRange(input.value.length - 1, input.value.length);
    await user.keyboard('1');
    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(10001);
    expect(input).toHaveValue(formatter.format(10001));
  });

  it('keeps the stored value on blur after a rejected edit to compact text', async () => {
    const format = { notation: 'compact' } as const;
    const onValueChange = vi.fn();

    const { user } = await render(
      <NumberField.Root
        name="count"
        locale="en-US"
        format={format}
        defaultValue={1234}
        onValueChange={onValueChange}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    input.setSelectionRange(input.value.length, input.value.length);

    // `1.2K5` is rejected because the compact suffix can't be typed
    await user.keyboard('5');
    expect(input).toHaveValue(new Intl.NumberFormat('en-US', format).format(1234));

    fireEvent.blur(input);

    expect(onValueChange).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLInputElement>('input[name="count"]')).toHaveValue(1234);
  });

  it.each([
    {
      name: 'en-US foot',
      locale: 'en-US',
      format: { style: 'unit', unit: 'foot', unitDisplay: 'long' },
      value: 1,
      edited: 12,
    },
    {
      name: 'ru-RU day',
      locale: 'ru-RU',
      format: { style: 'unit', unit: 'day', unitDisplay: 'long' },
      value: 1,
      edited: 12,
    },
    {
      name: 'ga acre',
      locale: 'ga',
      format: { style: 'unit', unit: 'acre', unitDisplay: 'long' },
      value: 7,
      edited: 72,
    },
    {
      name: 'bs EUR',
      locale: 'bs',
      format: { style: 'currency', currency: 'EUR', currencyDisplay: 'name' },
      value: 1.01,
      edited: 12.01,
    },
    {
      name: 'bs GBP',
      locale: 'bs',
      format: { style: 'currency', currency: 'GBP', currencyDisplay: 'name' },
      value: 0.02,
      edited: 2.02,
    },
    {
      name: 'fil USD',
      locale: 'fil',
      format: { style: 'currency', currency: 'USD', currencyDisplay: 'name' },
      value: 1.49,
      edited: 12.49,
    },
    {
      name: 'cy foot',
      locale: 'cy',
      format: { style: 'unit', unit: 'foot', unitDisplay: 'long' },
      value: 6,
      edited: 62,
    },
    {
      name: 'cy millisecond',
      locale: 'cy',
      format: { style: 'unit', unit: 'millisecond' },
      value: 0,
      edited: 2,
    },
    {
      name: 'br foot',
      locale: 'br',
      format: { style: 'unit', unit: 'foot', unitDisplay: 'long' },
      value: 3,
      edited: 32,
    },
    {
      name: 'br acre',
      locale: 'br',
      format: { style: 'unit', unit: 'acre', unitDisplay: 'long' },
      value: 1e6,
      edited: 12000000,
    },
    {
      name: 'mt megabyte',
      locale: 'mt',
      format: { style: 'unit', unit: 'megabyte', unitDisplay: 'long' },
      value: 11,
      edited: 121,
    },
    {
      name: 'sl day',
      locale: 'sl',
      format: { style: 'unit', unit: 'day', unitDisplay: 'long' },
      value: 2,
      edited: 22,
    },
  ] as const)(
    'accepts edits to a label that changes with the plural form ($name)',
    async ({ locale, format, value, edited }) => {
      // Labels such as `1 foot`, `1 день`, `7 n-acra` and `1,01 euro` have letters the other plural
      // forms lack. Each value is the only one of the formatter's plural samples that renders some
      // letter of its label.
      const formatter = new Intl.NumberFormat(locale, format);
      const onValueChange = vi.fn();

      const { user } = await render(
        <NumberField.Root
          locale={locale}
          format={format}
          defaultValue={value}
          onValueChange={onValueChange}
        >
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      expect(input).toHaveValue(formatter.format(value));

      // Insert a `2` after the first digit
      input.setSelectionRange(1, 1);
      await user.keyboard('2');
      expect(onValueChange.mock.lastCall?.[0]).toBe(edited);

      fireEvent.blur(input);

      expect(input).toHaveValue(formatter.format(edited));
    },
  );

  it('does not report a change when blurring a NaN value', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    await expect(() =>
      render(
        <NumberField.Root
          value={NaN}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input />
        </NumberField.Root>,
      ),
    ).toErrorDev('Received NaN for the `value` attribute');

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());
    fireEvent.blur(input);

    expect(onValueChange).not.toHaveBeenCalled();
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'with a value', defaultValue: 5, expected: new Intl.NumberFormat().format(5) },
    { name: 'when empty', defaultValue: undefined, expected: '' },
  ])(
    'reformats text left unparsed by an earlier blur on the next blur ($name)',
    async ({ defaultValue, expected }) => {
      const onValueChange = vi.fn();

      await render(
        <NumberField.Root defaultValue={defaultValue} onValueChange={onValueChange}>
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '-' } });
      fireEvent.blur(input);
      expect(input).toHaveValue('-');

      await act(async () => input.focus());
      fireEvent.blur(input);

      expect(input).toHaveValue(expected);
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  it('commits an edited accounting negative on blur', async () => {
    const format = { style: 'currency', currency: 'USD', currencySign: 'accounting' } as const;
    const formatter = new Intl.NumberFormat('en-US', format);
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale="en-US"
        format={format}
        defaultValue={-13}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(-13));

    // Replace the `3` in `($13.00)`.
    const digitIndex = input.value.indexOf('13') + 1;
    input.setSelectionRange(digitIndex, digitIndex + 1);
    await user.keyboard('4');
    expect(input).toHaveValue(formatter.format(-14));

    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(-14);
    expect(input).toHaveValue(formatter.format(-14));
  });

  it('reads an accounting negative as negative after its closing parenthesis is deleted', async () => {
    const format = { style: 'currency', currency: 'USD', currencySign: 'accounting' } as const;
    const formatter = new Intl.NumberFormat('en-US', format);
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    const { user } = await render(
      <NumberField.Root
        locale="en-US"
        format={format}
        defaultValue={-1234.5}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('textbox');
    await act(async () => input.focus());
    expect(input).toHaveValue(formatter.format(-1234.5));

    // Backspace over the `)` and the last `0` of `($1,234.50)`, then type `7`
    input.setSelectionRange(input.value.length, input.value.length);
    await user.keyboard('{Backspace}{Backspace}7');
    expect(input).toHaveValue(formatter.format(-1234.57).slice(0, -1));
    expect(onValueChange.mock.lastCall?.[0]).toBe(-1234.57);

    fireEvent.blur(input);

    expect(onValueCommitted.mock.lastCall?.[0]).toBe(-1234.57);
    expect(input).toHaveValue(formatter.format(-1234.57));
  });

  it('warns in development when clipboard text cannot be read during paste handling', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await render(
        <NumberField.Root defaultValue={12}>
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());

      const pasteEvent = pasteWithError(input, new DOMException('Blocked', 'SecurityError'));

      expect(input).toHaveValue('12');
      expect(pasteEvent.defaultPrevented).toBe(false);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(
        'Base UI: <NumberField.Input> could not read clipboard text during paste handling.',
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  // React below 19.1 has no `captureOwnerStack`, so the test above already warns without a
  // stack. `warn` dedupes by message, which would swallow the identical warning here.
  const hasCaptureOwnerStack = typeof SafeReact.captureOwnerStack === 'function';

  it.skipIf(!hasCaptureOwnerStack)(
    'warns without an owner stack when React cannot provide one',
    async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const ownerStackSpy = vi.spyOn(SafeReact, 'captureOwnerStack').mockReturnValue(null);

      try {
        await render(
          <NumberField.Root defaultValue={12}>
            <NumberField.Input />
          </NumberField.Root>,
        );

        const input = screen.getByRole('textbox');
        await act(async () => input.focus());

        pasteWithError(input, new DOMException('Blocked', 'SecurityError'));

        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0]?.[0]).toBe(
          'Base UI: <NumberField.Input> could not read clipboard text during paste handling. ',
        );
      } finally {
        ownerStackSpy.mockRestore();
        warnSpy.mockRestore();
      }
    },
  );

  it('reports an unchanged value once when a paste event carries no clipboard data', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root defaultValue={12} onValueChange={onValueChange}>
        <NumberField.Input />
      </NumberField.Root>,
    );

    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', { value: null });
    fireEvent(input, pasteEvent);

    // Missing clipboard text splices an empty string in, so the text is unchanged. The paste
    // still marks the input dirty, and direct-entry reasons report even when the number is
    // unchanged, so exactly one `input-paste` change is emitted with the current value.
    expect(input).toHaveValue('12');
    expect(onValueChange.mock.calls.length).toBe(1);
    expect(onValueChange.mock.calls[0][0]).toBe(12);
    expect(onValueChange.mock.calls[0][1].reason).toBe(REASONS.inputPaste);
  });

  describe('single sign character', () => {
    async function renderSigned() {
      await render(
        <NumberField.Root min={-10} max={10} defaultValue={-5}>
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      await act(async () => input.focus());
      expect(input).toHaveValue('-5');

      return {
        input,
        pressSign(key = '-') {
          return input.dispatchEvent(
            new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
          );
        },
      };
    }

    it('blocks a second minus sign when the existing one is not selected', async () => {
      const { input, pressSign } = await renderSigned();
      input.setSelectionRange(2, 2);
      expect(pressSign()).toBe(false);
    });

    it.each([
      { name: 'minus', key: '-' },
      { name: 'plus', key: '+' },
    ])('allows a $name sign to replace the selected minus sign', async ({ key }) => {
      const { input, pressSign } = await renderSigned();
      input.setSelectionRange(0, 1);
      expect(pressSign(key)).toBe(true);
    });

    it('allows a minus sign when the whole value is selected', async () => {
      const { input, pressSign } = await renderSigned();
      input.setSelectionRange(0, input.value.length);
      expect(pressSign()).toBe(true);
    });
  });

  describe('focus selection', () => {
    it('keeps the selection the browser set when focus moves into the input', async () => {
      await render(
        <NumberField.Root defaultValue={100}>
          <NumberField.Input />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      // Tabbing into an input natively selects the whole value before the focus event fires.
      input.setSelectionRange(0, input.value.length);
      await act(async () => input.focus());

      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(input.value.length);
    });
  });

  describe('consumer-prevented defaults', () => {
    it('does not mark the field focused when the focus default is prevented', async () => {
      await render(
        <Field.Root data-testid="field">
          <NumberField.Root defaultValue={1234}>
            <NumberField.Input onFocus={(event) => event.preventDefault()} />
          </NumberField.Root>
        </Field.Root>,
      );

      await act(async () => screen.getByRole('textbox').focus());

      expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
    });

    it('does not reformat, touch, or commit on blur when the blur default is prevented', async () => {
      const onValueCommitted = vi.fn();

      await render(
        <Field.Root data-testid="field">
          <NumberField.Root onValueCommitted={onValueCommitted}>
            <NumberField.Input onBlur={(event) => event.preventDefault()} />
          </NumberField.Root>
        </Field.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '5.10' } });
      fireEvent.blur(input);

      expect(input).toHaveValue('5.10');
      expect(screen.getByTestId('field')).not.toHaveAttribute('data-touched');
      expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it('ignores a change whose native default was already prevented', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField.Root defaultValue={5} onValueChange={onValueChange}>
          <NumberField.Input onChange={(event) => event.preventDefault()} />
        </NumberField.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.change(input, { target: { value: '9' }, cancelable: true });

      expect(input).toHaveValue('5');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('does not step when the keydown default is prevented', async () => {
      const onValueChange = vi.fn();

      await render(
        <NumberField.Root defaultValue={5} onValueChange={onValueChange}>
          <NumberField.Input onKeyDown={(event) => event.preventDefault()} />
        </NumberField.Root>,
      );

      const input = screen.getByRole('textbox');
      await act(async () => input.focus());
      fireEvent.keyDown(input, { key: 'ArrowUp' });

      expect(input).toHaveValue('5');
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });
});
