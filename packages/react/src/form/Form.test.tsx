import { expect, vi, describe, it, onTestFinished } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Dialog } from '@base-ui/react/dialog';
import { Form } from '@base-ui/react/form';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { Checkbox } from '@base-ui/react/checkbox';
import { CheckboxGroup } from '@base-ui/react/checkbox-group';
import { Combobox } from '@base-ui/react/combobox';
import { Field } from '@base-ui/react/field';
import { Fieldset } from '@base-ui/react/fieldset';
import { NumberField } from '@base-ui/react/number-field';
import { OTPField } from '@base-ui/react/otp-field';
import { PasswordFieldPreview as PasswordField } from '@base-ui/react/password-field';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Select } from '@base-ui/react/select';
import { Slider } from '@base-ui/react/slider';
import { Switch } from '@base-ui/react/switch';
import {
  act,
  fireEvent,
  flushMicrotasks,
  reactMajor,
  screen,
  waitFor,
  within,
} from '@mui/internal-test-utils';
import {
  clickResetButton,
  createRenderer,
  describeConformance,
  isJSDOM,
  resetForm,
} from '#test-utils';

describe('<Form />', () => {
  const { render } = createRenderer();

  describeConformance(<Form />, () => ({
    refInstanceof: window.HTMLFormElement,
    render,
  }));

  it.each([
    { name: 'valid', required: false },
    { name: 'invalid', required: true },
  ])('ignores $name submissions from a portaled dialog form', async ({ required }) => {
    const outer = vi.fn();
    const inner = vi.fn();
    const validate = vi.fn(() => null);

    const { user } = await render(
      <Form id="checkout" onFormSubmit={outer}>
        <Field.Root name="order" validate={validate}>
          <Field.Control data-testid="order" />
        </Field.Root>
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup aria-label="Address">
              <Form onFormSubmit={inner}>
                <Field.Root name="address">
                  <Field.Control required={required} data-testid="address" />
                </Field.Root>
                <button type="submit">Save</button>
              </Form>
              <button type="submit" form="checkout">
                Checkout
              </button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </Form>,
    );

    await user.click(screen.getByText('Save'));
    expect(inner).toHaveBeenCalledTimes(required ? 0 : 1);
    expect(screen.getByTestId('address').hasAttribute('aria-invalid')).toBe(required);
    expect(outer).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();

    // Only a submission of the outer form should enable revalidation on change.
    fireEvent.change(screen.getByTestId('order'), { target: { value: 'first' } });
    expect(validate).not.toHaveBeenCalled();
    await user.click(screen.getByText('Checkout'));
    expect(outer).toHaveBeenCalledExactlyOnceWith({ order: 'first' }, expect.anything());
    expect(validate).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByTestId('order'), { target: { value: 'second' } });
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('validates when a field name shadows a form method', async () => {
    const submit = vi.fn();
    const { user } = await render(
      <Form onFormSubmit={submit}>
        {['matches', 'closest', 'contains', 'form'].map((name) => (
          <Field.Root key={name} name={name}>
            <Field.Control required data-testid={name} />
          </Field.Root>
        ))}
        <button type="submit">Save</button>
      </Form>,
    );

    await user.click(screen.getByRole('button'));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByTestId('matches')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('matches')).toHaveFocus();
  });

  it.each([
    { name: 'the document', shadow: false },
    { name: 'a shadow root', shadow: true },
  ])('handles only its own deferred submissions in $name', async ({ shadow }) => {
    const host = document.createElement('div');
    document.body.append(host);
    onTestFinished(() => host.remove());
    const container = document.createElement('div');
    (shadow ? host.attachShadow({ mode: 'open' }) : host).append(container);

    const DeferredForm = React.forwardRef(function DeferredForm(
      { onSubmit, ...props }: React.ComponentProps<'form'>,
      ref: React.ForwardedRef<HTMLFormElement>,
    ) {
      return (
        <form
          {...props}
          ref={ref}
          onSubmit={async (event) => {
            event.preventDefault();
            await Promise.resolve();
            onSubmit?.(event);
          }}
        />
      );
    });
    const outer = vi.fn();
    const inner = vi.fn();
    const validate = vi.fn(() => null);
    const { user } = await render(
      <Form render={<DeferredForm />} onFormSubmit={outer}>
        <Field.Root name="order" validate={validate}>
          <Field.Control defaultValue="first" />
        </Field.Root>
        <button type="submit">Checkout</button>
        {ReactDOM.createPortal(
          <Form onFormSubmit={inner}>
            <button type="submit">Save address</button>
          </Form>,
          document.body,
        )}
      </Form>,
      { container },
    );

    await user.click(screen.getByText('Save address'));
    await flushMicrotasks();
    expect(inner).toHaveBeenCalledTimes(1);
    expect(validate).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();

    await user.click(within(container).getByText('Checkout'));
    await waitFor(() => {
      expect(outer).toHaveBeenCalledExactlyOnceWith({ order: 'first' }, expect.anything());
    });
    expect(validate).toHaveBeenCalledTimes(1);
  });

  // Browsers stop submit events that bubble through a form from its descendants.
  it.skipIf(!isJSDOM)(
    'handles a submit event dispatched on a control inside the form',
    async () => {
      const submit = vi.fn();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name="order">
            <Field.Control defaultValue="first" />
          </Field.Root>
        </Form>,
      );

      expect(fireEvent.submit(screen.getByRole('textbox'))).toBe(false);
      expect(submit).toHaveBeenCalledExactlyOnceWith({ order: 'first' }, expect.anything());
    },
  );

  it('keeps focus in a portaled dialog form when the parent form is invalid', async () => {
    const inner = vi.fn();

    const { user } = await render(
      <Form>
        <Field.Root name="order">
          <Field.Control required data-testid="order" />
        </Field.Root>
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup aria-label="Address">
              <Form onFormSubmit={inner}>
                <Field.Root name="address">
                  <Field.Control defaultValue="home" />
                </Field.Root>
                <button type="submit">Save</button>
              </Form>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </Form>,
    );

    const save = screen.getByText('Save');
    await user.click(save);
    expect(inner).toHaveBeenCalledTimes(1);
    expect(save).toHaveFocus();
    expect(screen.getByTestId('order')).not.toHaveAttribute('aria-invalid');
  });

  it.each([
    { name: 'swapped', empty: false },
    { name: 'empty', empty: true },
  ])('keeps required rows registered with $name control IDs', async ({ empty }) => {
    const submit = vi.fn();
    function Rows({ rows }: { rows: string[] }) {
      return (
        <Form onFormSubmit={submit}>
          {rows.map((row, index) => (
            <Field.Root key={row} name={row}>
              <Field.Control
                id={empty ? '' : `row-${index}`}
                defaultValue={row === 'a' ? 'one' : ''}
                required
              />
            </Field.Root>
          ))}
          <button type="submit">Save</button>
        </Form>
      );
    }

    const { setProps, user } = await render(<Rows rows={['a', 'b']} />);
    const control = screen.getAllByRole('textbox')[1];
    const save = screen.getByRole('button');
    await setProps({ rows: ['b', 'a'] });
    expect(screen.getAllByRole('textbox')[0]).toBe(control);
    expect(control).toHaveAttribute('id', empty ? '' : 'row-0');
    await user.click(save);
    expect(submit).not.toHaveBeenCalled();
    expect(control).toHaveFocus();

    await setProps({ rows: ['b'] });
    await user.click(save);
    expect(submit).not.toHaveBeenCalled();
    await user.type(control, 'two');
    await user.click(save);
    expect(submit).toHaveBeenCalledExactlyOnceWith({ b: 'two' }, expect.anything());
  });

  it('does not submit if there are errors', async () => {
    const onSubmit = vi.fn();

    const { user } = await render(
      <Form onSubmit={onSubmit}>
        <Field.Root>
          <Field.Control required />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button>Submit</button>
      </Form>,
    );

    const submit = screen.getByRole('button');

    await user.click(submit);

    expect(screen.getByTestId('error')).toBeInTheDocument();
    expect(onSubmit.mock.calls.length > 0).toBe(false);
  });

  it('blocks submit and focuses the first invalid field across custom and native validation', async () => {
    const onFormSubmit = vi.fn();
    const select = vi.spyOn(HTMLInputElement.prototype, 'select');

    try {
      const { user } = await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="custom" validate={() => 'custom error'}>
            <Field.Control data-testid="custom" />
          </Field.Root>
          <Field.Root name="native">
            <Field.Control data-testid="native" required />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      await user.click(screen.getByRole('button', { name: 'Submit' }));

      expect(onFormSubmit).not.toHaveBeenCalled();
      expect(screen.getByTestId('custom')).toHaveFocus();
      expect(select).toHaveBeenCalledTimes(1);
    } finally {
      select.mockRestore();
    }
  });

  it('keeps focusing the first invalid field after a control value changes', async () => {
    const { user } = await render(
      <Form>
        <Field.Root name="a">
          <Checkbox.Root required data-testid="a" />
        </Field.Root>
        <Field.Root name="b">
          <Checkbox.Root required data-testid="b" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const checkboxA = screen.getByTestId('a');
    const submit = screen.getByRole('button', { name: 'Submit' });

    await user.click(submit);
    expect(checkboxA).toHaveFocus();

    // Toggling the checkbox updates its field control registration.
    await user.click(checkboxA);
    await user.click(checkboxA);

    await user.click(submit);
    expect(checkboxA).toHaveFocus();
  });

  it('keeps the registration-order focus fallback stable across disconnected trees', async () => {
    const firstHost = document.createElement('div');
    const secondHost = document.createElement('div');
    const firstContainer = document.createElement('div');
    const secondContainer = document.createElement('div');
    const firstRoot = firstHost.attachShadow({ mode: 'open' });
    const secondRoot = secondHost.attachShadow({ mode: 'open' });
    firstRoot.append(firstContainer);
    secondRoot.append(secondContainer);
    document.body.append(firstHost, secondHost);

    try {
      const { unmount } = await render(
        <Form>
          {ReactDOM.createPortal(
            <Field.Root name="a">
              <Checkbox.Root required data-testid="a" />
            </Field.Root>,
            firstContainer,
          )}
          {ReactDOM.createPortal(
            <Field.Root name="b">
              <Checkbox.Root required data-testid="b" />
            </Field.Root>,
            secondContainer,
          )}
          <button type="submit">Submit</button>
        </Form>,
      );

      try {
        const checkboxA = within(firstContainer).getByTestId('a');
        const submit = screen.getByRole('button', { name: 'Submit' });
        const form = submit.closest('form');
        if (!form) {
          throw new Error('Expected submit button to be inside a form');
        }

        fireEvent.submit(form);
        expect(firstRoot.activeElement).toBe(checkboxA);

        fireEvent.click(checkboxA);
        fireEvent.click(checkboxA);
        await act(() => submit.focus());
        expect(submit).toHaveFocus();
        expect(firstRoot.activeElement).toBe(null);
        fireEvent.submit(form);

        expect(firstRoot.activeElement).toBe(checkboxA);
      } finally {
        unmount();
      }
    } finally {
      firstHost.remove();
      secondHost.remove();
    }
  });

  it('focuses the first invalid field in document order when keyed fields are reordered', async () => {
    function App() {
      const [names, setNames] = React.useState(['a', 'b']);
      return (
        <React.Fragment>
          <button type="button" onClick={() => setNames(['b', 'a'])}>
            Reorder
          </button>
          <Form>
            {names.map((name) => (
              <Field.Root key={name} name={name}>
                <Checkbox.Root required data-testid={name} />
              </Field.Root>
            ))}
            <button type="submit">Submit</button>
          </Form>
        </React.Fragment>
      );
    }

    // Strict Mode re-runs effects when a keyed subtree moves, which would re-register
    // the fields in DOM order and mask the registration/DOM order divergence.
    const { user } = await render(<App />, { strict: false });

    // Keyed reorder moves the DOM nodes without remounting, so the internal
    // registration Map keeps the original order while the DOM order flips.
    await user.click(screen.getByRole('button', { name: 'Reorder' }));

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByTestId('b')).toHaveFocus();
  });

  it('submits when a valid async validator is pending', async () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });
    const validate = vi.fn(() => new Promise<null>(() => {}));

    await render(
      <Form onSubmit={onSubmit}>
        <Field.Root validate={validate}>
          <Field.Control />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(validate).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('re-runs an onBlur cross-field validator on submit', async () => {
    const onFormSubmit = vi.fn();
    const validate = vi.fn((value: unknown, formValues: Form.Values) =>
      value !== formValues.password ? 'Passwords do not match' : null,
    );

    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="password" validationMode="onBlur">
          <Field.Control data-testid="password" />
        </Field.Root>
        <Field.Root name="confirmPassword" validationMode="onBlur" validate={validate}>
          <Field.Control data-testid="confirm" />
          <Field.Error data-testid="confirm-error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const password = screen.getByTestId('password');
    const confirm = screen.getByTestId('confirm');

    fireEvent.change(password, { target: { value: 'secret' } });
    fireEvent.change(confirm, { target: { value: 'typo' } });
    fireEvent.blur(confirm);

    expect(validate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('confirm-error')).toHaveTextContent('Passwords do not match');

    fireEvent.change(password, { target: { value: 'typo' } });
    fireEvent.blur(password);

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(validate).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('confirm-error')).toBe(null);
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
  });

  it('retires a stale async validation result on the next submit', async () => {
    const onFormSubmit = vi.fn();
    const validate = vi.fn((value: unknown) =>
      Promise.resolve(value === 'bad' ? 'async error' : null),
    );

    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="field" validationMode="onSubmit" validate={validate}>
          <Field.Control data-testid="control" defaultValue="bad" />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const control = screen.getByTestId('control');
    const submit = screen.getByRole('button', { name: 'Submit' });

    fireEvent.click(submit);

    expect(onFormSubmit).toHaveBeenCalledTimes(1);

    await flushMicrotasks();

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent('async error');
    });

    fireEvent.change(control, { target: { value: 'good' } });
    fireEvent.click(submit);

    expect(onFormSubmit).toHaveBeenCalledTimes(2);

    expect(screen.queryByTestId('error')).toBe(null);

    await flushMicrotasks();
  });

  it.each([{ validationMode: 'onBlur' as const }, { validationMode: 'onChange' as const }])(
    'blocks submission on a resolved async error in $validationMode mode',
    async ({ validationMode }) => {
      const onFormSubmit = vi.fn();
      const validate = vi.fn((value: unknown) =>
        Promise.resolve(value === 'taken' ? 'Username is taken' : null),
      );

      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="username" validationMode={validationMode} validate={validate}>
            <Field.Control data-testid="control" />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const control = screen.getByTestId('control');

      fireEvent.change(control, { target: { value: 'taken' } });
      fireEvent.blur(control);
      await flushMicrotasks();

      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Username is taken');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

      expect(onFormSubmit).not.toHaveBeenCalled();
      expect(screen.getByTestId('error')).toHaveTextContent('Username is taken');

      await flushMicrotasks();
    },
  );

  it('does not submit if an unnamed registered field control is invalid', async () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });

    const { user } = await render(
      <Form onSubmit={onSubmit}>
        <Field.Root>
          <Switch.Root required />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('error')).toBeInTheDocument();
  });

  it('clears invalid state for an unnamed registered field control on change', async () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });

    const { user } = await render(
      <Form onSubmit={onSubmit}>
        <Field.Root>
          <Switch.Root required />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const submit = screen.getByRole('button', { name: 'Submit' });
    const switchControl = screen.getByRole('switch');

    await user.click(submit);

    expect(onSubmit).not.toHaveBeenCalled();
    expect(switchControl).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('error')).toBeInTheDocument();

    await user.click(switchControl);

    expect(switchControl).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByTestId('error')).toBe(null);

    await user.click(submit);

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('keeps same-name field validity scoped on submit', async () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });

    const { user } = await render(
      <Form onSubmit={onSubmit}>
        <Field.Root name="shared">
          <Switch.Root required data-testid="first" />
          <Field.Error data-testid="first-error" />
        </Field.Root>
        <Field.Root name="shared">
          <Switch.Root required defaultChecked data-testid="second" />
          <Field.Error data-testid="second-error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('first')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('first-error')).toBeInTheDocument();
    expect(screen.getByTestId('second')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByTestId('second-error')).toBe(null);
  });

  it('removes the previous registered field id when another control takes over', async () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
    });

    const { user } = await render(
      <Form onSubmit={onSubmit}>
        <Field.Root>
          <Switch.Root required data-testid="first" />
          <Switch.Root required defaultChecked data-testid="second" />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const submit = screen.getByRole('button', { name: 'Submit' });

    await user.click(submit);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('error')).toBe(null);
    expect(screen.getByTestId('first')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByTestId('second')).not.toHaveAttribute('aria-invalid');
  });

  it('unmounted fields should be removed from the form', async () => {
    const submitSpy = vi.fn((event) => event.preventDefault());
    function App() {
      const [checked, setChecked] = React.useState(true);

      return (
        <Form onSubmit={submitSpy}>
          <Field.Root name="name">
            <Field.Control defaultValue="Alice" />
          </Field.Root>

          <input type="checkbox" checked={checked} onChange={() => setChecked(!checked)} />

          {checked && (
            <Field.Root name="email">
              <Field.Control defaultValue="" required data-testid="email" />
            </Field.Root>
          )}

          <button>Submit</button>
        </Form>
      );
    }

    const { user } = await render(<App />);

    const submit = screen.getByText('Submit');

    await user.click(submit);
    expect(submitSpy.mock.calls.length).toBe(0);
    expect(screen.getByTestId('email')).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('checkbox'));
    await user.click(submit);
    expect(submitSpy.mock.calls.length).toBe(1);
  });

  it('excludes disabled fieldset fields from validation and onFormSubmit values', async () => {
    const handleSubmit = vi.fn();

    await render(
      <Form onFormSubmit={handleSubmit}>
        <Fieldset.Root disabled>
          <Field.Root name="disabled">
            <Field.Control required data-testid="disabled" />
          </Field.Root>
        </Fieldset.Root>
        <Field.Root name="enabled">
          <Field.Control defaultValue="sent" />
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit.mock.lastCall?.[0]).toEqual({ enabled: 'sent' });
    expect(screen.getByTestId('disabled')).not.toHaveAttribute('aria-invalid');
  });

  it('clears invalid UI when a fieldset field becomes disabled', async () => {
    const handleSubmit = vi.fn();

    function App() {
      const [disabled, setDisabled] = React.useState(false);

      return (
        <Form onFormSubmit={handleSubmit}>
          <Fieldset.Root disabled={disabled}>
            <Field.Root name="disabled">
              <Field.Control required data-testid="control" />
              <Field.Error data-testid="error" />
            </Field.Root>
          </Fieldset.Root>
          <button type="button" onClick={() => setDisabled(true)}>
            Disable
          </button>
          <button type="button" onClick={() => setDisabled(false)}>
            Enable
          </button>
          <button type="submit">Submit</button>
        </Form>
      );
    }

    const { user } = await render(<App />);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(handleSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('error')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Disable' }));

    expect(screen.getByTestId('control')).toBeDisabled();
    expect(screen.getByTestId('control')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByTestId('error')).toBe(null);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit.mock.lastCall?.[0]).toEqual({});

    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('error')).toBeInTheDocument();
  });

  it('clears invalid attributes when a field control becomes disabled', async () => {
    const handleSubmit = vi.fn();

    function App() {
      const [disabled, setDisabled] = React.useState(false);

      return (
        <Form onFormSubmit={handleSubmit}>
          <Field.Root name="disabled">
            <Field.Control disabled={disabled} required data-testid="control" />
          </Field.Root>
          <button type="button" onClick={() => setDisabled(true)}>
            Disable
          </button>
          <button type="submit">Submit</button>
        </Form>
      );
    }

    const { user } = await render(<App />);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Disable' }));

    expect(screen.getByTestId('control')).toBeDisabled();
    expect(screen.getByTestId('control')).not.toHaveAttribute('aria-invalid');

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit.mock.lastCall?.[0]).toEqual({});
  });

  it('re-registers field controls when they become enabled again', async () => {
    const handleSubmit = vi.fn();

    function App() {
      const [disabled, setDisabled] = React.useState(false);

      return (
        <Form onFormSubmit={handleSubmit}>
          <Field.Root name="control">
            <Field.Control disabled={disabled} required data-testid="control" />
          </Field.Root>
          <button type="button" onClick={() => setDisabled(true)}>
            Disable
          </button>
          <button type="button" onClick={() => setDisabled(false)}>
            Enable
          </button>
          <button type="submit">Submit</button>
        </Form>
      );
    }

    const { user } = await render(<App />);
    const submit = screen.getByRole('button', { name: 'Submit' });

    await user.click(submit);

    expect(handleSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Disable' }));
    await user.click(submit);

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(handleSubmit.mock.lastCall?.[0]).toEqual({});

    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await user.click(submit);

    expect(handleSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByTestId('control'), 'sent');
    await user.click(submit);

    expect(handleSubmit).toHaveBeenCalledTimes(2);
    expect(handleSubmit.mock.lastCall?.[0]).toEqual({ control: 'sent' });
  });

  describe('prop: errors', () => {
    it('should mark <Field.Control> as invalid and populate <Field.Error>', async () => {
      await render(
        <Form errors={{ foo: 'bar' }}>
          <Field.Root name="foo">
            <Field.Control />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      expect(screen.getByTestId('error')).toHaveTextContent('bar');
      expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    });

    it('should not mark <Field.Control> as invalid if no error is provided', async () => {
      await render(
        <Form>
          <Field.Root name="foo">
            <Field.Control />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      expect(screen.queryByTestId('error')).toBe(null);
      expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    });

    it('focuses asynchronously replaced external errors and clears only the changed own property', async () => {
      function App() {
        const [errors, setErrors] = React.useState<Form.Props['errors']>();

        return (
          <Form
            errors={errors}
            onFormSubmit={() => {
              const nextErrors = Object.create(null) as Record<string, string>;
              nextErrors.first = 'First error';
              nextErrors.second = 'Second error';
              Promise.resolve().then(() => setErrors(nextErrors));
            }}
          >
            <Field.Root name="first">
              <Field.Control data-testid="first" />
              <Field.Error data-testid="first-error" />
            </Field.Root>
            <Field.Root name="second">
              <Field.Control data-testid="second" />
              <Field.Error data-testid="second-error" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>
        );
      }

      const { user } = await render(<App />);

      await user.click(screen.getByRole('button', { name: 'Submit' }));
      await waitFor(() => expect(screen.getByTestId('first')).toHaveFocus());
      expect(screen.getByTestId('first-error')).toHaveTextContent('First error');
      expect(screen.getByTestId('second-error')).toHaveTextContent('Second error');

      await user.type(screen.getByTestId('first'), 'a');

      expect(screen.queryByTestId('first-error')).toBe(null);
      expect(screen.getByTestId('second-error')).toHaveTextContent('Second error');
    });

    function App() {
      const [errors, setErrors] = React.useState<Form.Props['errors']>({});

      return (
        <Form
          errors={errors}
          onSubmit={(event) => {
            event.preventDefault();
            const formData = new FormData(event.currentTarget);
            const name = formData.get('name') as string;
            const age = formData.get('age') as string;

            setErrors({
              ...(name === '' && { name: 'Name is required' }),
              ...(age === '' && { age: 'Age is required' }),
            });
          }}
        >
          <Field.Root name="name">
            <Field.Control data-testid="name" />
            <Field.Error data-testid="name-error" />
          </Field.Root>
          <Field.Root name="age">
            <Field.Control data-testid="age" />
            <Field.Error data-testid="age-error" />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>
      );
    }

    it('focuses the first invalid field only on submit', async () => {
      const { user } = await render(<App />);

      const submit = screen.getByRole('button');
      const name = screen.getByTestId('name');
      const age = screen.getByTestId('age');

      await user.click(submit);

      expect(name).toHaveFocus();

      fireEvent.change(name, { target: { value: 'John' } });

      expect(age).not.toHaveFocus();

      await user.click(submit);

      expect(age).toHaveFocus();

      fireEvent.change(age, { target: { value: '42' } });

      await user.click(submit);

      expect(age).not.toHaveFocus();
    });

    it('does not swap focus immediately on change after two submissions', async () => {
      const { user } = await render(<App />);

      const submit = screen.getByRole('button');
      const name = screen.getByTestId('name');
      const age = screen.getByTestId('age');

      await user.click(submit);

      expect(name).toHaveFocus();

      await user.click(submit);

      fireEvent.change(name, { target: { value: 'John' } });

      expect(age).not.toHaveFocus();
    });

    it('removes errors upon change', async () => {
      await render(<App />);

      const name = screen.getByTestId('name');
      const age = screen.getByTestId('age');

      fireEvent.click(screen.getByText('Submit'));

      expect(screen.queryByTestId('name-error')).not.toBe(null);
      expect(screen.queryByTestId('age-error')).not.toBe(null);

      fireEvent.change(name, { target: { value: 'John' } });
      fireEvent.change(age, { target: { value: '42' } });
      expect(screen.queryByTestId('name-error')).toBe(null);
      expect(screen.queryByTestId('age-error')).toBe(null);
    });

    it('runs field validation on first change after Form error is set', async () => {
      const validateSpy = vi.fn((value: unknown) => {
        if (value === 'abcd') {
          return 'field error';
        }
        return null;
      });

      function Test() {
        const [errors, setErrors] = React.useState<Form.Props['errors']>({});

        return (
          <Form
            errors={errors}
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              const name = formData.get('name') as string;

              if (name === 'abcde') {
                setErrors({ name: 'submit error' });
              } else {
                setErrors({});
              }
            }}
          >
            <Field.Root name="name" validate={validateSpy}>
              <Field.Control data-testid="name" />
              <Field.Error data-testid="name-error" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>
        );
      }

      const { user } = await render(<Test />);

      const input = screen.getByTestId('name');
      await user.click(input);
      await user.keyboard('abcde');
      await user.click(screen.getByRole('button', { name: 'Submit' }));
      expect(screen.queryByTestId('name-error')).not.toBe(null);
      expect(screen.getByTestId('name-error')).toHaveTextContent('submit error');

      validateSpy.mockClear();

      await user.click(input);
      // value changes from 'abcde' to 'abcd'
      await user.keyboard('{Backspace}');
      expect(validateSpy.mock.calls.length).toBe(1);
      expect(screen.queryByTestId('name-error')).not.toBe(null);
      expect(screen.getByTestId('name-error')).toHaveTextContent('field error');
    });

    it('runs field validation on change when invalid prop is true and validationMode is onChange', async () => {
      const validateSpy = vi.fn(() => 'field error');

      function Test() {
        return (
          <Form errors={{ name: 'server error' }}>
            <Field.Root name="name" invalid validate={validateSpy} validationMode="onChange">
              <Field.Control data-testid="name" />
              <Field.Error data-testid="name-error" />
            </Field.Root>
          </Form>
        );
      }

      const { user } = await render(<Test />);

      const input = screen.getByTestId('name');
      expect(screen.getByTestId('name-error')).toHaveTextContent('server error');

      await user.click(input);
      await user.keyboard('a');

      expect(validateSpy.mock.calls.length).toBe(1);
      expect(screen.getByTestId('name-error')).toHaveTextContent('field error');
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it('does not run field validation on change for onBlur mode when invalid prop is true', async () => {
      const validateSpy = vi.fn(() => 'field error');

      function Test() {
        return (
          <Form errors={{ name: 'server error' }}>
            <Field.Root name="name" invalid validate={validateSpy} validationMode="onBlur">
              <Field.Control data-testid="name" />
              <Field.Error data-testid="name-error" />
            </Field.Root>
          </Form>
        );
      }

      const { user } = await render(<Test />);

      const input = screen.getByTestId('name');
      expect(screen.getByTestId('name-error')).toHaveTextContent('server error');

      await user.click(input);
      await user.keyboard('a');
      expect(validateSpy.mock.calls.length).toBe(0);
      expect(screen.queryByTestId('name-error')).toBe(null);

      await user.tab();
      expect(validateSpy.mock.calls.length).toBe(1);
      expect(screen.getByTestId('name-error')).toHaveTextContent('field error');
    });

    it('removes errors for every field that changes within a single commit', async () => {
      const errors = { a: 'A error', b: 'B error', c: 'C error' };

      function MultiChangeApp() {
        const [a, setA] = React.useState(false);
        const [b, setB] = React.useState(false);
        const [c, setC] = React.useState(false);

        return (
          <Form errors={errors}>
            <Field.Root name="a">
              <Switch.Root checked={a} onCheckedChange={setA} />
              <Field.Error data-testid="a-error" />
            </Field.Root>
            <Field.Root name="b">
              <Switch.Root checked={b} onCheckedChange={setB} />
              <Field.Error data-testid="b-error" />
            </Field.Root>
            <Field.Root name="c">
              <Switch.Root checked={c} onCheckedChange={setC} />
              <Field.Error data-testid="c-error" />
            </Field.Root>
            <button
              type="button"
              onClick={() => {
                setA(true);
                setB(true);
              }}
            >
              Change both
            </button>
          </Form>
        );
      }

      await render(<MultiChangeApp />);

      expect(screen.queryByTestId('a-error')).not.toBe(null);
      expect(screen.queryByTestId('b-error')).not.toBe(null);
      expect(screen.queryByTestId('c-error')).not.toBe(null);

      fireEvent.click(screen.getByText('Change both'));

      expect(screen.queryByTestId('a-error')).toBe(null);
      expect(screen.queryByTestId('b-error')).toBe(null);
      expect(screen.queryByTestId('c-error')).not.toBe(null);
    });
  });

  describe('prop: onFormSubmit', () => {
    it('runs when the form is submitted', async () => {
      const submitSpy = vi.fn((formValues, eventDetails) => ({ formValues, eventDetails }));

      function App() {
        return (
          <Form onFormSubmit={submitSpy}>
            <Field.Root name="username">
              <Field.Control defaultValue="alice132" />
            </Field.Root>
            <Field.Root name="quantity">
              <NumberField.Root defaultValue={5}>
                <NumberField.Input />
              </NumberField.Root>
            </Field.Root>
            <button type="submit">submit</button>
          </Form>
        );
      }

      await render(<App />);

      fireEvent.click(screen.getByText('submit'));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value.formValues).toEqual({
        username: 'alice132',
        quantity: 5,
      });
      expect(submitSpy.mock.results.at(-1)?.value.eventDetails.event.defaultPrevented).toBe(true);
    });

    it('does not run when the form is invalid', async () => {
      const submitSpy = vi.fn();

      function App() {
        return (
          <Form onFormSubmit={submitSpy}>
            <Field.Root name="username">
              <Field.Control defaultValue="" required />
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="submit">submit</button>
          </Form>
        );
      }
      await render(<App />);
      expect(screen.queryByTestId('error')).toBe(null);
      fireEvent.click(screen.getByText('submit'));
      expect(submitSpy.mock.calls.length).toBe(0);
      expect(screen.queryByTestId('error')).not.toBe(null);
    });
  });

  it('does not submit when invalid prop remains true even if validate returns null', async () => {
    const submitSpy = vi.fn();
    const validateSpy = vi.fn(() => null);

    const { user } = await render(
      <Form onSubmit={submitSpy}>
        <Field.Root name="name" invalid validate={validateSpy} validationMode="onChange">
          <Field.Control data-testid="name" />
          <Field.Error data-testid="name-error" />
        </Field.Root>
        <button type="submit">submit</button>
      </Form>,
    );

    const input = screen.getByTestId('name');
    await user.click(input);
    await user.keyboard('o');

    expect(validateSpy.mock.calls.length).toBe(1);

    await user.click(screen.getByText('submit'));

    expect(submitSpy.mock.calls.length).toBe(0);
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  describe('prop: noValidate', () => {
    it('should disable native validation if set to true (default)', async () => {
      await render(<Form data-testid="form" />);
      expect(screen.getByTestId('form')).toHaveAttribute('novalidate');
    });

    it('should enable native validation if set to false', async () => {
      await render(<Form noValidate={false} data-testid="form" />);
      expect(screen.getByTestId('form')).not.toHaveAttribute('novalidate');
    });
  });

  describe('prop: actionsRef', () => {
    it('validates the form when the `validate` method is called', async () => {
      function App() {
        const actionsRef = React.useRef<Form.Actions>(null);
        return (
          <div>
            <Form actionsRef={actionsRef}>
              <Field.Root name="username">
                <Field.Control defaultValue="" required />
                <Field.Error data-testid="error" />
              </Field.Root>
              <Field.Root name="quantity" validate={() => 'error'}>
                <NumberField.Root defaultValue={5}>
                  <NumberField.Input />
                </NumberField.Root>
                <Field.Error data-testid="error" />
              </Field.Root>
              <button type="submit">submit</button>
            </Form>
            <button type="button" onClick={() => actionsRef.current?.validate()}>
              validate
            </button>
          </div>
        );
      }

      const { user } = await render(<App />);

      expect(screen.queryByTestId('error')).toBe(null);

      await user.click(screen.getByText('validate'));

      await expect(screen.queryAllByTestId('error').length).toBe(2);
    });

    it('validates a field when the `validate` method is called with the field name', async () => {
      function App() {
        const actionsRef = React.useRef<Form.Actions>(null);
        return (
          <div>
            <Form actionsRef={actionsRef}>
              <Field.Root name="username">
                <Field.Control defaultValue="" required />
                <Field.Error data-testid="error" />
              </Field.Root>
              <Field.Root name="quantity" validate={() => 'number field error'}>
                <NumberField.Root defaultValue={5}>
                  <NumberField.Input />
                </NumberField.Root>
                <Field.Error data-testid="error" />
              </Field.Root>
              <button type="submit">submit</button>
            </Form>
            <button type="button" onClick={() => actionsRef.current?.validate('quantity')}>
              validate
            </button>
          </div>
        );
      }

      const { user } = await render(<App />);

      expect(screen.queryByTestId('error')).toBe(null);

      await user.click(screen.getByText('validate'));

      await expect(screen.queryByTestId('error')).toHaveTextContent('number field error');
    });

    it('targets only the current Strict Mode registration after name, id, and control replacement', async () => {
      const initialValidate = vi.fn(() => null);
      const renamedValidate = vi.fn(() => null);
      const replacementValidate = vi.fn(() => null);

      function App() {
        const actionsRef = React.useRef<Form.Actions>(null);
        const [step, setStep] = React.useState(0);
        const visible = step !== 2;
        const name = step === 0 ? 'initial' : 'current';
        let validate = initialValidate;
        if (step === 1) {
          validate = renamedValidate;
        } else if (step > 1) {
          validate = replacementValidate;
        }

        return (
          <React.Fragment>
            <Form actionsRef={actionsRef}>
              {visible && (
                <Field.Root key={step} name={name} validate={validate}>
                  <Field.Control id={`control-${step}`} />
                </Field.Root>
              )}
            </Form>
            <button type="button" onClick={() => setStep(1)}>
              Rename
            </button>
            <button type="button" onClick={() => setStep(2)}>
              Unmount
            </button>
            <button type="button" onClick={() => setStep(3)}>
              Replace
            </button>
            <button type="button" onClick={() => actionsRef.current?.validate('initial')}>
              Validate initial
            </button>
            <button type="button" onClick={() => actionsRef.current?.validate('current')}>
              Validate current
            </button>
          </React.Fragment>
        );
      }

      const { user } = await render(
        <React.StrictMode>
          <App />
        </React.StrictMode>,
      );

      await user.click(screen.getByRole('button', { name: 'Rename' }));
      await user.click(screen.getByRole('button', { name: 'Validate initial' }));
      await user.click(screen.getByRole('button', { name: 'Validate current' }));

      expect(initialValidate).not.toHaveBeenCalled();
      expect(renamedValidate).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: 'Unmount' }));
      await user.click(screen.getByRole('button', { name: 'Validate current' }));
      expect(renamedValidate).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: 'Replace' }));
      await user.click(screen.getByRole('button', { name: 'Validate current' }));

      expect(replacementValidate).toHaveBeenCalledTimes(1);
    });
  });
  describe('native reset', () => {
    it('keeps controlled values that an onReset handler restores', async () => {
      const onValueChange = vi.fn();
      function App() {
        const [text, setText] = React.useState('');
        const [checked, setChecked] = React.useState(false);
        function load() {
          setText('loaded');
          setChecked(true);
        }
        return (
          <Form data-testid="form" onReset={load}>
            <Field.Root name="text" data-testid="field">
              <Field.Control
                value={text}
                onValueChange={(value) => {
                  onValueChange(value);
                  setText(value);
                }}
              />
            </Field.Root>
            <Checkbox.Root name="check" checked={checked} onCheckedChange={setChecked} />
          </Form>
        );
      }
      await render(<App />);
      const form = screen.getByTestId<HTMLFormElement>('form');
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'edited' } });
      onValueChange.mockClear();

      await resetForm();

      expect(Object.fromEntries(new FormData(form))).toEqual({ text: 'loaded', check: 'on' });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByTestId('field')).not.toHaveAttribute('data-dirty');
    });

    it('does not change the initial errors object', async () => {
      const errors = Object.freeze({ field: 'error' });
      await render(
        <Form data-testid="form" errors={errors}>
          <Field.Root name="field">
            <Field.Control />
          </Field.Root>
        </Form>,
      );
      expect(screen.getByRole('textbox')).toHaveAttribute('data-invalid');

      await resetForm();

      expect(screen.getByRole('textbox')).not.toHaveAttribute('data-invalid');
      expect(errors).toEqual({ field: 'error' });
    });

    it('keeps the error of a control that cancels its reset', async () => {
      const onFormSubmit = vi.fn();
      const serverErrors = { kept: 'error', cleared: 'error' };
      function App() {
        const [errors, setErrors] = React.useState<Form.Props['errors']>();
        return (
          <Form data-testid="form" errors={errors} onFormSubmit={onFormSubmit}>
            <Field.Root name="kept">
              <Checkbox.Root
                onCheckedChange={(checked, details) => {
                  if (details.reason === 'form-reset') {
                    details.cancel();
                  }
                }}
              />
            </Field.Root>
            <Field.Root name="cleared">
              <Field.Control />
            </Field.Root>
            <button type="button" onClick={() => setErrors(serverErrors)}>
              Reject
            </button>
            <button type="submit">Submit</button>
          </Form>
        );
      }
      await render(<App />);
      const checkbox = screen.getByRole('checkbox');
      const input = screen.getByRole('textbox');
      fireEvent.click(checkbox);
      fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
      expect(checkbox).toHaveAttribute('data-invalid');
      expect(input).toHaveAttribute('data-invalid');

      await resetForm();

      expect(checkbox).toHaveAttribute('aria-checked', 'true');
      expect(checkbox).toHaveAttribute('data-invalid');
      expect(input).not.toHaveAttribute('data-invalid');
      // The app's object isn't changed.
      expect(serverErrors).toEqual({ kept: 'error', cleared: 'error' });

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(onFormSubmit).not.toHaveBeenCalled();
    });

    it('keeps the error of a control of another form', async () => {
      await render(
        <React.Fragment>
          <Form data-testid="form" errors={{ own: 'error', other: 'error' }}>
            <Field.Root name="own">
              <Field.Control data-testid="own" />
            </Field.Root>
            <Field.Root name="other">
              <Field.Control data-testid="other" form="other-form" />
            </Field.Root>
          </Form>
          <form id="other-form" />
        </React.Fragment>,
      );
      expect(screen.getByTestId('own')).toHaveAttribute('data-invalid');

      await resetForm();

      expect(screen.getByTestId('own')).not.toHaveAttribute('data-invalid');
      expect(screen.getByTestId('other')).toHaveAttribute('data-invalid');
    });

    it('submits and validates the restored values right after a reset', async () => {
      const handleSubmit = vi.fn();
      function App() {
        return (
          <Form data-testid="form" onFormSubmit={(values) => handleSubmit(values)}>
            <Field.Root name="check">
              <Checkbox.Root />
            </Field.Root>
            <Field.Root name="quantity">
              <NumberField.Root defaultValue={1}>
                <NumberField.Input />
                <NumberField.Increment />
              </NumberField.Root>
            </Field.Root>
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.form!.reset();
                event.currentTarget.form!.requestSubmit();
              }}
            >
              Reset and apply
            </button>
          </Form>
        );
      }
      const { user } = await render(<App />);
      await user.click(screen.getByRole('checkbox'));
      await user.click(screen.getByRole('button', { name: 'Increase' }));
      expect(screen.getByRole('textbox')).toHaveValue('2');

      await user.click(screen.getByRole('button', { name: 'Reset and apply' }));

      expect(handleSubmit.mock.calls).toEqual([[{ check: false, quantity: 1 }]]);
    });

    it('can be submitted from an effect after a reset', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const handleSubmit = vi.fn();
      function App() {
        const formRef = React.useRef<HTMLFormElement>(null);
        const [resetCount, setResetCount] = React.useState(0);
        React.useEffect(() => {
          if (resetCount > 0) {
            formRef.current!.requestSubmit();
          }
        }, [resetCount]);
        return (
          <Form
            ref={formRef}
            data-testid="form"
            onReset={() => setResetCount((count) => count + 1)}
            onFormSubmit={(values) => handleSubmit(values)}
          >
            <Field.Root name="check">
              <Checkbox.Root />
            </Field.Root>
          </Form>
        );
      }
      await render(<App />);
      fireEvent.click(screen.getByRole('checkbox'));

      await resetForm();

      expect(handleSubmit.mock.calls).toEqual([[{ check: false }]]);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('exposes the restored values to FormData when the reset is flushed', async () => {
      const values: unknown[] = [];
      const { user } = await render(
        <form data-testid="form">
          <NumberField.Root name="quantity" defaultValue={1}>
            <NumberField.Input />
            <NumberField.Increment />
          </NumberField.Root>
          <button
            type="button"
            onClick={(event) => {
              const form = event.currentTarget.form!;
              ReactDOM.flushSync(() => form.reset());
              values.push(new FormData(form).get('quantity'));
            }}
          >
            Read
          </button>
        </form>,
      );
      await user.click(screen.getByRole('button', { name: 'Increase' }));
      const form = screen.getByTestId<HTMLFormElement>('form');
      expect(new FormData(form).get('quantity')).toBe('2');

      await user.click(screen.getByRole('button', { name: 'Read' }));

      expect(values).toEqual(['1']);
    });

    it.each([
      { name: 'a submission', validate: (form: HTMLFormElement) => form.requestSubmit() },
      {
        name: 'an imperative validation',
        validate: (_: HTMLFormElement, actions: Form.Actions) => actions.validate(),
      },
    ])('shows the errors of $name right after a reset', async ({ validate }) => {
      const actionsRef = React.createRef<Form.Actions>();
      await render(
        <Form
          data-testid="form"
          actionsRef={actionsRef}
          onSubmit={(event) => event.preventDefault()}
        >
          <Field.Root name="text" data-testid="field">
            <Field.Control required />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );
      const form = screen.getByTestId<HTMLFormElement>('form');
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'x' } });
      expect(screen.queryByTestId('error')).toBe(null);

      await act(async () => {
        form.reset();
        validate(form, actionsRef.current!);
      });

      expect(screen.getByTestId('field')).toHaveAttribute('data-invalid');
      expect(screen.getByTestId('error')).toBeInTheDocument();
    });

    it('stops revalidating after a reset that every control canceled', async () => {
      await render(
        <Form data-testid="form" onSubmit={(event) => event.preventDefault()}>
          <Field.Root name="check" validate={(value) => (value ? 'error' : null)}>
            <Checkbox.Root
              onCheckedChange={(_, details) => {
                if (details.reason === 'form-reset') {
                  details.cancel();
                }
              }}
            />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );
      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      fireEvent.click(checkbox);
      expect(checkbox).toHaveAttribute('data-invalid');
      await resetForm();
      expect(checkbox).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(checkbox);
      expect(checkbox).not.toHaveAttribute('data-invalid');

      fireEvent.click(checkbox);

      expect(checkbox).not.toHaveAttribute('data-invalid');
    });

    it('does not validate a field mounted after a reset until the next submission', async () => {
      function App({ business }: { business: boolean }) {
        return (
          <Form data-testid="form">
            <Field.Root name="email">
              <Field.Control required data-testid="email" />
            </Field.Root>
            {business && (
              <Field.Root name="vat" validate={() => 'error'}>
                <Field.Control data-testid="vat" />
              </Field.Root>
            )}
            <button type="submit">Submit</button>
          </Form>
        );
      }
      const { setProps } = await render(<App business={false} />);
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(screen.getByTestId('email')).toHaveAttribute('data-invalid');
      await resetForm();
      await setProps({ business: true });
      const vat = screen.getByTestId('vat');

      fireEvent.change(vat, { target: { value: '1' } });
      await flushMicrotasks();
      expect(vat).not.toHaveAttribute('data-invalid');

      fireEvent.change(screen.getByTestId('email'), { target: { value: 'a' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(vat).toHaveAttribute('data-invalid');
    });

    // React resets the form itself once a function action settles.
    describe.skipIf(reactMajor < 19)('form actions', () => {
      it.each([{ refs: 'inline' }, { refs: 'stable' }])(
        'resets controls with $refs callback refs when the action settles',
        async ({ refs }) => {
          const stableRef = () => {};
          function App() {
            const [, action] = React.useActionState(async () => ({}), {});
            const ref = refs === 'inline' ? () => {} : stableRef;
            return (
              <Form data-testid="form" action={action}>
                <Field.Root name="text" data-testid="field">
                  <Field.Control ref={ref} data-testid="text" />
                </Field.Root>
                <Checkbox.Root name="check" inputRef={ref} />
                <NumberField.Root name="quantity" defaultValue={1} inputRef={ref}>
                  <NumberField.Input />
                  <NumberField.Increment />
                </NumberField.Root>
                <button type="submit">Submit</button>
              </Form>
            );
          }
          await render(<App />);
          const form = screen.getByTestId<HTMLFormElement>('form');
          const values = () => Object.fromEntries(new FormData(form));
          fireEvent.change(screen.getByTestId('text'), { target: { value: 'x' } });
          fireEvent.click(screen.getByRole('checkbox'));
          fireEvent.click(screen.getByRole('button', { name: 'Increase' }));
          expect(values()).toEqual({ text: 'x', check: 'on', quantity: '2' });
          expect(screen.getByTestId('field')).toHaveAttribute('data-dirty');

          fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

          await waitFor(() => expect(values()).toEqual({ text: '', quantity: '1' }));
          expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'false');
          expect(screen.getByTestId('field')).not.toHaveAttribute('data-dirty');
        },
      );

      it.each([{ refs: 'inline' }, { refs: 'stable' }])(
        'stops revalidating on change after an action with a form that has $refs callback refs',
        async ({ refs }) => {
          const stableRef = () => {};
          const handleReset = vi.fn();
          function App() {
            const [, action] = React.useActionState(async () => ({}), {});
            return (
              <Form
                ref={refs === 'inline' ? () => {} : stableRef}
                action={action}
                onReset={handleReset}
              >
                <Field.Root validate={(value) => (value === 'bad' ? 'error' : null)}>
                  <Field.Control />
                </Field.Root>
                <button type="submit">Submit</button>
              </Form>
            );
          }
          await render(<App />);
          fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
          await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(1));
          await flushMicrotasks();

          const input = screen.getByRole('textbox');
          fireEvent.change(input, { target: { value: 'bad' } });

          expect(input).not.toHaveAttribute('data-invalid');
        },
      );

      it('restores the defaults an action returned', async () => {
        // Changing a default warns, but the browser restores the current one too.
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const handleReset = vi.fn();
        function App() {
          const [saved, action] = React.useActionState(
            async (_: unknown, data: FormData) => ({
              check: data.has('check'),
              quantity: Number(data.get('quantity')),
            }),
            { check: false, quantity: 1 },
          );
          return (
            <Form data-testid="form" action={action} onReset={handleReset}>
              <Checkbox.Root name="check" defaultChecked={saved.check} />
              <NumberField.Root name="quantity" defaultValue={saved.quantity}>
                <NumberField.Input />
                <NumberField.Increment />
              </NumberField.Root>
              <button type="submit">Submit</button>
            </Form>
          );
        }
        await render(<App />);
        const form = screen.getByTestId<HTMLFormElement>('form');
        const values = () => Object.fromEntries(new FormData(form));
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', { name: 'Increase' }));

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
        await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(1));
        await flushMicrotasks();

        expect(values()).toEqual({ check: 'on', quantity: '2' });
        expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
        expect(errorSpy).toHaveBeenCalled();
      });

      function ActionForm(props: {
        onReset?: React.FormEventHandler | undefined;
        gate?: Promise<void> | undefined;
        useFormAction?: boolean | undefined;
      }) {
        const [errors, setErrors] = React.useState<Form.Props['errors']>();
        async function action() {
          await props.gate;
          setErrors({ field: 'server error' });
        }
        return (
          <Form
            data-testid="form"
            errors={errors}
            onReset={props.onReset}
            action={props.useFormAction ? undefined : action}
          >
            <Field.Root name="field">
              <Field.Control />
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="submit" formAction={props.useFormAction ? action : undefined}>
              Submit
            </button>
          </Form>
        );
      }

      it('keeps errors set by the action of a submit button', async () => {
        const handleReset = vi.fn();
        await render(<ActionForm useFormAction onReset={handleReset} />);

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
        await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(1));
        await flushMicrotasks();

        expect(screen.getByTestId('error')).toHaveTextContent('server error');
      });

      it('keeps the errors of an action when the user resets while it is pending', async () => {
        const handleReset = vi.fn();
        let settle = () => {};
        const gate = new Promise<void>((resolve) => {
          settle = resolve;
        });
        await render(<ActionForm gate={gate} onReset={handleReset} />);

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
        await flushMicrotasks();
        await resetForm();
        expect(handleReset).toHaveBeenCalledTimes(1);

        await act(async () => settle());
        await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(2));
        await flushMicrotasks();

        expect(screen.getByTestId('error')).toHaveTextContent('server error');
      });

      it('clears errors on a manual reset after the automatic one was prevented', async () => {
        const handleReset = vi.fn((event: React.FormEvent) => {
          if (handleReset.mock.calls.length === 1) {
            event.preventDefault();
          }
        });
        await render(<ActionForm onReset={handleReset} />);

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
        await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(1));
        await flushMicrotasks();
        expect(screen.getByTestId('error')).toHaveTextContent('server error');

        await resetForm();

        expect(screen.queryByTestId('error')).toBe(null);
      });

      const controls = [
        { name: 'an unchanged input', control: <Field.Control defaultValue="admin" /> },
        {
          name: 'a changed checkbox',
          control: <Checkbox.Root />,
          change: () => fireEvent.click(screen.getByRole('checkbox')),
        },
        {
          name: 'a changed number field',
          control: (
            <NumberField.Root defaultValue={1}>
              <NumberField.Input />
              <NumberField.Increment />
            </NumberField.Root>
          ),
          change: () => fireEvent.click(screen.getByRole('button', { name: 'Increase' })),
        },
      ];

      it.each(controls)(
        'keeps errors returned through useActionState with $name',
        async ({ control, change }) => {
          const handleReset = vi.fn();
          function App() {
            const [errors, action] = React.useActionState<Form.Props['errors'], FormData>(
              async () => ({ field: 'server error' }),
              undefined,
            );
            return (
              <Form errors={errors} action={action} onReset={handleReset}>
                <Field.Root name="field">
                  {control}
                  <Field.Error data-testid="error" />
                </Field.Root>
                <button type="submit">Submit</button>
              </Form>
            );
          }
          await render(<App />);

          // A field with a server error has to change before it can be submitted again.
          for (let submissions = 1; submissions <= (change ? 2 : 1); submissions += 1) {
            change?.();
            fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
            // eslint-disable-next-line no-await-in-loop
            await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(submissions));
            // eslint-disable-next-line no-await-in-loop
            await flushMicrotasks();
            expect(screen.getByTestId('error')).toHaveTextContent('server error');
          }
        },
      );

      it('keeps errors set after awaiting in an action, until the user resets', async () => {
        const handleReset = vi.fn();
        function App() {
          const [errors, setErrors] = React.useState<Form.Props['errors']>();
          return (
            <Form
              data-testid="form"
              errors={errors}
              onReset={handleReset}
              action={async () => {
                await Promise.resolve();
                setErrors({ a: 'server error', b: 'server error' });
              }}
            >
              <Field.Root name="a">
                <Field.Control />
                <Field.Error data-testid="error" />
              </Field.Root>
              <Field.Root name="b">
                <Field.Control />
                <Field.Error data-testid="error" />
              </Field.Root>
              <button type="submit">Submit</button>
            </Form>
          );
        }
        await render(<App />);

        fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
        await waitFor(() => expect(handleReset).toHaveBeenCalledTimes(1));
        await flushMicrotasks();
        expect(screen.getAllByTestId('error')).toHaveLength(2);

        await resetForm();
        expect(screen.queryByTestId('error')).toBe(null);
      });
    });

    it.skipIf(isJSDOM)('clears the errors of every field in one update', async () => {
      const names = ['a', 'b', 'c', 'd', 'e', 'f'];
      let renders = 0;
      const Input = React.forwardRef(function Input(
        props: React.ComponentPropsWithoutRef<'input'>,
        ref: React.ForwardedRef<HTMLInputElement>,
      ) {
        renders += 1;
        return <input {...props} ref={ref} />;
      });
      await render(
        <Form errors={Object.fromEntries(names.map((name) => [name, 'error']))}>
          {names.map((name) => (
            <Field.Root key={name} name={name}>
              <Field.Control render={(props) => <Input {...props} />} />
            </Field.Root>
          ))}
          <button type="reset">Reset</button>
        </Form>,
        { strict: false },
      );
      const inputs = screen.getAllByRole('textbox');
      expect(inputs[5]).toHaveAttribute('aria-invalid', 'true');
      renders = 0;

      await clickResetButton();

      await waitFor(() => expect(inputs[5]).not.toHaveAttribute('aria-invalid'));
      // Clearing them one by one renders every input once per field.
      expect(renders).toBeLessThan(names.length * names.length);
    });

    it('does not validate the restored value after submitting with Enter', async () => {
      const validate = vi.fn((value: unknown) => (value === '' ? 'error' : null));
      const { user } = await render(
        <Form
          data-testid="form"
          onSubmit={(event) => {
            event.preventDefault();
            event.currentTarget.reset();
          }}
        >
          <Field.Root validate={validate}>
            <Field.Control />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      await user.type(input, 'a{Enter}');
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
      });

      expect(input.value).toBe('');
      expect(validate.mock.calls.map(([value]) => value)).toEqual(['a']);
      expect(input).not.toHaveAttribute('data-invalid');
    });

    it('keeps revalidating on change after a control of another form is reset', async () => {
      await render(
        <React.Fragment>
          <Form errors={{ other: 'error' }}>
            <Field.Root validate={(value) => (value === 'bad' ? 'error' : null)}>
              <Field.Control data-testid="own" />
            </Field.Root>
            <Field.Root name="other">
              <Field.Control data-testid="other" form="other-form" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>
          <form id="other-form" data-testid="form" />
        </React.Fragment>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      const own = screen.getByTestId('own');
      expect(screen.getByTestId('other')).toHaveAttribute('data-invalid');

      await resetForm();
      expect(screen.getByTestId('other')).not.toHaveAttribute('data-invalid');
      expect(own).not.toHaveAttribute('data-invalid');
      fireEvent.change(own, { target: { value: 'bad' } });

      expect(own).toHaveAttribute('data-invalid');
    });

    it('keeps revalidating on change after an ancestor cancels the reset', async () => {
      await render(
        <div onReset={(event) => event.preventDefault()}>
          <Form data-testid="form">
            <Field.Root validate={(value) => (value === 'ok' ? null : 'error')}>
              <Field.Control defaultValue="ok" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>
        </div>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      fireEvent.change(input, { target: { value: 'bad' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(input).toHaveAttribute('data-invalid');

      await resetForm();
      fireEvent.change(input, { target: { value: 'ok' } });
      expect(input).not.toHaveAttribute('data-invalid');

      fireEvent.change(input, { target: { value: 'still bad' } });
      expect(input).toHaveAttribute('data-invalid');
    });

    it('stops revalidating on change after a submitted form is reset', async () => {
      await render(
        <Form data-testid="form">
          <Field.Root validate={() => 'error'}>
            <Field.Control defaultValue="a" />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(input).toHaveAttribute('data-invalid');

      await resetForm();
      expect(input).not.toHaveAttribute('data-invalid');

      fireEvent.change(input, { target: { value: 'b' } });
      expect(input).not.toHaveAttribute('data-invalid');
    });

    it('keeps revalidating on change after a prevented reset', async () => {
      await render(
        <Form data-testid="form" onReset={(event) => event.preventDefault()}>
          <Field.Root validate={(value) => (value === 'ok' ? null : 'error')}>
            <Field.Control defaultValue="ok" />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      fireEvent.change(input, { target: { value: 'bad' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
      expect(input).toHaveAttribute('data-invalid');

      await resetForm();
      fireEvent.change(input, { target: { value: 'ok' } });
      expect(input).not.toHaveAttribute('data-invalid');

      fireEvent.change(input, { target: { value: 'still bad' } });
      expect(input).toHaveAttribute('data-invalid');
    });

    interface ControlProps {
      value?: any;
      defaultValue?: any;
      onValueChange?: ((value: any) => void) | undefined;
    }

    type User = Awaited<ReturnType<typeof render>>['user'];

    const textbox = () => screen.getByRole<HTMLInputElement>('textbox');
    const checkedLabels = (role: string) =>
      screen
        .getAllByRole(role)
        .filter((element) => element.getAttribute('aria-checked') === 'true')
        .map((element) => element.getAttribute('aria-label'))
        .join();

    const controls = [
      {
        name: 'Field.Control',
        initial: 'a',
        control: (props: ControlProps) => <Field.Control {...props} />,
        change: (user: User) => user.type(textbox(), 'b'),
        displayed: () => textbox().value,
        values: [['a'], ['ab']],
      },
      {
        name: 'PasswordField',
        initial: 'a',
        control: (props: ControlProps) => (
          <PasswordField.Root>
            <PasswordField.Input data-testid="password" {...props} />
          </PasswordField.Root>
        ),
        change: (user: User) => user.type(screen.getByTestId('password'), 'b'),
        displayed: () => screen.getByTestId<HTMLInputElement>('password').value,
        values: [['a'], ['ab']],
      },
      {
        name: 'Checkbox',
        initial: false,
        control: ({ value, defaultValue, onValueChange }: ControlProps) => (
          <Checkbox.Root
            checked={value}
            defaultChecked={defaultValue}
            onCheckedChange={onValueChange}
          />
        ),
        change: (user: User) => user.click(screen.getByRole('checkbox')),
        displayed: () => screen.getByRole('checkbox').getAttribute('aria-checked'),
        values: [[], ['on']],
      },
      {
        name: 'Switch',
        initial: true,
        control: ({ value, defaultValue, onValueChange }: ControlProps) => (
          <Switch.Root
            checked={value}
            defaultChecked={defaultValue}
            onCheckedChange={onValueChange}
          />
        ),
        change: (user: User) => user.click(screen.getByRole('switch')),
        displayed: () => screen.getByRole('switch').getAttribute('aria-checked'),
        values: [['on'], []],
      },
      {
        name: 'CheckboxGroup',
        initial: ['a'],
        control: (props: ControlProps) => (
          <CheckboxGroup {...props}>
            <Checkbox.Root value="a" aria-label="a" />
            <Checkbox.Root value="b" aria-label="b" />
          </CheckboxGroup>
        ),
        change: (user: User) => user.click(screen.getByRole('checkbox', { name: 'b' })),
        displayed: () => checkedLabels('checkbox'),
        values: [['a'], ['a', 'b']],
      },
      {
        name: 'RadioGroup',
        initial: 'a',
        control: (props: ControlProps) => (
          <RadioGroup {...props}>
            <Radio.Root value="a" aria-label="a" />
            <Radio.Root value="b" aria-label="b" />
          </RadioGroup>
        ),
        change: (user: User) => user.click(screen.getByRole('radio', { name: 'b' })),
        displayed: () => checkedLabels('radio'),
        values: [['a'], ['b']],
      },
      {
        name: 'NumberField',
        initial: 1,
        control: (props: ControlProps) => (
          <NumberField.Root {...props}>
            <NumberField.Input />
            <NumberField.Increment aria-label="Increase" />
          </NumberField.Root>
        ),
        change: (user: User) => user.click(screen.getByRole('button', { name: 'Increase' })),
        displayed: () => textbox().value,
        values: [['1'], ['2']],
      },
      {
        name: 'Slider',
        initial: 10,
        control: (props: ControlProps) => (
          <Slider.Root {...props}>
            <Slider.Control>
              <Slider.Thumb />
            </Slider.Control>
          </Slider.Root>
        ),
        change: async (user: User) => {
          await act(async () => screen.getByRole('slider').focus());
          await user.keyboard('{ArrowRight}');
        },
        displayed: () => screen.getByRole('slider').getAttribute('aria-valuenow'),
        values: [['10'], ['11']],
      },
      {
        name: 'Select',
        initial: 'a',
        control: (props: ControlProps) => (
          <Select.Root {...props}>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        ),
        change: async (user: User) => {
          await user.click(screen.getByTestId('trigger'));
          await user.click(await screen.findByRole('option', { name: 'b' }));
        },
        displayed: () => screen.getByTestId('trigger').textContent,
        values: [['a'], ['b']],
      },
      {
        name: 'Combobox',
        initial: 'a',
        control: (props: ControlProps) => (
          <Combobox.Root items={['a', 'b']} {...props}>
            <Combobox.Input data-testid="input" />
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.List>
                    {(item: string) => (
                      <Combobox.Item key={item} value={item}>
                        {item}
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        ),
        change: async (user: User) => {
          await user.click(screen.getByTestId('input'));
          await user.click(await screen.findByRole('option', { name: 'b' }));
        },
        displayed: () => screen.getByTestId<HTMLInputElement>('input').value,
        values: [['a'], ['b']],
      },
      {
        name: 'Autocomplete',
        initial: 'a',
        control: (props: ControlProps) => (
          <Autocomplete.Root {...props}>
            <Autocomplete.Input data-testid="input" />
          </Autocomplete.Root>
        ),
        change: (user: User) => user.type(screen.getByTestId('input'), 'b'),
        displayed: () => screen.getByTestId<HTMLInputElement>('input').value,
        values: [['a'], ['ab']],
      },
      {
        name: 'OTPField',
        initial: '12',
        control: (props: ControlProps) => (
          <OTPField.Root length={3} {...props}>
            <OTPField.Input />
            <OTPField.Input />
            <OTPField.Input />
          </OTPField.Root>
        ),
        change: (user: User) => user.type(screen.getAllByRole('textbox')[2], '3'),
        displayed: () =>
          screen
            .getAllByRole<HTMLInputElement>('textbox')
            .map((input) => input.value)
            .join(''),
        values: [['12'], ['123']],
      },
    ];

    const cases = controls.flatMap((row) =>
      [false, true].flatMap((controlled) =>
        (isJSDOM ? [false] : [false, true]).map((button) => ({
          ...row,
          controlled,
          button,
          title: `${controlled ? 'controlled' : 'uncontrolled'} ${row.name} after ${
            button ? 'a reset button click' : 'form.reset()'
          }`,
        })),
      ),
    );

    it.each(cases)(
      'resets the value of $title only when uncontrolled, and its Field state',
      async ({ initial, control, change, displayed, values, controlled, button }) => {
        const onValueChange = vi.fn();
        function App() {
          const [value, setValue] = React.useState(initial);
          return (
            <Form data-testid="form">
              <Field.Root name="field" data-testid="field">
                {control(
                  controlled
                    ? {
                        value,
                        onValueChange(nextValue) {
                          onValueChange();
                          setValue(nextValue);
                        },
                      }
                    : { defaultValue: initial, onValueChange },
                )}
              </Field.Root>
              <button type="reset">Reset</button>
            </Form>
          );
        }

        const { user } = await render(<App />);
        const form = screen.getByTestId<HTMLFormElement>('form');
        const field = screen.getByTestId('field');
        const initialDisplay = displayed();
        const initiallyFilled = field.hasAttribute('data-filled');

        await change(user);

        expect(displayed()).not.toBe(initialDisplay);
        expect(new FormData(form).getAll('field')).toEqual(values[1]);
        expect(field).toHaveAttribute('data-dirty');

        const changedDisplay = displayed();
        const changedFilled = field.hasAttribute('data-filled');
        onValueChange.mockClear();

        await (button ? clickResetButton() : resetForm());
        await waitFor(() => expect(field).not.toHaveAttribute('data-dirty'));

        expect(onValueChange).toHaveBeenCalledTimes(controlled ? 0 : 1);
        expect(displayed()).toBe(controlled ? changedDisplay : initialDisplay);
        expect(new FormData(form).getAll('field')).toEqual(values[controlled ? 1 : 0]);
        expect(field.hasAttribute('data-filled')).toBe(
          controlled ? changedFilled : initiallyFilled,
        );
      },
    );
  });
});
