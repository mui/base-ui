import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { SafeReact } from '@base-ui/utils/safeReact';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { OTPField as OTPFieldBase } from '@base-ui/react/otp-field';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';
import { Input } from '@base-ui/react/input';
import { createRenderer, describeConformance, hiddenInputSizeTests, pasteText } from '#test-utils';
import { REASONS } from '../../internals/reasons';

describe('<OTPField.Root />', () => {
  const { render, renderToString } = createRenderer();
  const OTP_LENGTH = 6;

  describeConformance(<OTPFieldBase.Root length={1} />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

  type OTPFieldProps = Omit<OTPFieldBase.Root.Props, 'children' | 'length'>;

  function OTPField(props: OTPFieldProps = {}) {
    return (
      <OTPFieldBase.Root length={OTP_LENGTH} {...props}>
        {Array.from({ length: OTP_LENGTH }, (_, index) => (
          <OTPFieldBase.Input key={index} />
        ))}
      </OTPFieldBase.Root>
    );
  }

  hiddenInputSizeTests({
    render,
    createComponent: (props) => <OTPField {...props} />,
  });

  function getValues() {
    return screen
      .getAllByRole<HTMLInputElement>('textbox')
      .map((input) => input.value)
      .join('');
  }

  describe('value handling', () => {
    it('splits the default value across inputs', async () => {
      await render(<OTPField defaultValue="12a34b56" />);

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
      expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3', '4', '5', '6']);
    });

    it('clamps an overlong default value to the rendered slot count', async () => {
      await render(<OTPField defaultValue="12a34b56c7" name="otp" />);

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
      const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

      expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(inputs[0]).toHaveAttribute('maxlength', '6');
      inputs.slice(1).forEach((input) => {
        expect(input).not.toHaveAttribute('maxlength');
      });
      expect(hiddenInput).toHaveValue('123456');
    });

    it('assigns slot indexes from render order when omitted', async () => {
      await render(
        <OTPFieldBase.Root defaultValue="123" length={3}>
          <OTPFieldBase.Input />
          <OTPFieldBase.Input />
          <OTPFieldBase.Input />
        </OTPFieldBase.Root>,
      );

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
      expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3']);
    });

    it('supports grouped layouts without affecting slot counting', async () => {
      await render(
        <OTPFieldBase.Root defaultValue="123456" length={6}>
          <div data-testid="first-group">
            <OTPFieldBase.Input />
            <OTPFieldBase.Input />
            <OTPFieldBase.Input />
          </div>
          <OTPFieldBase.Separator>-</OTPFieldBase.Separator>
          <div data-testid="second-group">
            <OTPFieldBase.Input />
            <OTPFieldBase.Input />
            <OTPFieldBase.Input />
          </div>
        </OTPFieldBase.Root>,
      );

      const root = screen.getByRole('group');
      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(root).toContainElement(screen.getByTestId('first-group'));
      expect(root).toContainElement(screen.getByTestId('second-group'));
      expect(screen.getByText('-')).toBeVisible();
      expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3', '4', '5', '6']);
    });

    it('updates the rendered value in controlled mode', async () => {
      const { rerender } = await render(<OTPField value="123456" />);

      expect(getValues()).toBe('123456');

      await rerender(<OTPField value="654321" />);

      expect(getValues()).toBe('654321');
    });

    describe('prop: validationType', () => {
      describe('built-in filtering', () => {
        it('supports alphabetic values when set to `alpha`', async () => {
          await render(<OTPField defaultValue="1a2b3Cd4" validationType="alpha" />);

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
          expect(inputs.map((input) => input.value)).toEqual(['a', 'b', 'C', 'd', '', '']);
        });

        it('supports typing alphabetic values when set to `alpha`', async () => {
          await render(<OTPField validationType="alpha" />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          fireEvent.change(firstInput, { target: { value: '1a2b3C' } });

          expect(getValues()).toBe('abC');
        });

        it('supports alphanumeric values when set to `alphanumeric`', async () => {
          await render(<OTPField validationType="alphanumeric" />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          fireEvent.change(firstInput, { target: { value: 'A1-B2c3' } });

          expect(getValues()).toBe('A1B2c3');
        });

        it('applies single-character validation to each visible slot', async () => {
          await render(<OTPField validationType="alphanumeric" />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

          expect(firstInput).toHaveAttribute('pattern', '[a-zA-Z0-9]{1}');
        });
      });

      describe('hidden validation input', () => {
        it('renders the hidden validation input with an alphanumeric pattern during SSR', () => {
          renderToString(<OTPField name="otp" required validationType="alphanumeric" />);

          const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

          expect(hiddenInput).not.toBeNull();
          expect(hiddenInput).toHaveAttribute('pattern', '[a-zA-Z0-9]{6}');
        });

        it('omits the hidden validation pattern when set to `none`', async () => {
          await render(<OTPField name="otp" validationType="none" />);

          const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

          expect(hiddenInput).not.toBeNull();
          expect(hiddenInput).not.toHaveAttribute('pattern');
        });

        it.each([
          { value: '123', valid: false },
          { value: '12345A', valid: true },
        ])('validates the length of a required `none` value: $value', async ({ value, valid }) => {
          const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
          });

          await render(
            <Form onSubmit={handleSubmit} data-testid="form">
              <Field.Root name="otp">
                <OTPField required validationType="none" defaultValue={value} />
              </Field.Root>
            </Form>,
          );

          fireEvent.submit(screen.getByTestId('form'));

          expect(handleSubmit).toHaveBeenCalledTimes(valid ? 1 : 0);
        });

        it('allows a custom inputMode when validation is set to `none`', async () => {
          await render(<OTPField name="otp" validationType="none" inputMode="numeric" />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

          expect(firstInput).toHaveAttribute('inputmode', 'numeric');
          expect(hiddenInput).toHaveAttribute('inputmode', 'numeric');
        });

        it('allows overriding the built-in inputMode when needed', async () => {
          await render(<OTPField name="otp" validationType="numeric" inputMode="text" />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

          expect(firstInput).toHaveAttribute('inputmode', 'text');
          expect(hiddenInput).toHaveAttribute('inputmode', 'text');
        });
      });
    });

    describe('prop: normalizeValue', () => {
      it('supports custom normalization when `validationType` is `none`', async () => {
        await render(
          <OTPField
            validationType="none"
            normalizeValue={(value) => value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: 'ab-12 cd' } });

        expect(getValues()).toBe('AB12CD');
      });

      it('composes with built-in validation and advances focus', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        try {
          await render(
            <OTPField
              validationType="alphanumeric"
              normalizeValue={(value) => value.toUpperCase()}
            />,
          );

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
          fireEvent.change(inputs[0], { target: { value: 'a!' } });

          expect(getValues()).toBe('A');
          expect(inputs[1]).toHaveFocus();
          expect(warnSpy).not.toHaveBeenCalled();
        } finally {
          warnSpy.mockRestore();
        }
      });

      it('composes built-in validation and custom normalization for pasted values', async () => {
        await render(
          <OTPField
            validationType="alphanumeric"
            normalizeValue={(value) => value.toUpperCase()}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, 'ab-12 cd!');

        expect(getValues()).toBe('AB12CD');
      });

      it('composes built-in validation and custom normalization from a non-first slot', async () => {
        await render(
          <OTPField
            defaultValue="12"
            validationType="alphanumeric"
            normalizeValue={(value) => value.toUpperCase()}
          />,
        );

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[2].focus();
        });

        fireEvent.change(inputs[2], { target: { value: 'a!' } });

        expect(getValues()).toBe('12A');
        expect(inputs[3]).toHaveFocus();
      });
    });

    describe('prop: onValueChange', () => {
      it('fires `input-change` when typing', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField onValueChange={onValueChange} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1' } });

        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange.mock.calls[0]?.[0]).toBe('1');
        expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires `input-clear` when clearing a slot by input', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField defaultValue="1" onValueChange={onValueChange} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '' } });

        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange.mock.calls[0]?.[0]).toBe('');
        expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.inputClear);
      });
    });

    describe('prop: onValueInvalid', () => {
      it('fires when typing is normalized before the OTP value updates', async () => {
        const onValueInvalid = vi.fn();

        await render(<OTPField onValueInvalid={onValueInvalid} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1a' } });

        expect(getValues()).toBe('1');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1a');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires when custom normalization removes characters', async () => {
        const onValueInvalid = vi.fn();

        await render(
          <OTPField
            validationType="none"
            inputMode="numeric"
            normalizeValue={(value) => value.replace(/[^0-3]/g, '')}
            onValueInvalid={onValueInvalid}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1209' } });

        expect(getValues()).toBe('120');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1209');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires when custom normalization removes characters after built-in validation', async () => {
        const onValueInvalid = vi.fn();

        await render(
          <OTPField
            validationType="numeric"
            normalizeValue={(value) => value.replace(/[^0-3]/g, '')}
            onValueInvalid={onValueInvalid}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1209' } });

        expect(getValues()).toBe('120');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1209');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires when built-in validation removes characters before custom normalization expands the value', async () => {
        const onValueInvalid = vi.fn();

        await render(
          <OTPField
            validationType="numeric"
            normalizeValue={(value) => (value === '1' ? '12' : value)}
            onValueInvalid={onValueInvalid}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1a' } });

        expect(getValues()).toBe('12');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1a');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires when custom normalization removes all characters after built-in validation', async () => {
        const onValueInvalid = vi.fn();

        await render(
          <OTPField
            validationType="numeric"
            normalizeValue={() => ''}
            onValueInvalid={onValueInvalid}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '1' } });

        expect(getValues()).toBe('');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires `input-paste` when pasted text is normalized before the OTP value updates', async () => {
        const onValueInvalid = vi.fn();

        await render(<OTPField onValueInvalid={onValueInvalid} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '12a34');

        expect(getValues()).toBe('1234');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('12a34');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
      });

      it('fires `input-paste` when custom normalization removes characters after built-in validation', async () => {
        const onValueInvalid = vi.fn();

        await render(
          <OTPField
            validationType="numeric"
            normalizeValue={(value) => value.replace(/[^0-3]/g, '')}
            onValueInvalid={onValueInvalid}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '1209');

        expect(getValues()).toBe('120');
        expect(onValueInvalid).toHaveBeenCalledTimes(1);
        expect(onValueInvalid.mock.calls[0]?.[0]).toBe('1209');
        expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
      });
    });

    describe('prop: onValueComplete', () => {
      it('fires when typing completes the OTP', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField onValueComplete={onValueComplete} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(onValueComplete).toHaveBeenCalledTimes(1);
        expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
        expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      });

      it('fires `input-paste` when pasting completes the OTP', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField onValueComplete={onValueComplete} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '123456');

        expect(onValueComplete).toHaveBeenCalledTimes(1);
        expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
        expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
      });

      it('fires `input-paste` when a complete paste replaces a complete OTP', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField onValueComplete={onValueComplete} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '123456');
        pasteText(firstInput, '654321');
        pasteText(firstInput, '654321');

        expect(onValueComplete).toHaveBeenCalledTimes(3);
        expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
        expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
        expect(onValueComplete.mock.calls[1]?.[0]).toBe('654321');
        expect(onValueComplete.mock.calls[1]?.[1].reason).toBe(REASONS.inputPaste);
        expect(onValueComplete.mock.calls[2]?.[0]).toBe('654321');
        expect(onValueComplete.mock.calls[2]?.[1].reason).toBe(REASONS.inputPaste);
      });

      it('fires `input-paste` when pasting into a middle slot completes the OTP', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField defaultValue="12" onValueComplete={onValueComplete} />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[2].focus();
        });

        pasteText(inputs[2], '3456');

        expect(onValueComplete).toHaveBeenCalledTimes(1);
        expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
        expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
      });

      it('does not fire when a completion-making paste is canceled', async () => {
        const onValueComplete = vi.fn();

        await render(
          <OTPField
            onValueChange={(_, eventDetails) => {
              eventDetails.cancel();
            }}
            onValueComplete={onValueComplete}
          />,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '123456');

        expect(onValueComplete).not.toHaveBeenCalled();
      });

      it('does not fire before the OTP becomes complete', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField onValueComplete={onValueComplete} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        fireEvent.change(firstInput, { target: { value: '12345' } });

        expect(onValueComplete).not.toHaveBeenCalled();
      });

      it('does not fire later for a stale controlled completion attempt', async () => {
        vi.useFakeTimers();

        try {
          const onValueComplete = vi.fn();

          function Test() {
            const [value, setValue] = React.useState('');

            return (
              <React.Fragment>
                <OTPField
                  value={value}
                  onValueChange={() => {}}
                  onValueComplete={onValueComplete}
                />
                <button type="button" onClick={() => setValue('654321')}>
                  Apply value
                </button>
              </React.Fragment>
            );
          }

          await render(<Test />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          fireEvent.change(firstInput, { target: { value: '123456' } });

          await act(async () => {
            vi.runAllTimers();
          });

          fireEvent.click(screen.getByRole('button', { name: 'Apply value' }));

          expect(onValueComplete).not.toHaveBeenCalled();
        } finally {
          vi.useRealTimers();
        }
      });

      it('fires after an asynchronously accepted controlled completion', async () => {
        vi.useFakeTimers();

        try {
          const onValueComplete = vi.fn();

          function Test() {
            const [value, setValue] = React.useState('');

            return (
              <OTPField
                value={value}
                onValueChange={(nextValue) => {
                  setTimeout(() => {
                    setValue(nextValue);
                  }, 10);
                }}
                onValueComplete={onValueComplete}
              />
            );
          }

          await render(<Test />);

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
          fireEvent.change(firstInput, { target: { value: '123456' } });

          await act(async () => {
            vi.runAllTimers();
          });

          expect(onValueComplete).toHaveBeenCalledTimes(1);
          expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
          expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
        } finally {
          vi.useRealTimers();
        }
      });

      it('does not fire again when a controlled value changes from one complete value to another', async () => {
        const onValueComplete = vi.fn();

        function Test() {
          const [value, setValue] = React.useState('123456');

          return (
            <React.Fragment>
              <OTPField value={value} onValueChange={() => {}} onValueComplete={onValueComplete} />
              <button type="button" onClick={() => setValue('654321')}>
                Apply value
              </button>
            </React.Fragment>
          );
        }

        await render(<Test />);

        fireEvent.click(screen.getByRole('button', { name: 'Apply value' }));

        expect(onValueComplete).not.toHaveBeenCalled();
      });
    });
  });

  describe('Field', () => {
    it('associates Field.Label with the first slot', async () => {
      await render(
        <Field.Root>
          <Field.Label>Verification code</Field.Label>
          <OTPField />
        </Field.Root>,
      );

      const label = screen.getByText('Verification code');
      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(label).toHaveAttribute('for', firstInput.id);
    });

    it('combines external and Field descriptions in order without repeating IDs', async () => {
      await render(
        <Field.Root>
          <p id="external-description">Use your backup phone.</p>
          <Field.Label data-testid="label">Verification code</Field.Label>
          <Field.Description id="説明">Enter the code.</Field.Description>
          <Field.Description id="expiry">It expires in five minutes.</Field.Description>
          <OTPField aria-describedby={'\t external-description\n説明  external-description '} />
        </Field.Root>,
      );

      const label = screen.getByTestId('label');
      const group = screen.getByRole('group', {
        name: 'Verification code',
        description: 'Use your backup phone. Enter the code. It expires in five minutes.',
      });

      expect(group).toHaveAttribute('aria-labelledby', label.id);
      expect(group).toHaveAttribute('aria-describedby', 'external-description 説明 expiry');
    });

    it('marks every slot as invalid when validation fails', async () => {
      await render(
        <Form data-testid="form">
          <Field.Root name="otp" validate={(value) => (value === '654321' ? null : 'Wrong code')}>
            <OTPField defaultValue="123456" />
          </Field.Root>
        </Form>,
      );

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
      const getInvalid = () => inputs.map((input) => input.getAttribute('aria-invalid'));

      expect(getInvalid()).toEqual(inputs.map(() => null));

      fireEvent.submit(screen.getByTestId('form'));
      expect(getInvalid()).toEqual(inputs.map(() => 'true'));

      pasteText(inputs[0], '654321');
      expect(getInvalid()).toEqual(inputs.map(() => null));
    });

    it('validates the latest value only after focus leaves the OTP field in onBlur mode', async () => {
      const validate = vi.fn(() => null);

      await render(
        <React.Fragment>
          <Form>
            <Field.Root name="otp" validationMode="onBlur" validate={validate}>
              <OTPField validationType="none" />
            </Field.Root>
          </Form>
          <button type="button">Outside</button>
        </React.Fragment>,
      );

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

      await act(async () => {
        inputs[0].focus();
      });
      fireEvent.change(inputs[0], { target: { value: '1' } });

      fireEvent.blur(inputs[1], { relatedTarget: inputs[2] });
      expect(validate).not.toHaveBeenCalled();

      fireEvent.blur(inputs[1], {
        relatedTarget: screen.getByRole('button', { name: 'Outside' }),
      });

      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate.mock.calls[0]).toEqual(['1', { otp: '1' }]);
    });
  });

  describe('accessibility', () => {
    it('forwards root `aria-describedby` to the group', async () => {
      await render(<OTPField aria-describedby="description-id" />);

      expect(screen.getByRole('group')).toHaveAttribute('aria-describedby', 'description-id');
    });

    it('omits aria-describedby when there are no description IDs', async () => {
      const { rerender } = await render(<OTPField />);
      const group = screen.getByRole('group');
      expect(group).not.toHaveAttribute('aria-describedby');

      await rerender(<OTPField aria-describedby={' \t\n '} />);
      expect(group).not.toHaveAttribute('aria-describedby');
    });

    it('forwards root `aria-labelledby` to the group only', async () => {
      await render(
        <React.Fragment>
          <span id="label-id">Verification code</span>
          <OTPField aria-labelledby="label-id" />
        </React.Fragment>,
      );

      const group = screen.getByRole('group', { name: 'Verification code' });
      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(group).toHaveAttribute('aria-labelledby', 'label-id');
      inputs.forEach((input) => {
        expect(input).not.toHaveAttribute('aria-labelledby', 'label-id');
      });
    });

    describe('prop: autoComplete', () => {
      it('applies the default autocomplete to the first slot only', async () => {
        await render(<OTPField />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        expect(inputs[0]).toHaveAttribute('autocomplete', 'one-time-code');
        expect(inputs[1]).toHaveAttribute('autocomplete', 'off');
      });

      it('allows overriding the autocomplete attribute', async () => {
        await render(<OTPField autoComplete="off" name="otp" />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
        const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

        expect(inputs[0]).toHaveAttribute('autocomplete', 'off');
        expect(hiddenInput).toHaveAttribute('autocomplete', 'off');
      });
    });
  });

  describe('prop: disabled', () => {
    it('disables every slot and prevents value changes', async () => {
      const onValueChange = vi.fn();

      await render(<OTPField disabled onValueChange={onValueChange} />);

      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(firstInput).toBeDisabled();
      expect(screen.getByRole('group')).toHaveAttribute('data-disabled', '');

      fireEvent.change(firstInput, { target: { value: '1' } });

      expect(getValues()).toBe('');
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe('prop: readOnly', () => {
    it('marks every slot as readonly and prevents value changes', async () => {
      const onValueChange = vi.fn();

      await render(<OTPField readOnly onValueChange={onValueChange} />);

      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(firstInput).toHaveAttribute('readonly');
      expect(screen.getByRole('group')).toHaveAttribute('data-readonly', '');

      fireEvent.change(firstInput, { target: { value: '1' } });

      expect(getValues()).toBe('');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('tracks focus state when a readonly slot receives focus', async () => {
      await render(<OTPField readOnly />);

      const root = screen.getByRole('group');
      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

      await act(async () => {
        firstInput.focus();
      });

      expect(root).toHaveAttribute('data-focused', '');
    });
  });

  describe('prop: mask', () => {
    describe('native masking', () => {
      it('renders password slot inputs when enabled', async () => {
        await render(<OTPField defaultValue="123" mask />);

        expect(document.querySelectorAll('input[type="password"]')).toHaveLength(6);
      });
    });

    describe('slot overrides', () => {
      it('allows overriding the input type on individual slots', async () => {
        await render(
          <OTPFieldBase.Root length={1} mask>
            <OTPFieldBase.Input type="tel" />
          </OTPFieldBase.Root>,
        );

        expect(screen.getByRole('textbox')).toHaveAttribute('type', 'tel');
      });
    });
  });

  describe('interactions', () => {
    describe('typing', () => {
      it('fills consecutive slots when typing multiple characters into the first input', async () => {
        await render(<OTPField />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
      });

      it('replaces consecutive slots when typing multiple characters into a later input', async () => {
        await render(<OTPField defaultValue="123456" />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(inputs[2], { target: { value: '99' } });

        expect(getValues()).toBe('129956');
      });
    });

    describe('pasting', () => {
      it('fills consecutive slots when pasting a code', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField onValueChange={onValueChange} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        pasteText(firstInput, '123456');

        expect(getValues()).toBe('123456');
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange.mock.calls[0]?.[0]).toBe('123456');
        expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.inputPaste);
      });

      it('replaces the whole value when pasting a full code into a later slot', async () => {
        const onValueComplete = vi.fn();

        await render(<OTPField defaultValue="123456" onValueComplete={onValueComplete} />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[2].focus();
        });

        pasteText(inputs[2], '987-654');

        expect(getValues()).toBe('987654');
        expect(onValueComplete.mock.calls.map(([value]) => value)).toEqual(['987654']);
        expect(inputs[5]).toHaveFocus();
      });
    });

    describe('external value changes', () => {
      it.each([
        { name: 'cleared', nextValue: '', expectedIndex: 0 },
        { name: 'shortened', nextValue: '12', expectedIndex: 2 },
      ])(
        'moves focus to the first empty slot when a controlled value is $name while focused',
        async ({ nextValue, expectedIndex }) => {
          const onValueChange = vi.fn();
          const { setProps } = await render(
            <OTPField value="111111" onValueChange={onValueChange} />,
          );

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

          await act(async () => {
            inputs[5].focus();
          });

          expect(inputs[5]).toHaveFocus();

          await setProps({ value: nextValue, onValueChange });

          expect(inputs[expectedIndex]).toHaveFocus();
          expect(inputs[expectedIndex]).toHaveAttribute('tabindex', '0');
          expect(inputs[5]).toHaveAttribute('tabindex', '-1');
        },
      );

      it('keeps focus on the tab stop when leading slots unmount as the value is cleared', async () => {
        const onValueChange = vi.fn();

        function TrailingSlots(props: { length: number; value: string }) {
          return (
            <OTPFieldBase.Root
              length={props.length}
              value={props.value}
              onValueChange={onValueChange}
            >
              {Array.from({ length: props.length }, (_, index) => (
                <OTPFieldBase.Input key={OTP_LENGTH - props.length + index} />
              ))}
            </OTPFieldBase.Root>
          );
        }

        const { setProps } = await render(<TrailingSlots length={OTP_LENGTH} value="123456" />);

        const lastInput = screen.getAllByRole<HTMLInputElement>('textbox')[5];

        await act(async () => {
          lastInput.focus();
        });

        expect(lastInput).toHaveFocus();

        // The slot-count dev warning lags one commit behind a runtime `length` change.
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        await setProps({ length: 3, value: '' });

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        expect(inputs).toHaveLength(3);
        expect(inputs[0]).toHaveFocus();
        expect(inputs[0]).toHaveAttribute('tabindex', '0');
        expect(inputs[2]).toHaveAttribute('tabindex', '-1');
      });

      it('keeps focus on a slot that is still reachable after a controlled value shrinks', async () => {
        const onValueChange = vi.fn();
        const { setProps } = await render(
          <OTPField value="111111" onValueChange={onValueChange} />,
        );

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[1].focus();
        });

        await setProps({ value: '111', onValueChange });

        expect(inputs[1]).toHaveFocus();
      });

      it('does not move focus into the field when the value is cleared while focus is outside', async () => {
        function Test() {
          const [value, setValue] = React.useState('111111');

          return (
            <React.Fragment>
              <OTPField value={value} onValueChange={setValue} />
              <button type="button" onClick={() => setValue('')}>
                Clear
              </button>
            </React.Fragment>
          );
        }

        await render(<Test />);

        const button = screen.getByRole('button', { name: 'Clear' });

        await act(async () => {
          button.focus();
        });

        fireEvent.click(button);

        expect(getValues()).toBe('');
        expect(button).toHaveFocus();
      });

      it('accepts typing and Backspace after a controlled clear while focused', async () => {
        vi.useFakeTimers();

        try {
          function Test() {
            const [value, setValue] = React.useState('');

            return (
              <OTPField
                value={value}
                onValueChange={setValue}
                onValueComplete={() => {
                  setTimeout(() => {
                    setValue('');
                  }, 300);
                }}
              />
            );
          }

          await render(<Test />);

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

          await act(async () => {
            inputs[0].focus();
          });

          fireEvent.change(inputs[0], { target: { value: '111111' } });

          expect(inputs[5]).toHaveFocus();

          await act(async () => {
            vi.advanceTimersByTime(300);
          });

          expect(getValues()).toBe('');
          expect(inputs[0]).toHaveFocus();

          fireEvent.change(inputs[0], { target: { value: '9' } });

          expect(inputs[1]).toHaveFocus();

          fireEvent.change(inputs[1], { target: { value: '8' } });

          expect(getValues()).toBe('98');
          expect(inputs[2]).toHaveFocus();

          fireEvent.keyDown(inputs[2], { key: 'Backspace' });

          expect(inputs[1]).toHaveFocus();

          fireEvent.keyDown(inputs[1], { key: 'Backspace' });

          expect(getValues()).toBe('');
          expect(inputs[0]).toHaveFocus();
        } finally {
          vi.useRealTimers();
        }
      });
    });

    describe('keyboard', () => {
      it('removes a character and moves focus to the previous slot with backspace', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField defaultValue="1234" onValueChange={onValueChange} />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[1].focus();
        });

        fireEvent.keyDown(inputs[1], { key: 'Backspace' });

        expect(getValues()).toBe('134');
        expect(document.activeElement).toBe(inputs[0]);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange.mock.calls[0]?.[0]).toBe('134');
        expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.keyboard);
      });

      it('does not fire `onValueChange` for Delete on an empty slot', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField defaultValue="1" onValueChange={onValueChange} />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          inputs[1].focus();
        });

        fireEvent.keyDown(inputs[1], { key: 'Delete' });

        expect(getValues()).toBe('1');
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it('does not fire `onValueChange` for Backspace on an already-empty first slot', async () => {
        const onValueChange = vi.fn();

        await render(<OTPField onValueChange={onValueChange} />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          firstInput.focus();
        });

        fireEvent.keyDown(firstInput, { key: 'Backspace' });

        expect(getValues()).toBe('');
        expect(document.activeElement).toBe(firstInput);
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it('does not move focus later for a stale controlled change', async () => {
        vi.useFakeTimers();

        try {
          function Test() {
            const [value, setValue] = React.useState('');

            return (
              <React.Fragment>
                <OTPField value={value} onValueChange={() => {}} />
                <button type="button" onClick={() => setValue('9')}>
                  Apply value
                </button>
              </React.Fragment>
            );
          }

          await render(<Test />);

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

          await act(async () => {
            inputs[0].focus();
          });

          fireEvent.change(inputs[0], { target: { value: '1' } });

          await act(async () => {
            vi.runAllTimers();
          });

          fireEvent.click(screen.getByRole('button', { name: 'Apply value' }));

          expect(document.activeElement).toBe(inputs[0]);
        } finally {
          vi.useRealTimers();
        }
      });

      it('moves focus after an asynchronously accepted controlled change', async () => {
        vi.useFakeTimers();

        try {
          function Test() {
            const [value, setValue] = React.useState('');

            return (
              <OTPField
                value={value}
                onValueChange={(nextValue) => {
                  setTimeout(() => {
                    setValue(nextValue);
                  }, 10);
                }}
              />
            );
          }

          await render(<Test />);

          const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

          await act(async () => {
            inputs[0].focus();
          });

          fireEvent.change(inputs[0], { target: { value: '1' } });

          await act(async () => {
            vi.runAllTimers();
          });

          expect(document.activeElement).toBe(inputs[1]);
        } finally {
          vi.useRealTimers();
        }
      });
    });
  });

  describe('Form', () => {
    it('blocks form submission while the code is incomplete', async () => {
      await render(
        <form data-testid="form">
          <OTPField defaultValue="123" name="otp" required />
          <button type="submit">Submit</button>
        </form>,
      );

      expect(screen.getByTestId<HTMLFormElement>('form').checkValidity()).toBe(false);
    });

    it('allows form submission when the code is complete', async () => {
      await render(
        <form data-testid="form">
          <OTPField defaultValue="123456" name="otp" required />
          <button type="submit">Submit</button>
        </form>,
      );

      expect(screen.getByTestId<HTMLFormElement>('form').checkValidity()).toBe(true);
    });

    it('renders the hidden validation input with the provided name', async () => {
      await render(<OTPField name="otp" />);

      expect(document.querySelector('input[name="otp"]')).not.toBeNull();
    });

    it('redirects hidden validation input focus to the first visible slot', async () => {
      await render(<OTPField name="otp" />);

      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
      const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

      expect(hiddenInput).not.toBeNull();

      await act(async () => {
        hiddenInput!.focus();
      });

      expect(firstInput).toHaveFocus();
    });

    it('accepts valid hidden-input autofill and moves focus to the first slot when autofill is cleared', async () => {
      const onValueChange = vi.fn();
      const onValueInvalid = vi.fn();

      await render(
        <OTPField name="otp" onValueChange={onValueChange} onValueInvalid={onValueInvalid} />,
      );

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');
      const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

      expect(hiddenInput).not.toBeNull();

      fireEvent.change(hiddenInput!, { target: { value: '123456' } });

      expect(getValues()).toBe('123456');
      expect(inputs[5]).toHaveFocus();
      expect(onValueInvalid).not.toHaveBeenCalled();

      fireEvent.change(hiddenInput!, { target: { value: '' } });

      expect(getValues()).toBe('');
      expect(inputs[0]).toHaveFocus();
      expect(inputs[0]).toHaveAttribute('tabindex', '0');
      expect(inputs[5]).toHaveAttribute('tabindex', '-1');
      expect(onValueChange.mock.calls.map((call) => call[0])).toEqual(['123456', '']);
      expect(onValueInvalid).not.toHaveBeenCalled();
    });

    it('handles password manager autofill through the hidden input', async () => {
      const onValueChange = vi.fn();
      const onValueInvalid = vi.fn();
      const onValueComplete = vi.fn();

      await render(
        <OTPField
          name="otp"
          onValueChange={onValueChange}
          onValueInvalid={onValueInvalid}
          onValueComplete={onValueComplete}
        />,
      );

      const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

      expect(hiddenInput).not.toBeNull();

      fireEvent.change(hiddenInput!, { target: { value: '12a34b56' } });

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(inputs.map((input) => input.value)).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(document.activeElement).toBe(inputs[5]);
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0]?.[0]).toBe('123456');
      expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      expect(onValueInvalid).toHaveBeenCalledTimes(1);
      expect(onValueInvalid.mock.calls[0]?.[0]).toBe('12a34b56');
      expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      expect(onValueComplete.mock.calls.length).toBe(1);
      expect(onValueComplete.mock.calls[0]?.[0]).toBe('123456');
      expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
    });

    it('composes validation and custom normalization during hidden input autofill', async () => {
      const onValueChange = vi.fn();
      const onValueInvalid = vi.fn();
      const onValueComplete = vi.fn();

      await render(
        <OTPField
          name="otp"
          validationType="alphanumeric"
          normalizeValue={(value) => value.toUpperCase()}
          onValueChange={onValueChange}
          onValueInvalid={onValueInvalid}
          onValueComplete={onValueComplete}
        />,
      );

      const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

      expect(hiddenInput).not.toBeNull();

      fireEvent.change(hiddenInput!, { target: { value: 'ab-12 cd!' } });

      const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

      expect(inputs.map((input) => input.value)).toEqual(['A', 'B', '1', '2', 'C', 'D']);
      expect(document.activeElement).toBe(inputs[5]);
      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0]?.[0]).toBe('AB12CD');
      expect(onValueChange.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      expect(onValueInvalid).toHaveBeenCalledTimes(1);
      expect(onValueInvalid.mock.calls[0]?.[0]).toBe('ab-12 cd!');
      expect(onValueInvalid.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
      expect(onValueComplete.mock.calls.length).toBe(1);
      expect(onValueComplete.mock.calls[0]?.[0]).toBe('AB12CD');
      expect(onValueComplete.mock.calls[0]?.[1].reason).toBe(REASONS.inputChange);
    });

    it.each([
      { lockState: 'readOnly', ariaInvalid: 'true' },
      { lockState: 'disabled', ariaInvalid: null },
    ] as const)(
      'ignores hidden-input autofill when $lockState inside Field',
      async ({ lockState, ariaInvalid }) => {
        const onValueChange = vi.fn();
        const onValueInvalid = vi.fn();
        const onValueComplete = vi.fn();

        await render(
          <Form errors={{ otp: 'test' }}>
            <Field.Root name="otp">
              <OTPField
                readOnly={lockState === 'readOnly'}
                disabled={lockState === 'disabled'}
                onValueChange={onValueChange}
                onValueInvalid={onValueInvalid}
                onValueComplete={onValueComplete}
              />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>,
        );

        const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

        expect(hiddenInput).not.toBeNull();
        expect(screen.getByTestId('error')).toHaveTextContent('test');
        const inputs = screen.getAllByRole('textbox');
        expect(inputs.map((input) => input.getAttribute('aria-invalid'))).toEqual(
          inputs.map(() => ariaInvalid),
        );

        fireEvent.change(hiddenInput!, { target: { value: '12a34b56' } });

        expect(getValues()).toBe('');
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueInvalid).not.toHaveBeenCalled();
        expect(onValueComplete).not.toHaveBeenCalled();
        expect(screen.getByTestId('error')).toHaveTextContent('test');
      },
    );

    it.each([{ lockState: 'readOnly' }, { lockState: 'disabled' }] as const)(
      'ignores hidden-input autofill when $lockState outside Field',
      async ({ lockState }) => {
        const onValueChange = vi.fn();
        const onValueInvalid = vi.fn();
        const onValueComplete = vi.fn();

        await render(
          <OTPField
            readOnly={lockState === 'readOnly'}
            disabled={lockState === 'disabled'}
            name="otp"
            onValueChange={onValueChange}
            onValueInvalid={onValueInvalid}
            onValueComplete={onValueComplete}
          />,
        );

        const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

        expect(hiddenInput).not.toBeNull();
        // Without a Field wrapper, nothing marks the inputs invalid.
        const inputs = screen.getAllByRole('textbox');
        expect(inputs.map((input) => input.getAttribute('aria-invalid'))).toEqual(
          inputs.map(() => null),
        );

        fireEvent.change(hiddenInput!, { target: { value: '12a34b56' } });

        expect(getValues()).toBe('');
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onValueInvalid).not.toHaveBeenCalled();
        expect(onValueComplete).not.toHaveBeenCalled();
      },
    );

    it('submits a new code from `onValueComplete` after a server error', async () => {
      const handleSubmit = vi.fn();
      const handleComplete = vi.fn();

      function App() {
        const [errors, setErrors] = React.useState({});
        const formRef = React.useRef<HTMLFormElement>(null);

        return (
          <Form
            ref={formRef}
            errors={errors}
            onFormSubmit={(values) => {
              handleSubmit(values);
              setErrors({ otp: 'Wrong code' });
            }}
          >
            <Field.Root name="otp">
              <OTPField
                onValueComplete={(value) => {
                  handleComplete(value);
                  formRef.current?.requestSubmit();
                }}
              />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>
        );
      }

      await render(<App />);

      const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

      pasteText(firstInput, '123456');
      expect(screen.getByTestId('error')).toHaveTextContent('Wrong code');

      pasteText(firstInput, '654321');
      expect(handleComplete.mock.calls).toEqual([['123456'], ['654321']]);
      expect(handleSubmit.mock.calls).toEqual([[{ otp: '123456' }], [{ otp: '654321' }]]);
    });

    describe('prop: autoSubmit', () => {
      const flushSyncLifecycleError = 'flushSync was called from inside a lifecycle method';

      function spyOnFlushSyncLifecycleError() {
        return vi.spyOn(console, 'error').mockImplementation((...args) => {
          if (args.some((arg) => String(arg).includes(flushSyncLifecycleError))) {
            return;
          }

          throw new Error(`Unexpected console.error: ${args.map(String).join(' ')}`);
        });
      }

      it('does not auto-submit the owning form when the OTP becomes complete by default', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });

        await render(
          <form onSubmit={handleSubmit}>
            <OTPField />
            <button type="submit">Submit</button>
          </form>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
        expect(handleSubmit).not.toHaveBeenCalled();
      });

      it('submits its own form when an unscoped control in another form mounts later', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });
        const handleOtherSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });

        await render(
          <React.Fragment>
            <form onSubmit={handleSubmit}>
              <OTPField autoSubmit />
            </form>
            <form onSubmit={handleOtherSubmit}>
              <Input aria-label="Unrelated input" />
            </form>
          </React.Fragment>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(handleSubmit).toHaveBeenCalledTimes(1);
        expect(handleOtherSubmit).not.toHaveBeenCalled();
      });

      it.each([
        {
          name: 'the root is portaled through render',
          renderOTPField: () => (
            <OTPField
              autoSubmit
              render={(props) => ReactDOM.createPortal(<div {...props} />, document.body)}
            />
          ),
        },
        {
          name: 'the inputs are portaled',
          renderOTPField: () => (
            <OTPFieldBase.Root length={OTP_LENGTH} autoSubmit>
              {ReactDOM.createPortal(
                Array.from({ length: OTP_LENGTH }, (_, index) => (
                  <OTPFieldBase.Input key={index} />
                )),
                document.body,
              )}
            </OTPFieldBase.Root>
          ),
        },
      ])('submits the hidden input form when $name', async ({ renderOTPField }) => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });

        await render(<form onSubmit={handleSubmit}>{renderOTPField()}</form>);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        expect(firstInput.form).toBe(null);

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(handleSubmit).toHaveBeenCalledTimes(1);
      });

      it('submits the completed named OTP value from the owning form when enabled', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();

          expect(new FormData(event.currentTarget).get('otp')).toBe('123456');
        });

        await render(
          <form onSubmit={handleSubmit}>
            <OTPField name="otp" required autoSubmit />
            <button type="submit">Submit</button>
          </form>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
        expect(handleSubmit).toHaveBeenCalledTimes(1);
      });

      it('keeps the completed value when the owning form has no requestSubmit method', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });
        const onValueComplete = vi.fn();

        await render(
          <form aria-label="verification" onSubmit={handleSubmit}>
            <OTPField name="otp" autoSubmit onValueComplete={onValueComplete} />
          </form>,
        );

        const form = screen.getByRole<HTMLFormElement>('form', { name: 'verification' });
        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');
        Object.defineProperty(form, 'requestSubmit', { configurable: true, value: undefined });

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
        expect(onValueComplete).toHaveBeenCalledTimes(1);
        expect(handleSubmit).not.toHaveBeenCalled();
      });

      it('does not call flushSync inside a layout effect when auto-submitting a Base UI Form', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });
        const consoleErrorSpy = spyOnFlushSyncLifecycleError();

        try {
          await render(
            <Form onSubmit={handleSubmit}>
              <Field.Root name="otp">
                <OTPField autoSubmit />
              </Field.Root>
            </Form>,
          );

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

          fireEvent.change(firstInput, { target: { value: '123456' } });

          expect(getValues()).toBe('123456');
          expect(handleSubmit).toHaveBeenCalledTimes(1);
          expect(consoleErrorSpy).not.toHaveBeenCalled();
        } finally {
          consoleErrorSpy.mockRestore();
        }
      });

      it('blocks invalid Base UI Form auto-submit without calling flushSync inside a layout effect', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });
        const consoleErrorSpy = spyOnFlushSyncLifecycleError();

        try {
          await render(
            <Form onSubmit={handleSubmit}>
              <Field.Root name="otp" validate={() => 'Invalid OTP'}>
                <OTPField autoSubmit />
                <Field.Error data-testid="error" />
              </Field.Root>
            </Form>,
          );

          const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

          fireEvent.change(firstInput, { target: { value: '123456' } });

          expect(getValues()).toBe('123456');
          expect(handleSubmit).not.toHaveBeenCalled();
          expect(screen.getByTestId('error')).toHaveTextContent('Invalid OTP');
          expect(consoleErrorSpy).not.toHaveBeenCalled();
        } finally {
          consoleErrorSpy.mockRestore();
        }
      });

      it('keeps focus on the first invalid field when auto-submit is blocked', async () => {
        await render(
          <Form>
            <Field.Root name="email" validate={() => 'Required'}>
              <Field.Label>Email</Field.Label>
              <Field.Control />
              <Field.Error />
            </Field.Root>
            <Field.Root name="otp">
              <OTPField autoSubmit />
            </Field.Root>
          </Form>,
        );

        const emailInput = screen.getByRole('textbox', { name: 'Email' });
        const otpInputs = screen
          .getAllByRole<HTMLInputElement>('textbox')
          .filter((input) => input !== emailInput);

        fireEvent.change(otpInputs[0], { target: { value: '123456' } });

        expect(emailInput).toHaveAttribute('aria-invalid', 'true');
        expect(emailInput).toHaveFocus();
      });

      it('auto-submits a new code after a server error', async () => {
        const handleSubmit = vi.fn();

        function App() {
          const [errors, setErrors] = React.useState({});

          return (
            <Form
              errors={errors}
              onFormSubmit={(values) => {
                handleSubmit(values);
                setErrors({ otp: 'Wrong code' });
              }}
            >
              <Field.Root name="otp">
                <OTPField autoSubmit />
                <Field.Error data-testid="error" />
              </Field.Root>
            </Form>
          );
        }

        await render(<App />);

        const inputs = screen.getAllByRole<HTMLInputElement>('textbox');

        pasteText(inputs[0], '123456');
        expect(handleSubmit.mock.calls).toEqual([[{ otp: '123456' }]]);
        expect(screen.getByTestId('error')).toHaveTextContent('Wrong code');
        expect(inputs[0]).toHaveFocus();

        await act(async () => {
          inputs[5].focus();
        });
        pasteText(inputs[5], '654321');
        expect(handleSubmit).toHaveBeenCalledTimes(2);
        expect(handleSubmit.mock.calls[1]).toEqual([{ otp: '654321' }]);
        // The form still moves focus to the invalid field when the new code is rejected too.
        expect(inputs[0]).toHaveFocus();
      });

      it('auto-submits the new code when `onValueComplete` disables the field after a server error', async () => {
        const handleSubmit = vi.fn();
        const errors = { otp: 'Wrong code' };

        function App() {
          const [verifying, setVerifying] = React.useState(false);

          return (
            <Form errors={errors} onFormSubmit={(values) => handleSubmit(values)}>
              <Field.Root name="otp">
                <OTPField
                  autoSubmit
                  disabled={verifying}
                  onValueComplete={() => setVerifying(true)}
                />
              </Field.Root>
            </Form>
          );
        }

        await render(<App />);

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        pasteText(firstInput, '654321');
        expect(handleSubmit.mock.calls).toEqual([[{ otp: '654321' }]]);
        expect(firstInput).toBeDisabled();
      });

      it('submits each code once when codes are pasted in quick succession after a server error', async () => {
        const events: unknown[] = [];

        await render(
          <Form errors={{ otp: 'Wrong code' }} onFormSubmit={(values) => events.push(values)}>
            <Field.Root name="otp">
              <OTPField autoSubmit onValueComplete={(value) => events.push(value)} />
            </Field.Root>
          </Form>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        pasteText(firstInput, '123456');
        pasteText(firstInput, '654321');
        // Leaves time for a completion scheduled by the first paste to run.
        await act(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 10);
          });
        });

        expect(events).toEqual(['123456', { otp: '123456' }, '654321', { otp: '654321' }]);
      });

      it('does not submit the owning form before the OTP becomes complete when enabled', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });

        await render(
          <form onSubmit={handleSubmit}>
            <OTPField autoSubmit />
            <button type="submit">Submit</button>
          </form>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '12345' } });

        expect(getValues()).toBe('12345');
        expect(handleSubmit).not.toHaveBeenCalled();
      });
    });

    describe('prop: form', () => {
      it('submits an associated external form when used with `autoSubmit`', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();

          expect(new FormData(event.currentTarget).get('otp')).toBe('123456');
        });

        await render(
          <React.Fragment>
            <form id="verification-form" onSubmit={handleSubmit}>
              <button type="submit">Submit</button>
            </form>
            <OTPField form="verification-form" name="otp" autoSubmit />
          </React.Fragment>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
        expect(handleSubmit).toHaveBeenCalledTimes(1);
      });

      it('submits the form its hidden input belongs to inside a shadow root', async () => {
        const handleSubmit = vi.fn((event: Event) => event.preventDefault());
        const handleOutsideSubmit = vi.fn((event: Event) => event.preventDefault());

        const outsideForm = document.body.appendChild(document.createElement('form'));
        const host = document.body.appendChild(document.createElement('div'));
        const container = host
          .attachShadow({ mode: 'open' })
          .appendChild(document.createElement('div'));

        outsideForm.id = 'verification-form';
        outsideForm.addEventListener('submit', handleOutsideSubmit);
        container.addEventListener('submit', handleSubmit);

        try {
          await render(
            <React.Fragment>
              <form id="verification-form" />
              <OTPField form="verification-form" name="otp" autoSubmit />
            </React.Fragment>,
            { container },
          );

          const firstInput = container.querySelector('input')!;

          fireEvent.change(firstInput, { target: { value: '123456' } });

          expect(handleOutsideSubmit).not.toHaveBeenCalled();
          expect(handleSubmit).toHaveBeenCalledTimes(1);
        } finally {
          outsideForm.remove();
          await act(async () => {
            host.remove();
          });
        }
      });

      it('does not submit an ancestor form when the explicit form id is not a form', async () => {
        const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });

        await render(
          <React.Fragment>
            <div id="verification-form" />
            <form onSubmit={handleSubmit}>
              <OTPField form="verification-form" name="otp" autoSubmit />
            </form>
          </React.Fragment>,
        );

        const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

        fireEvent.change(firstInput, { target: { value: '123456' } });

        expect(getValues()).toBe('123456');
        expect(handleSubmit).not.toHaveBeenCalled();
      });
    });

    describe('server-side rendering', () => {
      it('renders visible inputs with unique IDs', () => {
        renderToString(<OTPField data-testid="root" id="verification-code" />);

        const inputs = screen.getByTestId('root').querySelectorAll('input');

        expect(Array.from(inputs, (input) => input.id)).toEqual([
          'verification-code',
          'verification-code-2',
          'verification-code-3',
          'verification-code-4',
          'verification-code-5',
          'verification-code-6',
        ]);
      });

      it('renders a hidden validation input with the provided length', () => {
        renderToString(<OTPField name="otp" required />);

        const hiddenInput = document.querySelector<HTMLInputElement>('input[name="otp"]');

        expect(hiddenInput).not.toBeNull();
        expect(hiddenInput).toHaveAttribute('minlength', '6');
        expect(hiddenInput).toHaveAttribute('maxlength', '6');
        expect(hiddenInput).toHaveAttribute('pattern', '\\d{6}');
      });
    });
  });

  describe('[data-focused] without a blur event', () => {
    function Fields(props: { firstMounted?: boolean; firstDisabled?: boolean }) {
      const { firstMounted = true, firstDisabled = false } = props;
      return (
        <Field.Root data-testid="field">
          {firstMounted && <OTPField data-testid="first" disabled={firstDisabled} />}
        </Field.Root>
      );
    }

    it('is removed when the focused field becomes disabled', async () => {
      const { setProps } = await render(<Fields />);

      await act(async () => {
        screen.getAllByRole<HTMLInputElement>('textbox')[0].focus();
      });

      expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');
      expect(screen.getByTestId('first')).toHaveAttribute('data-focused', '');

      await setProps({ firstDisabled: true });

      expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
      expect(screen.getByTestId('first')).not.toHaveAttribute('data-focused');
    });

    it('is removed when the focused field unmounts', async () => {
      const { setProps } = await render(<Fields />);

      await act(async () => {
        screen.getAllByRole<HTMLInputElement>('textbox')[0].focus();
      });

      expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');

      await setProps({ firstMounted: false });

      expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
    });

    it('is kept when a previously focused slot unmounts after focus moves to a sibling', async () => {
      // `inputCount` trails `length` by a render, so shrinking both at once warns about a
      // mismatch that never reaches the DOM. Silencing it keeps the test from passing only on
      // CI's retry, where `warn`'s dedupe swallows the message it failed on the first time.
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      function TestCase(props: { firstMounted?: boolean }) {
        const { firstMounted = true } = props;
        return (
          <Field.Root data-testid="field">
            <OTPFieldBase.Root length={firstMounted ? 3 : 2} defaultValue="1" data-testid="otp">
              {firstMounted && <OTPFieldBase.Input key="first" />}
              <OTPFieldBase.Input key="second" />
              <OTPFieldBase.Input key="third" />
            </OTPFieldBase.Root>
          </Field.Root>
        );
      }

      try {
        const { setProps } = await render(<TestCase />);
        const [first, second] = screen.getAllByRole<HTMLInputElement>('textbox');

        await act(async () => {
          first.focus();
        });
        await act(async () => {
          second.focus();
        });

        expect(second).toHaveFocus();
        expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');
        expect(screen.getByTestId('otp')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(second).toHaveFocus();
        expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');
        expect(screen.getByTestId('otp')).toHaveAttribute('data-focused', '');
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('is removed when the focused slot unmounts but its field remains', async () => {
      // Unmounting one slot leaves `length` out of sync with the rendered inputs, which is
      // irrelevant to what this test asserts. `warn` dedupes on the message, so `length={3}`
      // keeps this silenced warning from consuming the messages other tests assert.
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      function TestCase(props: { firstMounted?: boolean }) {
        const { firstMounted = true } = props;
        return (
          <Field.Root data-testid="field">
            <OTPFieldBase.Root length={3} data-testid="otp">
              {firstMounted && <OTPFieldBase.Input />}
              <OTPFieldBase.Input />
              <OTPFieldBase.Input />
            </OTPFieldBase.Root>
          </Field.Root>
        );
      }

      try {
        const { setProps } = await render(<TestCase />);

        await act(async () => {
          screen.getAllByRole<HTMLInputElement>('textbox')[0].focus();
        });
        expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');
        expect(screen.getByTestId('otp')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
        expect(screen.getByTestId('otp')).not.toHaveAttribute('data-focused');
      } finally {
        warnSpy.mockRestore();
      }
    });
  });

  it('updates standalone filled and focused state on the root', async () => {
    await render(<OTPField data-testid="root" />);

    const root = screen.getByTestId('root');
    const [firstInput] = screen.getAllByRole<HTMLInputElement>('textbox');

    expect(root).not.toHaveAttribute('data-filled');
    expect(root).not.toHaveAttribute('data-focused');

    await act(async () => {
      firstInput.focus();
    });

    expect(root).toHaveAttribute('data-focused', '');

    fireEvent.change(firstInput, { target: { value: '1' } });

    expect(root).toHaveAttribute('data-filled', '');

    fireEvent.blur(firstInput);

    expect(root).not.toHaveAttribute('data-focused');
  });

  it('sets `data-complete` when all slots are filled', async () => {
    await render(<OTPField data-testid="root" defaultValue="123456" />);

    expect(screen.getByTestId('root')).toHaveAttribute('data-complete', '');
  });

  it('renders a fallback hidden input id when name is not provided', async () => {
    await render(<OTPField id="verification-code" />);

    expect(document.querySelector('#verification-code-hidden-input')).not.toBeNull();
  });

  it('warns when length does not match the rendered input count', async () => {
    const warnSpy = vi
      .spyOn(console, 'warn')
      .mockName('console.warn')
      .mockImplementation(() => {});

    await render(
      <OTPFieldBase.Root length={OTP_LENGTH}>
        <OTPFieldBase.Input />
        <OTPFieldBase.Input />
        <OTPFieldBase.Input />
        <OTPFieldBase.Input />
        <OTPFieldBase.Input />
      </OTPFieldBase.Root>,
    );

    expect(warnSpy.mock.calls.length).toBe(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain(
      'Base UI: <OTPField.Root> `length` must match the number of rendered <OTPField.Input /> parts.',
    );
    expect(warnSpy.mock.calls[0]?.[0]).toContain('Received `length={6}` but rendered 5 inputs.');

    warnSpy.mockRestore();
  });

  it('warns with singular input wording when one input is rendered', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ownerStackSpy =
      typeof SafeReact.captureOwnerStack === 'function'
        ? vi.spyOn(SafeReact, 'captureOwnerStack').mockReturnValue(null)
        : null;

    try {
      await render(
        <OTPFieldBase.Root length={2}>
          <OTPFieldBase.Input />
        </OTPFieldBase.Root>,
      );

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain('Received `length={2}` but rendered 1 input.');
    } finally {
      ownerStackSpy?.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it.each([0, -1, 3.7, Number.NaN, Number.POSITIVE_INFINITY])(
    'warns when length is not a positive integer (%p)',
    async (invalidLength) => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const ownerStackSpy =
        typeof SafeReact.captureOwnerStack === 'function'
          ? vi.spyOn(SafeReact, 'captureOwnerStack').mockReturnValue(null)
          : null;

      try {
        await render(<OTPFieldBase.Root length={invalidLength} />);

        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0]?.[0]).toContain(
          `Base UI: <OTPField.Root> \`length\` must be a positive integer. Received \`length={${String(invalidLength)}}\`.`,
        );
      } finally {
        ownerStackSpy?.mockRestore();
        warnSpy.mockRestore();
      }
    },
  );
});
