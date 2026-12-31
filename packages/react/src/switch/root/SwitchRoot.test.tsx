import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { Switch } from '@base-ui/react/switch';
import {
  clickResetButton,
  createFormDataSpy,
  createRenderer,
  describeConformance,
  hiddenInputSizeTests,
  isJSDOM,
  resetForm,
} from '#test-utils';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';

describe('<Switch.Root />', () => {
  const { render } = createRenderer();

  describeConformance(<Switch.Root />, () => ({
    refInstanceof: window.HTMLSpanElement,
    testRenderPropWith: 'span',
    button: true,
    render,
  }));

  hiddenInputSizeTests({
    render,
    createComponent: (props) => <Switch.Root {...props} />,
  });

  describe('interactions', () => {
    it('tolerates imperative interaction in its ref callback before the hidden input mounts', async () => {
      await render(
        <Switch.Root
          ref={(element) => {
            if (element) {
              element.focus();
              element.blur();
              element.click();
            }
          }}
        />,
      );

      expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    });

    it('should change its state when clicked', async () => {
      await render(<Switch.Root />);
      const switchElement = screen.getByRole('switch');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      await act(async () => {
        switchElement.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'true');
    });

    it('should update its state when changed from outside', async () => {
      function Test() {
        const [checked, setChecked] = React.useState(false);
        return (
          <div>
            <button onClick={() => setChecked((c) => !c)}>Toggle</button>
            <Switch.Root checked={checked} />;
          </div>
        );
      }

      await render(<Test />);
      const switchElement = screen.getByRole('switch');
      const button = screen.getByText('Toggle');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
      await act(async () => {
        button.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'true');

      await act(async () => {
        button.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
    });

    it('should update its state if the underlying input is toggled', async () => {
      await render(<Switch.Root />);
      const switchElement = screen.getByRole('switch');
      const internalInput = screen.getByRole('checkbox', { hidden: true });

      await act(async () => {
        internalInput.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'true');
    });

    it('ignores a hidden input click canceled before React handles it', async () => {
      const handleCheckedChange = vi.fn();
      await render(<Switch.Root onCheckedChange={handleCheckedChange} />);

      const switchElement = screen.getByRole('switch');
      const input = screen.getByRole('checkbox', { hidden: true });
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      event.preventDefault();

      fireEvent(input, event);

      expect(handleCheckedChange).not.toHaveBeenCalled();
      expect(switchElement).toHaveAttribute('aria-checked', 'false');
    });

    it.each([{ key: 'Enter' }, { key: 'Space' }])(
      'can be activated with $key key',
      async ({ key }) => {
        const { user } = await render(<Switch.Root />);

        const switchEl = screen.getByRole('switch');
        expect(switchEl).toHaveAttribute('aria-checked', 'false');

        await user.keyboard('[Tab]');
        expect(switchEl).toHaveFocus();

        await user.keyboard(`[${key}]`);
        expect(switchEl).toHaveAttribute('aria-checked', 'true');
      },
    );
  });

  describe('extra props', () => {
    it('should override the built-in attributes', async () => {
      await render(<Switch.Root role="checkbox" data-testid="switch" />);
      expect(screen.getByTestId('switch')).toHaveAttribute('role', 'checkbox');
    });

    it('sets `aria-labelledby` from a sibling label associated with the hidden input', async () => {
      await render(
        <div>
          <label htmlFor="switch-input">Label</label>
          <Switch.Root id="switch-input" />
        </div>,
      );

      const label = screen.getByText('Label');
      expect(label.id).not.toBe('');
      expect(screen.getByRole('switch')).toHaveAttribute('aria-labelledby', label.id);
    });

    // WebKit keeps returning the old `input.labels` after the input's `id` changes.
    it.skipIf(platform.engine.webkit)(
      'updates fallback `aria-labelledby` when the hidden input id changes',
      async () => {
        function TestCase() {
          const [id, setId] = React.useState('switch-input-a');

          return (
            <React.Fragment>
              <label htmlFor="switch-input-a">Label A</label>
              <label htmlFor="switch-input-b">Label B</label>
              <Switch.Root id={id} />
              <button type="button" onClick={() => setId('switch-input-b')}>
                Toggle
              </button>
            </React.Fragment>
          );
        }

        await render(<TestCase />);

        const switchEl = screen.getByRole('switch');
        const labelA = screen.getByText('Label A');

        expect(labelA.id).not.toBe('');
        expect(switchEl).toHaveAttribute('aria-labelledby', labelA.id);

        fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

        const labelB = screen.getByText('Label B');

        await waitFor(() => {
          expect(switchEl).toHaveAttribute('aria-labelledby', labelB.id);
        });
        expect(labelB.id).not.toBe('');
        expect(labelB.id).not.toBe(labelA.id);
      },
    );

    it('prefers `aria-label` over an associated label', async () => {
      await render(
        <React.Fragment>
          <label>
            <Switch.Root aria-label="Wi-Fi" />
            Wi-Fi
          </label>
          <Field.Root>
            <Field.Label>
              <Switch.Root aria-label="Bluetooth" />
              Bluetooth
            </Field.Label>
          </Field.Root>
        </React.Fragment>,
      );

      const [nativeLabelled, fieldLabelled] = screen.getAllByRole('switch');
      expect(nativeLabelled).not.toHaveAttribute('aria-labelledby');
      expect(nativeLabelled).toHaveAccessibleName('Wi-Fi');
      expect(fieldLabelled).not.toHaveAttribute('aria-labelledby');
      expect(fieldLabelled).toHaveAccessibleName('Bluetooth');
    });

    it("prefers a render element's `aria-label` over an associated label", async () => {
      await render(
        <React.Fragment>
          <label>
            <Switch.Root render={<span aria-label="Wi-Fi" />} />
            Wi-Fi
          </label>
          <Field.Root>
            <Field.Label>
              <Switch.Root render={<span aria-label="Bluetooth" />} />
              Bluetooth
            </Field.Label>
          </Field.Root>
        </React.Fragment>,
      );

      const [nativeLabelled, fieldLabelled] = screen.getAllByRole('switch');
      expect(nativeLabelled).not.toHaveAttribute('aria-labelledby');
      expect(nativeLabelled).toHaveAccessibleName('Wi-Fi');
      expect(fieldLabelled).not.toHaveAttribute('aria-labelledby');
      expect(fieldLabelled).toHaveAccessibleName('Bluetooth');
    });
  });

  describe('prop: onCheckedChange', () => {
    it('should call onCheckedChange when clicked', async () => {
      const handleChange = vi.fn();
      await render(<Switch.Root onCheckedChange={handleChange} />);
      const switchElement = screen.getByRole('switch');

      await act(async () => {
        switchElement.click();
      });

      expect(handleChange.mock.calls.length).toBe(1);
      expect(handleChange.mock.calls[0][0]).toBe(true);
    });

    it('should report keyboard modifier event properties when calling onCheckedChange', async () => {
      const handleChange = vi.fn((checked, eventDetails) => eventDetails);
      const { user } = await render(<Switch.Root onCheckedChange={handleChange} />);
      const switchElement = screen.getByRole('switch');

      await user.keyboard('{Shift>}');
      await user.click(switchElement);
      await user.keyboard('{/Shift}');

      expect(handleChange.mock.calls.length).toBe(1);
      expect(handleChange.mock.results[0]?.value.event.shiftKey).toBe(true);
    });

    it('does not change state when canceled via a root click', async () => {
      const { user } = await render(
        <Field.Root>
          <Switch.Root
            data-testid="button"
            onCheckedChange={(_, eventDetails) => eventDetails.cancel()}
          />
        </Field.Root>,
      );

      const switchElement = screen.getByTestId('button');
      const input = screen.getByRole<HTMLInputElement>('checkbox', { hidden: true });

      await user.click(switchElement);

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
      expect(input.checked).toBe(false);
      expect(switchElement).not.toHaveAttribute('data-dirty');
      expect(switchElement).not.toHaveAttribute('data-filled');
    });

    it('does not change state when canceled via a hidden input click', async () => {
      const { user } = await render(
        <Field.Root>
          <Switch.Root
            data-testid="button"
            onCheckedChange={(_, eventDetails) => eventDetails.cancel()}
          />
        </Field.Root>,
      );

      const switchElement = screen.getByTestId('button');
      const input = screen.getByRole<HTMLInputElement>('checkbox', { hidden: true });

      await user.click(input);

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
      expect(input.checked).toBe(false);
      expect(switchElement).not.toHaveAttribute('data-dirty');
      expect(switchElement).not.toHaveAttribute('data-filled');
    });
  });

  describe('prop: onClick', () => {
    it('should call onClick when clicked', async () => {
      const handleClick = vi.fn();
      await render(<Switch.Root onClick={handleClick} />);
      const switchElement = screen.getByRole('switch');

      await act(async () => {
        switchElement.click();
      });

      expect(handleClick.mock.calls.length).toBe(1);
    });

    it.each([false, true])(
      'propagates a single click event to ancestors per user click (nativeButton=%s)',
      async (nativeButton) => {
        const handleParentClick = vi.fn();
        await render(
          <div onClick={handleParentClick}>
            <Switch.Root
              nativeButton={nativeButton}
              render={nativeButton ? <button /> : undefined}
            />
          </div>,
        );

        fireEvent.click(screen.getByRole('switch'));

        expect(handleParentClick).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
      },
    );

    it.each([false, true])(
      'does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)',
      async (nativeButton) => {
        const handleParentClick = vi.fn();
        await render(
          <div onClick={handleParentClick}>
            <Switch.Root
              nativeButton={nativeButton}
              render={nativeButton ? <button /> : undefined}
              onClick={(event) => event.stopPropagation()}
            />
          </div>,
        );

        fireEvent.click(screen.getByRole('switch'));

        expect(handleParentClick).toHaveBeenCalledTimes(0);
        expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
      },
    );
  });

  describe('prop: disabled', () => {
    it('uses aria-disabled instead of HTML disabled', async () => {
      await render(<Switch.Root disabled />);
      expect(screen.getByRole('switch')).not.toHaveAttribute('disabled');
      expect(screen.getByRole('switch')).toHaveAttribute('aria-disabled', 'true');
    });

    it('should not have the `disabled` attribute when `disabled` is not set', async () => {
      await render(<Switch.Root />);
      expect(screen.getByRole('switch')).not.toHaveAttribute('disabled');
    });

    it('should not change its state when clicked', async () => {
      await render(<Switch.Root disabled />);
      const switchElement = screen.getByRole('switch');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      await act(async () => {
        switchElement.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
    });
  });

  describe('prop: readOnly', () => {
    it('should have the `aria-readonly` attribute', async () => {
      await render(<Switch.Root readOnly />);
      expect(screen.getByRole('switch')).toHaveAttribute('aria-readonly', 'true');
    });

    it('should not have the aria attribute when `readOnly` is not set', async () => {
      await render(<Switch.Root />);
      expect(screen.getByRole('switch')).not.toHaveAttribute('aria-readonly');
    });

    it('should not change its state when clicked', async () => {
      await render(<Switch.Root readOnly />);
      const switchElement = screen.getByRole('switch');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      await act(async () => {
        switchElement.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
    });

    it('should not change its state when its label is clicked', async () => {
      await render(
        <label data-testid="label">
          <Switch.Root readOnly />
        </label>,
      );
      const switchElement = screen.getByRole('switch');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      const labelElement = screen.getByTestId('label');

      await act(async () => {
        labelElement.click();
      });

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
    });
  });

  describe('prop: required', () => {
    it('should have the `aria-required` attribute', async () => {
      await render(<Switch.Root required />);
      expect(screen.getByRole('switch')).toHaveAttribute('aria-required', 'true');
    });

    it('should not have the aria attribute when `required` is not set', async () => {
      await render(<Switch.Root />);
      expect(screen.getByRole('switch')).not.toHaveAttribute('aria-required');
    });
  });

  describe('prop: inputRef', () => {
    it('should be able to access the native input', async () => {
      const inputRef = React.createRef<HTMLInputElement>();
      await render(<Switch.Root inputRef={inputRef} />);
      const internalInput = screen.getByRole('checkbox', { hidden: true });

      expect(inputRef.current).toBe(internalInput);
    });
  });

  it('should place the style hooks on the root and the thumb', async () => {
    const { setProps } = await render(
      <Switch.Root defaultChecked disabled readOnly required>
        <Switch.Thumb data-testid="thumb" />
      </Switch.Root>,
    );

    const switchElement = screen.getByRole('switch');
    const thumb = screen.getByTestId('thumb');

    expect(switchElement).toHaveAttribute('data-checked', '');
    expect(switchElement).toHaveAttribute('data-disabled', '');
    expect(switchElement).toHaveAttribute('data-readonly', '');
    expect(switchElement).toHaveAttribute('data-required', '');

    expect(thumb).toHaveAttribute('data-checked', '');
    expect(thumb).toHaveAttribute('data-disabled', '');
    expect(thumb).toHaveAttribute('data-readonly', '');
    expect(thumb).toHaveAttribute('data-required', '');

    await setProps({ disabled: false, readOnly: false });
    fireEvent.click(switchElement);

    expect(switchElement).toHaveAttribute('data-unchecked', '');
    expect(switchElement).not.toHaveAttribute('data-checked');

    expect(thumb).toHaveAttribute('data-unchecked', '');
    expect(thumb).not.toHaveAttribute('data-checked');
  });

  it('should set the name attribute only on the input', async () => {
    await render(<Switch.Root name="switch-name" />);

    const switchElement = screen.getByRole('switch');
    const input = screen.getByRole('checkbox', { hidden: true });

    expect(input).toHaveAttribute('name', 'switch-name');
    expect(switchElement).not.toHaveAttribute('name');
  });

  it('should not set the value attribute by default', async () => {
    await render(<Switch.Root />);

    const input = screen.getByRole('checkbox', { hidden: true });

    expect(input).not.toHaveAttribute('value');
  });

  it('should set the value attribute only on the input', async () => {
    await render(<Switch.Root value="1" />);

    const switchElement = screen.getByRole('switch');
    const input = screen.getByRole('checkbox', { hidden: true });

    expect(input).toHaveAttribute('value', '1');
    expect(switchElement).not.toHaveAttribute('value');
  });

  describe('with native <label>', () => {
    it('should toggle the switch when a wrapping <label> is clicked', async () => {
      const { user } = await render(
        <label data-testid="label">
          <Switch.Root />
          Toggle
        </label>,
      );

      const switchElement = screen.getByRole('switch');
      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      await user.click(screen.getByTestId('label'));
      expect(switchElement).toHaveAttribute('aria-checked', 'true');
    });

    it('should toggle the switch when a explicitly linked <label> is clicked', async () => {
      const { user } = await render(
        <div>
          <label data-testid="label" htmlFor="mySwitch">
            Toggle
          </label>

          <Switch.Root id="mySwitch" />
        </div>,
      );

      const switchElement = screen.getByRole('switch');
      expect(switchElement).toHaveAttribute('aria-checked', 'false');

      await user.click(screen.getByTestId('label'));
      expect(switchElement).toHaveAttribute('aria-checked', 'true');
    });

    it('should associate `id` with the native button when `nativeButton=true`', async () => {
      const { user } = await render(
        <div>
          <label data-testid="label" htmlFor="mySwitch">
            Toggle
          </label>

          <Switch.Root id="mySwitch" nativeButton render={<button />} />
        </div>,
      );

      const switchElement = screen.getByRole('switch');
      expect(switchElement).toHaveAttribute('id', 'mySwitch');

      const hiddenInput = screen.getByRole('checkbox', { hidden: true });
      expect(hiddenInput).not.toHaveAttribute('id', 'mySwitch');

      expect(switchElement).toHaveAttribute('aria-checked', 'false');
      await user.click(screen.getByTestId('label'));
      expect(switchElement).toHaveAttribute('aria-checked', 'true');
    });
  });

  describe('Form', () => {
    it.skipIf(isJSDOM)(
      'preserves Field validation props through canceled changes, submit, and reset',
      async () => {
        let cancelChanges = true;
        const submitSpy = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
        });
        const { user } = await render(
          <Form onSubmit={submitSpy}>
            <Field.Root name="notifications">
              <Switch.Root
                required
                aria-describedby="external-description"
                onCheckedChange={(_, details) => {
                  if (cancelChanges) {
                    details.cancel();
                  }
                }}
              />
              <Field.Description data-testid="description">Choose a setting</Field.Description>
              <Field.Error match="valueMissing" data-testid="error">
                required
              </Field.Error>
            </Field.Root>
            <button type="submit">Submit</button>
            <button type="reset">Reset</button>
          </Form>,
        );

        const switchElement = screen.getByRole('switch');
        const description = screen.getByTestId('description');
        expect(switchElement).toHaveAttribute(
          'aria-describedby',
          `external-description ${description.id}`,
        );

        await user.click(switchElement);
        expect(switchElement).toHaveAttribute('aria-checked', 'false');

        await user.click(screen.getByRole('button', { name: 'Submit' }));
        expect(submitSpy).not.toHaveBeenCalled();
        expect(switchElement).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByTestId('error')).toHaveTextContent('required');

        cancelChanges = false;
        await user.click(switchElement);
        expect(switchElement).toHaveAttribute('aria-checked', 'true');
        expect(switchElement).not.toHaveAttribute('aria-invalid');
        await user.click(screen.getByRole('button', { name: 'Submit' }));
        expect(submitSpy).toHaveBeenCalledTimes(1);

        await user.click(screen.getByRole('button', { name: 'Reset' }));
        // A native form reset restores the initial state.
        expect(switchElement).toHaveAttribute('aria-checked', 'false');
        expect(switchElement).not.toHaveAttribute('aria-invalid');
        expect(switchElement).toHaveAttribute(
          'aria-describedby',
          `external-description ${description.id}`,
        );
      },
    );

    // FormData is not available in JSDOM
    it.skipIf(isJSDOM)(
      'should include the switch value in form submission, matching native checkbox behavior',
      async () => {
        const submitSpy = createFormDataSpy('test-switch');

        const { user } = await render(
          <Form onSubmit={submitSpy}>
            <Field.Root name="test-switch">
              <Switch.Root />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const switchElement = screen.getByRole('switch');
        const submitButton = screen.getByRole('button')!;

        await user.click(submitButton);

        expect(submitSpy.mock.calls.length).toBe(1);
        expect(submitSpy.mock.results.at(-1)?.value).toBe(null);

        await user.click(switchElement);
        await user.click(submitButton);

        expect(submitSpy.mock.calls.length).toBe(2);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('on');
      },
    );

    it.skipIf(isJSDOM)('submits to an external form when `form` is provided', async () => {
      const submitSpy = createFormDataSpy('test-switch');

      const { user } = await render(
        <React.Fragment>
          <form id="external-form" onSubmit={submitSpy}>
            <button type="submit">Submit</button>
          </form>
          <Switch.Root name="test-switch" form="external-form" />
        </React.Fragment>,
      );

      await user.click(screen.getByRole('switch'));
      await user.click(screen.getByRole('button'));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toBe('on');
    });

    it.skipIf(isJSDOM)('submits uncheckedValue to an external form when off', async () => {
      const submitSpy = createFormDataSpy('test-switch');

      await render(
        <React.Fragment>
          <form id="external-form" onSubmit={submitSpy}>
            <button type="submit">Submit</button>
          </form>
          <Switch.Root name="test-switch" form="external-form" uncheckedValue="off" />
        </React.Fragment>,
      );

      fireEvent.click(screen.getByRole('button'));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toBe('off');
    });

    it.skipIf(isJSDOM)('does not submit uncheckedValue when disabled', async () => {
      const submitSpy = createFormDataSpy('test-switch');

      const { user } = await render(
        <form onSubmit={submitSpy}>
          <Switch.Root name="test-switch" uncheckedValue="off" disabled />
          <button type="submit">Submit</button>
        </form>,
      );

      await user.click(screen.getByRole('button', { name: 'Submit' }));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toBe(null);
    });

    it.skipIf(isJSDOM)('matches native checkbox form submission behavior', async () => {
      const nativeSubmitSpy = vi.fn((event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        return {
          get: formData.get('native'),
          getAll: formData.getAll('native'),
        };
      });

      const customSubmitSpy = vi.fn((event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        return {
          get: formData.get('custom'),
          getAll: formData.getAll('custom'),
        };
      });

      const { user: nativeUser } = await render(
        <form onSubmit={nativeSubmitSpy}>
          <input type="checkbox" name="native" />
          <button type="submit">Submit</button>
        </form>,
      );

      const nativeCheckbox = screen.getByRole('checkbox');
      const nativeSubmitButton = screen.getByRole('button')!;

      await nativeUser.click(nativeSubmitButton);
      expect(nativeSubmitSpy.mock.results.at(-1)?.value.get).toBe(null);
      expect(nativeSubmitSpy.mock.results.at(-1)?.value.getAll).toEqual([]);

      await nativeUser.click(nativeCheckbox);
      await nativeUser.click(nativeSubmitButton);
      expect(nativeSubmitSpy.mock.results.at(-1)?.value.get).toBe('on');

      const { user: customUser } = await render(
        <Form onSubmit={customSubmitSpy}>
          <Field.Root name="custom">
            <Switch.Root />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const customSwitch = screen.getByRole('switch');
      const customSubmitButton = screen.getAllByRole('button')[1]!;

      await customUser.click(customSubmitButton);
      expect(customSubmitSpy.mock.results.at(-1)?.value.get).toBe(null);
      expect(customSubmitSpy.mock.results.at(-1)?.value.getAll).toEqual([]);

      await customUser.click(customSwitch);
      await customUser.click(customSubmitButton);
      expect(customSubmitSpy.mock.results.at(-1)?.value.get).toBe('on');
    });

    it.skipIf(isJSDOM)(
      'should submit uncheckedValue when switch is off and uncheckedValue is specified',
      async () => {
        const submitSpy = createFormDataSpy('test-switch');

        const { user } = await render(
          <Form onSubmit={submitSpy}>
            <Field.Root name="test-switch">
              <Switch.Root uncheckedValue="off" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const switchElement = screen.getByRole('switch');
        const submitButton = screen.getByRole('button')!;

        await user.click(submitButton);

        expect(submitSpy.mock.calls.length).toBe(1);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('off');

        await user.click(switchElement);
        await user.click(submitButton);

        expect(submitSpy.mock.calls.length).toBe(2);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('on');

        await user.click(switchElement);
        await user.click(submitButton);

        expect(submitSpy.mock.calls.length).toBe(3);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('off');
      },
    );

    it.skipIf(isJSDOM)('should submit custom uncheckedValue when switch is off', async () => {
      const submitSpy = createFormDataSpy('test-switch');

      const { user } = await render(
        <Form onSubmit={submitSpy}>
          <Field.Root name="test-switch">
            <Switch.Root uncheckedValue="false" />
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const switchElement = screen.getByRole('switch');
      const submitButton = screen.getByRole('button')!;

      await user.click(submitButton);

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toBe('false');

      await user.click(switchElement);
      await user.click(submitButton);

      expect(submitSpy.mock.calls.length).toBe(2);
      expect(submitSpy.mock.results.at(-1)?.value).toBe('on');
    });

    it.skipIf(isJSDOM)(
      'submits custom value and uncheckedValue across an off/on/off cycle',
      async () => {
        const submitSpy = createFormDataSpy('test-switch');

        const { user } = await render(
          <Form onSubmit={submitSpy}>
            <Field.Root name="test-switch">
              <Switch.Root value="yes" uncheckedValue="no" />
            </Field.Root>
            <button type="submit">Submit</button>
          </Form>,
        );

        const switchElement = screen.getByRole('switch');
        const submitButton = screen.getByRole('button')!;

        await user.click(submitButton);
        expect(submitSpy.mock.calls.length).toBe(1);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('no');

        await user.click(switchElement);
        await user.click(submitButton);
        expect(submitSpy.mock.calls.length).toBe(2);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('yes');

        await user.click(switchElement);
        await user.click(submitButton);
        expect(submitSpy.mock.calls.length).toBe(3);
        expect(submitSpy.mock.results.at(-1)?.value).toBe('no');
      },
    );

    it('triggers native HTML validation on submit', async () => {
      const { user } = await render(
        <Form>
          <Field.Root name="test">
            <Switch.Root name="switch" required />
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

    it('clears external errors on change', async () => {
      await render(
        <Form
          errors={{
            test: 'test',
          }}
        >
          <Field.Root name="test" data-testid="field">
            <Switch.Root data-testid="switch" />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      const switchElement = screen.getByTestId('switch');

      expect(switchElement).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByTestId('error')).toHaveTextContent('test');

      fireEvent.click(switchElement);

      expect(switchElement).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByTestId('error')).toBe(null);
    });
  });

  describe('Field', () => {
    it('should receive disabled prop from Field.Root', async () => {
      await render(
        <Field.Root disabled>
          <Switch.Root />
        </Field.Root>,
      );

      const switchElement = screen.getByRole('switch');
      expect(switchElement).toHaveAttribute('data-disabled');
    });

    it('should receive name prop from Field.Root', async () => {
      await render(
        <Field.Root name="field-switch">
          <Switch.Root />
        </Field.Root>,
      );

      const input = screen.getByRole('checkbox', { hidden: true });
      expect(input).toHaveAttribute('name', 'field-switch');
    });

    it('[data-touched]', async () => {
      await render(
        <Field.Root>
          <Switch.Root data-testid="button" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      fireEvent.focus(button);
      fireEvent.blur(button);

      expect(button).toHaveAttribute('data-touched', '');
    });

    it('[data-dirty]', async () => {
      await render(
        <Field.Root>
          <Switch.Root data-testid="button" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      expect(button).not.toHaveAttribute('data-dirty');

      fireEvent.click(button);

      expect(button).toHaveAttribute('data-dirty', '');
    });

    describe('[data-filled]', () => {
      it('adds [data-filled] attribute when checked after being initially unchecked', async () => {
        await render(
          <Field.Root>
            <Switch.Root data-testid="button" />
          </Field.Root>,
        );

        const button = screen.getByTestId('button');

        expect(button).not.toHaveAttribute('data-filled');

        fireEvent.click(button);

        expect(button).toHaveAttribute('data-filled', '');

        fireEvent.click(button);

        expect(button).not.toHaveAttribute('data-filled');
      });

      it('clears [data-filled] when a controlled switch remounts unchecked', async () => {
        function App() {
          const [unchecked, setUnchecked] = React.useState(false);
          return (
            <Field.Root data-testid="root">
              <Switch.Root
                key={String(unchecked)}
                checked={!unchecked}
                onCheckedChange={() => {}}
              />
              <button type="button" onClick={() => setUnchecked(true)}>
                clear
              </button>
            </Field.Root>
          );
        }

        await render(<App />);

        const root = screen.getByTestId('root');
        expect(root).toHaveAttribute('data-filled', '');

        fireEvent.click(screen.getByText('clear'));

        expect(root).not.toHaveAttribute('data-filled');
      });

      it('removes [data-filled] attribute when unchecked after being initially checked', async () => {
        await render(
          <Field.Root>
            <Switch.Root data-testid="button" defaultChecked />
          </Field.Root>,
        );

        const button = screen.getByTestId('button');

        expect(button).toHaveAttribute('data-filled');

        fireEvent.click(button);

        expect(button).not.toHaveAttribute('data-filled', '');
      });
    });

    it('[data-focused]', async () => {
      await render(
        <Field.Root>
          <Switch.Root data-testid="button" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      expect(button).not.toHaveAttribute('data-focused');

      fireEvent.focus(button);

      expect(button).toHaveAttribute('data-focused', '');

      fireEvent.blur(button);

      expect(button).not.toHaveAttribute('data-focused');
    });

    it('does not set [data-focused] when disabled', async () => {
      await render(
        <Field.Root>
          <Switch.Root disabled data-testid="button" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      fireEvent.focus(button);

      expect(button).not.toHaveAttribute('data-focused');
    });

    describe('[data-focused] without a blur event', () => {
      function Switches(props: { firstMounted?: boolean; firstDisabled?: boolean }) {
        const { firstMounted = true, firstDisabled = false } = props;
        return (
          <Field.Root data-testid="root">
            {firstMounted && <Switch.Root data-testid="first" disabled={firstDisabled} />}
          </Field.Root>
        );
      }

      it('is removed when the focused switch becomes disabled', async () => {
        const { setProps } = await render(<Switches />);

        const button = screen.getByTestId('first');
        act(() => {
          button.focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');
        expect(button).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
        expect(button).not.toHaveAttribute('data-focused');
      });

      it('is removed when the focused switch unmounts', async () => {
        const { setProps } = await render(<Switches />);

        act(() => {
          screen.getByTestId('first').focus();
        });

        expect(screen.getByTestId('root')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('root')).not.toHaveAttribute('data-focused');
      });
    });

    it('prop: validationMode=onSubmit', async () => {
      await render(
        <Form>
          <Field.Root>
            <Switch.Root required />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const button = screen.getByRole('switch');
      expect(button).not.toHaveAttribute('aria-invalid');

      fireEvent.click(screen.getByText('submit'));
      expect(button).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByTestId('error')).not.toBe(null);

      fireEvent.click(button);
      expect(button).not.toHaveAttribute('aria-invalid');
      expect(screen.queryByTestId('error')).toBe(null);

      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByTestId('error')).not.toBe(null);
    });

    it('prop: validationMode=onChange', async () => {
      await render(
        <Field.Root
          validationMode="onChange"
          validate={(value) => {
            const checked = value as boolean;
            return checked ? 'error' : null;
          }}
        >
          <Switch.Root data-testid="button" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      expect(button).not.toHaveAttribute('aria-invalid');

      fireEvent.click(button);

      expect(button).toHaveAttribute('aria-invalid', 'true');
    });

    it('validates once when changed by the user', async () => {
      const validate = vi.fn();

      const { user } = await render(
        <Field.Root validationMode="onChange" validate={validate}>
          <Switch.Root />
        </Field.Root>,
      );

      await user.click(screen.getByRole('switch'));

      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate.mock.lastCall?.[0]).toBe(true);
    });

    it('revalidates when a controlled value changes externally', async () => {
      const validateSpy = vi.fn((value: unknown) => ((value as boolean) ? 'error' : null));

      function App() {
        const [checked, setChecked] = React.useState(false);

        return (
          <React.Fragment>
            <Field.Root validationMode="onChange" validate={validateSpy} name="newsletters">
              <Switch.Root data-testid="button" checked={checked} onCheckedChange={setChecked} />
            </Field.Root>
            <button type="button" onClick={() => setChecked((prev) => !prev)}>
              Toggle externally
            </button>
          </React.Fragment>
        );
      }

      await render(<App />);

      const button = screen.getByTestId('button');
      const toggle = screen.getByText('Toggle externally');

      expect(button).not.toHaveAttribute('aria-invalid');
      const initialCallCount = validateSpy.mock.calls.length;

      fireEvent.click(toggle);

      expect(validateSpy.mock.calls.length).toBe(initialCallCount + 1);
      expect(validateSpy.mock.lastCall?.[0]).toBe(true);
      expect(button).toHaveAttribute('aria-invalid', 'true');
    });

    it('prop: validationMode=onBlur', async () => {
      await render(
        <Field.Root
          validationMode="onBlur"
          validate={(value) => {
            const checked = value as boolean;
            return checked ? 'error' : null;
          }}
        >
          <Switch.Root data-testid="button" />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );

      const button = screen.getByTestId('button');

      expect(button).not.toHaveAttribute('aria-invalid');

      fireEvent.click(button);
      fireEvent.blur(button);

      expect(button).toHaveAttribute('aria-invalid', 'true');
    });

    describe('Field.Label', () => {
      describe('implicit', () => {
        it('sets `for` on the label', async () => {
          await render(
            <Field.Root>
              <Field.Label data-testid="label">
                <Switch.Root />
                OK
              </Field.Label>
            </Field.Root>,
          );

          const label = screen.getByTestId('label');
          expect(label.getAttribute('for')).not.toBe(null);

          const input = document.querySelector('input[type="checkbox"]');
          expect(label.getAttribute('for')).toBe(input?.getAttribute('id'));

          const switchEl = screen.getByRole('switch');
          expect(switchEl.getAttribute('aria-labelledby')).toBe(label.getAttribute('id'));
          expect(switchEl).toHaveAttribute('aria-checked', 'false');

          fireEvent.click(label);
          expect(switchEl).toHaveAttribute('aria-checked', 'true');
        });
      });

      describe('explicit association', () => {
        it('when the label is sibling to the switch', async () => {
          await render(
            <Field.Root>
              <Field.Label data-testid="label">Label</Field.Label>
              <Switch.Root />
            </Field.Root>,
          );

          const label = screen.getByTestId('label');
          const switchEl = screen.getByRole('switch');
          const input = document.querySelector('input[type="checkbox"]');

          expect(label.getAttribute('for')).not.toBe(null);

          expect(label.getAttribute('for')).toBe(input?.getAttribute('id'));
          expect(switchEl.getAttribute('aria-labelledby')).toBe(label.getAttribute('id'));

          expect(switchEl).toHaveAttribute('aria-checked', 'false');

          fireEvent.click(label);
          expect(switchEl).toHaveAttribute('aria-checked', 'true');
        });

        it('when rendering a non-native button', async () => {
          await render(
            <Field.Root>
              <Field.Label data-testid="label">OK</Field.Label>
              <Switch.Root render={<span />} nativeButton={false} />
            </Field.Root>,
          );

          const label = screen.getByTestId('label');
          expect(label.getAttribute('for')).not.toBe(null);
          const input = document.querySelector('input[type="checkbox"]');
          expect(input?.getAttribute('id')).toBe(label.getAttribute('for'));
          const switchEl = screen.getByRole('switch');
          expect(switchEl.getAttribute('aria-labelledby')).toBe(label.getAttribute('id'));
        });

        it('when rendering a non-native label', async () => {
          await render(
            <Field.Root>
              <Field.Label data-testid="label" render={<span />} nativeLabel={false}>
                <Switch.Root data-testid="button" />
              </Field.Label>
            </Field.Root>,
          );

          const label = screen.getByTestId('label');
          const switchEl = screen.getByRole('switch');

          expect(label.getAttribute('for')).toBe(null);
          expect(label.getAttribute('id')).not.toBe(null);

          expect(switchEl.getAttribute('aria-labelledby')).toBe(label.getAttribute('id'));
          expect(switchEl).toHaveAttribute('aria-checked', 'false');

          // non-native labels cannot toggle a non-native-button switch
          fireEvent.click(label);
          expect(switchEl).not.toHaveAttribute('aria-checked', 'true');
        });
      });
    });

    it('Field.Description', async () => {
      await render(
        <Field.Root>
          <Switch.Root data-testid="button" aria-describedby="external-description" />
          <Field.Description data-testid="description" />
        </Field.Root>,
      );

      const internalInput = screen.queryByRole<HTMLInputElement>('checkbox', { hidden: true });
      const description = screen.getByTestId('description');

      expect(internalInput).toHaveAttribute('aria-describedby', description.id);
      expect(screen.getByRole('switch')).toHaveAttribute(
        'aria-describedby',
        `external-description ${description.id}`,
      );
    });
  });

  it('can render a native button', async () => {
    const { container, user } = await render(<Switch.Root render={<button />} nativeButton />);

    const switchEl = screen.getByRole('switch');
    expect(switchEl).toHaveAttribute('aria-checked', 'false');
    // eslint-disable-next-line testing-library/no-container
    expect(container.querySelector('button')).toBe(switchEl);

    await user.keyboard('[Tab]');
    expect(switchEl).toHaveFocus();

    await user.keyboard('[Enter]');
    expect(switchEl).toHaveAttribute('aria-checked', 'true');

    await user.keyboard('[Space]');
    expect(switchEl).toHaveAttribute('aria-checked', 'false');

    await user.click(switchEl);
    expect(switchEl).toHaveAttribute('aria-checked', 'true');
  });

  describe('form reset', () => {
    it('does not submit the unchecked value of a control disabled after it changed', async () => {
      const element = (disabled: boolean) => (
        <form data-testid="form">
          <Switch.Root name="choice" uncheckedValue="no" disabled={disabled} />
        </form>
      );
      const { rerender } = await render(element(false));
      const form = screen.getByTestId<HTMLFormElement>('form');
      const control = screen.getByRole('switch');
      fireEvent.click(control);
      expect(control).toHaveAttribute('aria-checked', 'true');
      await rerender(element(true));

      await resetForm();

      expect(control).toHaveAttribute('aria-checked', 'false');
      expect([...new FormData(form).keys()]).toEqual([]);
    });

    it.each([
      { defaultChecked: true, initial: 'yes', changed: 'no' },
      { defaultChecked: false, initial: 'no', changed: 'yes' },
    ])(
      'submits $initial right after a reset, before React commits',
      async ({ defaultChecked, initial, changed }) => {
        await render(
          <form data-testid="form">
            <Switch.Root
              name="choice"
              value="yes"
              uncheckedValue="no"
              defaultChecked={defaultChecked}
            />
          </form>,
        );
        const form = screen.getByTestId<HTMLFormElement>('form');
        const choice = () => new FormData(form).getAll('choice');
        expect(choice()).toEqual([initial]);
        fireEvent.click(screen.getByRole('switch'));
        expect(choice()).toEqual([changed]);

        let submitted;
        await act(async () => {
          form.reset();
          submitted = choice();
        });

        expect(submitted).toEqual([initial]);
        expect(choice()).toEqual([initial]);
      },
    );

    it('submits the restored state right after form.reset()', async () => {
      await render(
        <form data-testid="form">
          <Switch.Root name="notifications" />
        </form>,
      );

      const form = screen.getByTestId<HTMLFormElement>('form');
      fireEvent.click(screen.getByRole('switch'));
      expect(new FormData(form).get('notifications')).toBe('on');

      let submitted: FormDataEntryValue | null = 'not read';
      await act(async () => {
        form.reset();
        submitted = new FormData(form).get('notifications');
      });

      expect(submitted).toBe(null);
      expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    });

    it('restores the initial state, reports form-reset and clears field state', async () => {
      const onCheckedChange = vi.fn();
      await render(
        <form data-testid="form">
          <Field.Root data-testid="field">
            <Switch.Root name="s" onCheckedChange={(v, d) => onCheckedChange(v, d.reason)} />
          </Field.Root>
        </form>,
      );

      const input = document.querySelector<HTMLInputElement>('input[name="s"]')!;
      fireEvent.click(screen.getByRole('switch'));
      expect(input.checked).toBe(true);
      expect(screen.getByTestId('field')).toHaveAttribute('data-dirty');

      await resetForm();

      expect(onCheckedChange).toHaveBeenLastCalledWith(false, 'form-reset');
      expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
      expect(input.checked).toBe(false);
      expect(screen.getByTestId('field')).not.toHaveAttribute('data-dirty');
    });

    it.skipIf(isJSDOM)(
      'keeps the hidden input in sync when a reset button click is canceled',
      async () => {
        await render(
          <form>
            <Field.Root data-testid="field">
              <Switch.Root
                name="s"
                defaultChecked
                onCheckedChange={(_, details) => {
                  if (details.reason === 'form-reset') {
                    details.cancel();
                  }
                }}
              />
            </Field.Root>
            <button type="reset">Reset</button>
          </form>,
        );

        fireEvent.click(screen.getByRole('switch'));
        expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');

        await clickResetButton();

        expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
        expect(document.querySelector<HTMLInputElement>('input[name="s"]')!.checked).toBe(false);
        expect(screen.getByTestId('field')).toHaveAttribute('data-dirty');
      },
    );
  });
});
