import { expect, vi, describe, it, onTestFinished } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen } from '@mui/internal-test-utils';
import { PasswordFieldPreview as PasswordField } from '@base-ui/react/password-field';
import { Field } from '@base-ui/react/field';
import { Input } from '@base-ui/react/input';
import { Form } from '@base-ui/react/form';
import { createRenderer, describeConformance } from '#test-utils';
import { fieldControlConformanceTests } from '../../../test/fieldControlConformanceTests';

function queryHideNativeRevealStyle() {
  return (
    Array.from(document.querySelectorAll('style')).find((element) =>
      element.textContent?.includes('.base-ui-hide-native-reveal::-ms-reveal{display:none}'),
    ) ?? null
  );
}

describe('<PasswordField.Input />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<PasswordField.Input />, () => ({
    refInstanceof: window.HTMLInputElement,
    render(node) {
      return render(<PasswordField.Root>{node}</PasswordField.Root>);
    },
  }));

  fieldControlConformanceTests({
    render,
    createComponent: (props) => (
      <PasswordField.Root>
        <PasswordField.Input {...props} />
      </PasswordField.Root>
    ),
  });

  describe('with a Base UI Input render element', () => {
    fieldControlConformanceTests({
      render,
      createComponent: (props) => (
        <PasswordField.Root>
          <PasswordField.Input {...props} render={<Input />} />
        </PasswordField.Root>
      ),
    });
  });

  it('passes the visibility to its state callbacks', async () => {
    const { user } = await render(
      <PasswordField.Root>
        <PasswordField.Input className={(state) => (state.revealed ? 'revealed' : 'masked')} />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveClass('masked');
    expect(input).not.toHaveAttribute('data-revealed');

    await user.click(screen.getByRole('button'));

    expect(input).toHaveClass('revealed');
    expect(input).toHaveAttribute('data-revealed');
  });

  it("hides the browser's own reveal button on the input", async () => {
    await render(
      <PasswordField.Root>
        <PasswordField.Input />
      </PasswordField.Root>,
    );

    expect(document.querySelector('input')).toHaveClass('base-ui-hide-native-reveal');
    expect(queryHideNativeRevealStyle()).not.toBe(null);
  });

  it('applies password-friendly defaults', async () => {
    await render(
      <PasswordField.Root>
        <PasswordField.Input />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'current-password');
    expect(input).toHaveAttribute('autocapitalize', 'off');
    expect(input).toHaveAttribute('autocorrect', 'off');
    expect(input).toHaveAttribute('spellcheck', 'false');
  });

  it('allows overriding every default', async () => {
    await render(
      <PasswordField.Root>
        <PasswordField.Input
          autoComplete="new-password"
          autoCapitalize="on"
          autoCorrect="on"
          spellCheck
        />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(input).toHaveAttribute('autocapitalize', 'on');
    expect(input).toHaveAttribute('autocorrect', 'on');
    expect(input).toHaveAttribute('spellcheck', 'true');
  });

  it('does not let a consumer-supplied type override the visibility-driven type', async () => {
    await render(
      <PasswordField.Root defaultRevealed>
        {/* @ts-expect-error `type` follows the visibility */}
        <PasswordField.Input type="email" />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    // Revealed -> `text`, never the consumer's `type`; the toggle stays functional.
    expect(document.querySelector('input')).toHaveAttribute('type', 'text');
  });

  it('renders type="password" on the server and follows the visibility after hydration', async () => {
    const { hydrate } = renderToString(
      <PasswordField.Root defaultRevealed>
        <PasswordField.Input />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('type', 'password');

    await act(async () => {
      hydrate();
    });

    expect(input).toHaveAttribute('type', 'text');
  });

  it('preserves a value populated before hydration and reveals it as text', async () => {
    const { hydrate } = renderToString(
      <PasswordField.Root defaultRevealed>
        <PasswordField.Input />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'current-password');
    // Such as a password manager filling the input before the page hydrates.
    input.value = 'saved';

    await act(async () => {
      hydrate();
    });

    expect(input).toHaveValue('saved');
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('autocomplete', 'off');
  });

  it('does not switch the type again when a changing ref reattaches to the same input', async () => {
    function App() {
      const [value, setValue] = React.useState('');
      return (
        <PasswordField.Root defaultRevealed>
          {/* An inline ref reattaches on every render. */}
          <PasswordField.Input value={value} onValueChange={setValue} ref={() => {}} />
        </PasswordField.Root>
      );
    }

    await render(<App />);
    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('type', 'text');

    // React writes the same `type` on each update, which keeps the undo history. Switching it to
    // `password` and back doesn't.
    const previousTypes: Array<string | null> = [];
    const observer = new MutationObserver((records) => {
      records.forEach((record) => previousTypes.push(record.oldValue));
    });
    observer.observe(input, { attributeFilter: ['type'], attributeOldValue: true });
    onTestFinished(() => observer.disconnect());

    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });
    await flushMicrotasks();

    expect(input.value).toBe('ab');
    expect(previousTypes).not.toContain('password');
  });

  it('makes a native input that replaces another one while revealed a password field first', async () => {
    function App(props: { step: number }) {
      return (
        <PasswordField.Root>
          <PasswordField.Input render={<input key={props.step} />} />
          <PasswordField.Toggle />
        </PasswordField.Root>
      );
    }

    const { setProps } = await render(<App step={0} />);
    await act(async () => {
      screen.getByRole('button').click();
    });

    const firstInput = document.querySelector('input')!;
    expect(firstInput).toHaveAttribute('type', 'text');

    const types: Array<string | null> = [];
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.target !== firstInput) {
          types.push(record.oldValue);
        }
      });
    });

    observer.observe(document.body, {
      subtree: true,
      attributeFilter: ['type'],
      attributeOldValue: true,
    });
    onTestFinished(() => observer.disconnect());

    await setProps({ step: 1 });
    await flushMicrotasks();

    const replacement = document.querySelector('input')!;
    expect(replacement).not.toBe(firstInput);
    expect(replacement).toHaveAttribute('type', 'text');
    expect(types).toContain('password');
  });

  it('turns autocomplete off while revealed and restores the hint when hidden again', async () => {
    await render(
      <PasswordField.Root>
        <PasswordField.Input autoComplete="new-password" />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    const toggle = screen.getByRole('button');
    const autoCompletes = [input.getAttribute('autocomplete')];

    await act(async () => {
      toggle.click();
    });

    autoCompletes.push(input.getAttribute('autocomplete'));

    await act(async () => {
      toggle.click();
    });

    autoCompletes.push(input.getAttribute('autocomplete'));

    expect(autoCompletes).toEqual(['new-password', 'off', 'new-password']);
  });

  it('mounts as a password input and then follows the visibility', async () => {
    let typeAtMount: string | undefined;
    await render(
      <PasswordField.Root defaultRevealed>
        <PasswordField.Input
          render={
            <input
              ref={(node) => {
                if (node && typeAtMount === undefined) {
                  typeAtMount = node.type;
                }
              }}
            />
          }
        />
      </PasswordField.Root>,
    );

    expect(typeAtMount).toBe('password');
    expect(document.querySelector('input')).toHaveAttribute('type', 'text');
  });

  it('sets data-disabled when the root is disabled', async () => {
    await render(
      <PasswordField.Root disabled>
        <PasswordField.Input data-testid="input" />
      </PasswordField.Root>,
    );

    expect(screen.getByTestId('input')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('input')).toBeDisabled();
  });

  it.each([
    { name: 'read-only', readOnly: true },
    { name: 'editable', readOnly: false },
  ])('reflects the read-only state when the root is $name', async ({ readOnly }) => {
    await render(
      <PasswordField.Root readOnly={readOnly}>
        <PasswordField.Input
          data-testid="input"
          className={(state) => (state.readOnly ? 'read-only' : 'editable')}
        />
      </PasswordField.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    expect(input.readOnly).toBe(readOnly);
    expect(input.hasAttribute('data-readonly')).toBe(readOnly);
    expect(input).toHaveClass(readOnly ? 'read-only' : 'editable');
  });

  it('keeps a readOnly spread onto the input when the root is not read-only', async () => {
    const inputProps: React.ComponentProps<'input'> = { readOnly: true };
    await render(
      <PasswordField.Root>
        <PasswordField.Input data-testid="input" {...inputProps} />
      </PasswordField.Root>,
    );

    expect(screen.getByTestId<HTMLInputElement>('input').readOnly).toBe(true);
  });

  it('uses an id passed to the input for a label and points the toggle at it', async () => {
    const props = { id: 'password', name: 'password' };
    await render(
      <PasswordField.Root>
        <label htmlFor={props.id}>Password</label>
        <PasswordField.Input {...props} />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    const input = document.querySelector('input')!;
    expect(input).toHaveAttribute('id', 'password');
    expect(document.querySelector('label')!.control).toBe(input);
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'password');
  });

  it('prefers an id passed to the input over the root id', async () => {
    await render(
      <PasswordField.Root id="root-id">
        <PasswordField.Input id="input-id" />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    expect(document.querySelector('input')).toHaveAttribute('id', 'input-id');
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'input-id');
  });

  it('keeps an id set on the render element and points the toggle at it', async () => {
    await render(
      <PasswordField.Root id="root-id">
        <PasswordField.Input render={<input id="actual" />} />
        <PasswordField.Toggle />
      </PasswordField.Root>,
    );

    expect(document.querySelector('input')).toHaveAttribute('id', 'actual');
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'actual');
  });

  it('supports a controlled value with onValueChange', async () => {
    const onValueChange = vi.fn();

    function App() {
      const [value, setValue] = React.useState('');
      return (
        <PasswordField.Root>
          <PasswordField.Input
            value={value}
            onValueChange={(nextValue, eventDetails) => {
              onValueChange(nextValue, eventDetails);
              // The parent stores a transformed value, so the input must render the prop.
              setValue(nextValue.toUpperCase());
            }}
          />
        </PasswordField.Root>
      );
    }

    await render(<App />);
    const input = document.querySelector('input')!;
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: 'secret' } });

    expect(onValueChange.mock.lastCall?.[0]).toBe('secret');
    expect(input.value).toBe('SECRET');
  });

  describe('Field integration', () => {
    it('is labeled by Field.Label when the render element sets the id', async () => {
      await render(
        <Field.Root>
          <Field.Label>Password</Field.Label>
          <PasswordField.Root>
            <PasswordField.Input render={<input id="actual" />} />
            <PasswordField.Toggle />
          </PasswordField.Root>
        </Field.Root>,
      );

      expect(screen.getByLabelText('Password')).toHaveAttribute('id', 'actual');
      expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'actual');
    });

    it('validates once per edit when rendering a Base UI Input', async () => {
      const validate = vi.fn(() => null);
      await render(
        <Field.Root validationMode="onChange" validate={validate}>
          <Field.Label>Password</Field.Label>
          <PasswordField.Root>
            <PasswordField.Input render={<Input data-testid="input" />} />
            <PasswordField.Toggle />
          </PasswordField.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');
      expect(screen.getByLabelText('Password')).toBe(input);
      expect(validate.mock.calls.length).toBe(0);

      fireEvent.change(input, { target: { value: 'a' } });

      expect(validate.mock.calls.length).toBe(1);
      expect(input).toHaveAttribute('data-dirty');
    });

    it("calls a controlled Base UI Input render element's onValueChange", async () => {
      const onValueChange = vi.fn();
      const validate = vi.fn(() => null);

      function App() {
        const [value, setValue] = React.useState('');
        return (
          <Field.Root validationMode="onChange" validate={validate}>
            <PasswordField.Root>
              <PasswordField.Input
                render={
                  <Input
                    data-testid="input"
                    value={value}
                    onValueChange={(nextValue) => {
                      onValueChange(nextValue);
                      setValue(nextValue);
                    }}
                  />
                }
              />
            </PasswordField.Root>
          </Field.Root>
        );
      }

      await render(<App />);
      const input = screen.getByTestId<HTMLInputElement>('input');
      expect(input).not.toHaveAttribute('data-dirty');

      fireEvent.change(input, { target: { value: 'secret' } });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.lastCall?.[0]).toBe('secret');
      expect(input.value).toBe('secret');
      expect(input).toHaveAttribute('data-dirty');
      expect(validate.mock.calls.length).toBe(1);
    });

    it('leaves a separate Field control in a render callback alone', async () => {
      const validatePassword = vi.fn(() => null);
      const onOtherValueChange = vi.fn();
      const validateOther = vi.fn(() => null);
      await render(
        <Field.Root validationMode="onChange" validate={validatePassword}>
          <PasswordField.Root>
            <PasswordField.Input
              data-testid="password"
              render={(props) => (
                <div>
                  <input {...props} />
                  <Field.Root name="other" validationMode="onChange" validate={validateOther}>
                    <Field.Label>Other</Field.Label>
                    <Input onValueChange={onOtherValueChange} />
                  </Field.Root>
                </div>
              )}
            />
          </PasswordField.Root>
        </Field.Root>,
      );

      const other = screen.getByLabelText<HTMLInputElement>('Other');
      expect(other).toHaveAttribute('name', 'other');

      fireEvent.change(other, { target: { value: 'a' } });

      expect(onOtherValueChange.mock.calls.length).toBe(1);
      expect(validateOther.mock.calls.length).toBe(1);

      fireEvent.change(screen.getByTestId('password'), { target: { value: 'a' } });

      expect(validatePassword.mock.calls.length).toBe(1);
    });

    it('keeps an explicit id when rendering a Base UI Input', async () => {
      function App(props: { id: string }) {
        return (
          <Field.Root>
            <label htmlFor={props.id}>Password</label>
            <PasswordField.Root>
              <PasswordField.Input id={props.id} render={<Input />} />
              <PasswordField.Toggle />
            </PasswordField.Root>
          </Field.Root>
        );
      }

      const { setProps } = await render(<App id="password" />);
      const input = document.querySelector('input')!;
      const toggle = screen.getByRole('button');
      expect(input.id).toBe('password');
      expect(document.querySelector('label')!.control).toBe(input);
      expect(toggle.getAttribute('aria-controls')).toBe(input.id);

      await setProps({ id: 'new-password' });

      expect(input.id).toBe('new-password');
      expect(document.querySelector('label')!.control).toBe(input);
      expect(toggle.getAttribute('aria-controls')).toBe(input.id);
    });

    it('lets a render element show Field parts next to a Base UI Input', async () => {
      const PasswordInput = React.forwardRef(function PasswordInput(
        props: Input.Props,
        ref: React.ForwardedRef<HTMLElement>,
      ) {
        return (
          <div>
            <Input ref={ref} {...props} />
            <Field.Error match data-testid="error">
              Required
            </Field.Error>
          </div>
        );
      });

      await render(
        <Field.Root>
          <PasswordField.Root>
            <PasswordField.Input render={<PasswordInput />} />
          </PasswordField.Root>
        </Field.Root>,
      );

      expect(screen.getByTestId('error')).toHaveTextContent('Required');
    });

    it("passes the Field's state to the style callbacks of a Base UI Input in a render element", async () => {
      const StyledInput = React.forwardRef(function StyledInput(
        props: Input.Props,
        ref: React.ForwardedRef<HTMLElement>,
      ) {
        return (
          <Input
            ref={ref}
            {...props}
            className={(state) => (state.valid === false ? 'invalid' : 'valid')}
          />
        );
      });

      await render(
        <Field.Root invalid>
          <PasswordField.Root>
            <PasswordField.Input render={<StyledInput />} />
          </PasswordField.Root>
        </Field.Root>,
      );

      const input = document.querySelector('input')!;
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveClass('invalid');
    });

    it('keeps a Form error when an edit is canceled while rendering a Base UI Input', async () => {
      await render(
        <Form errors={{ password: 'Incorrect password' }}>
          <Field.Root name="password">
            <PasswordField.Root>
              <PasswordField.Input
                render={<Input />}
                onValueChange={(_value, eventDetails) => eventDetails.cancel()}
              />
            </PasswordField.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      const input = document.querySelector('input')!;
      expect(screen.getByTestId('error')).toHaveTextContent('Incorrect password');

      fireEvent.change(input, { target: { value: 'a' } });

      expect(screen.getByTestId('error')).toHaveTextContent('Incorrect password');
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });
  });
});
