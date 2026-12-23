import * as React from 'react';
import { beforeAll, expect, vi, describe, it } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';
import { createRenderer, isJSDOM, resetBrowserPointer } from '#test-utils';

describe('<Field.Validity />', () => {
  beforeAll(resetBrowserPointer);

  const { render } = createRenderer();

  it('preserves validity identity through focus and blur until validity changes', async () => {
    const renderChild = vi.fn();
    const Child = React.memo(function Child({ state }: { state: Field.Validity.State }) {
      renderChild(state);
      return null;
    });

    const { user } = await render(
      <Form>
        <Field.Root>
          <Field.Control required />
          <Field.Validity>{(state) => <Child state={state} />}</Field.Validity>
        </Field.Root>
        <button type="submit">Submit</button>
      </Form>,
    );

    const initial = renderChild.mock.lastCall?.[0];
    expect(initial.validity.valueMissing).toBe(false);
    const renders = renderChild.mock.calls.length;
    const input = screen.getByRole('textbox');
    await user.tab();
    expect(input).toHaveFocus();
    await user.tab();
    expect(input).toHaveAttribute('data-touched');
    expect(renderChild).toHaveBeenCalledTimes(renders);

    await user.keyboard('{Enter}');
    expect(renderChild.mock.lastCall?.[0]).not.toBe(initial);
    expect(renderChild.mock.lastCall?.[0].validity.valueMissing).toBe(true);
  });

  it.each([{ validationMode: 'onBlur' as const }, { validationMode: 'onSubmit' as const }])(
    'surfaces valueMissing immediately after a stale custom error in $validationMode mode',
    async ({ validationMode }) => {
      const handleValidity = vi.fn();
      const validate = vi.fn(() => 'custom error');

      await render(
        <Form>
          <Field.Root validationMode={validationMode} validate={validate}>
            <Field.Control required />
            <Field.Error match="valueMissing">Required</Field.Error>
            <Field.Validity>{handleValidity}</Field.Validity>
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');
      const establishInvalidState = () => {
        if (validationMode === 'onBlur') {
          fireEvent.blur(input);
        } else {
          fireEvent.click(screen.getByText('submit'));
        }
      };

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'invalid' } });
      establishInvalidState();

      expect(handleValidity.mock.lastCall?.[0].value).toBe('invalid');
      expect(handleValidity.mock.lastCall?.[0].validity.customError).toBe(true);
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(false);
      expect(validate).toHaveBeenCalledTimes(1);

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '' } });

      expect(handleValidity.mock.lastCall?.[0].value).toBe('');
      expect(handleValidity.mock.lastCall?.[0].validity.customError).toBe(
        validationMode === 'onSubmit',
      );
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(true);
      expect(screen.getByText('Required')).toBeVisible();
      expect(validate).toHaveBeenCalledTimes(validationMode === 'onBlur' ? 1 : 2);

      if (validationMode === 'onBlur') {
        fireEvent.blur(input);
      } else {
        fireEvent.click(screen.getByText('submit'));
      }

      expect(handleValidity.mock.lastCall?.[0].value).toBe('');
      expect(handleValidity.mock.lastCall?.[0].validity.customError).toBe(
        validationMode === 'onSubmit',
      );
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(true);
      expect(screen.getByText('Required')).toBeVisible();
    },
  );

  it.skipIf(isJSDOM)('defers badInput during required change revalidation', async () => {
    // Real browser input is needed: typing `e` into a number input only sets `badInput` when the
    // browser handles the keystroke, which @testing-library/user-event does not emulate.
    const { userEvent: user } = await import('vitest/browser');
    const handleValidity = vi.fn();

    await render(
      <Field.Root validationMode="onBlur" validate={() => 'custom error'}>
        <Field.Control type="number" required />
        <Field.Error match="valueMissing">Required</Field.Error>
        <Field.Error match="badInput">Invalid number</Field.Error>
        <Field.Validity>{handleValidity}</Field.Validity>
      </Field.Root>,
    );

    const input = screen.getByRole<HTMLInputElement>('spinbutton');

    await act(() => user.type(input, '1[Tab]'));

    expect(handleValidity.mock.lastCall?.[0].value).toBe('1');
    expect(handleValidity.mock.lastCall?.[0].validity.customError).toBe(true);

    await act(() => user.type(input, '{Control>}a{/Control}e'));

    expect(input.validity.valueMissing).toBe(true);
    expect(input.validity.badInput).toBe(true);
    expect(handleValidity.mock.lastCall?.[0].value).toBe('1');
    expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(false);
    expect(handleValidity.mock.lastCall?.[0].validity.badInput).toBe(false);
    expect(screen.queryByText('Required')).toBe(null);
    expect(screen.queryByText('Invalid number')).toBe(null);
  });

  describe('validationMode=onSubmit', () => {
    it('should pass validity data', async () => {
      const handleValidity = vi.fn();

      await render(
        <Form>
          <Field.Root>
            <Field.Control required />
            <Field.Validity>{handleValidity}</Field.Validity>
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      expect(handleValidity.mock.lastCall?.[0].validity.valid).toBe(null);

      fireEvent.click(screen.getByText('submit'));

      expect(handleValidity.mock.lastCall?.[0].validity.valid).toBe(false);
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(true);
      expect(handleValidity.mock.lastCall?.[0]).toHaveProperty('transitionStatus');

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'test' } });

      expect(handleValidity.mock.lastCall?.[0].value).toBe('test');
      expect(handleValidity.mock.lastCall?.[0].validity.valid).toBe(true);
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(false);
    });
  });

  describe('validationMode=onBlur', () => {
    it('should pass validity data', async () => {
      const handleValidity = vi.fn();

      await render(
        <Field.Root validationMode="onBlur">
          <Field.Control required />
          <Field.Validity>{handleValidity}</Field.Validity>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      expect(handleValidity.mock.lastCall?.[0].validity.valid).toBe(null);

      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'test' } });
      fireEvent.blur(input);

      expect(handleValidity.mock.lastCall?.[0].value).toBe('test');
      expect(handleValidity.mock.lastCall?.[0].validity.valid).toBe(true);
      expect(handleValidity.mock.lastCall?.[0].validity.valueMissing).toBe(false);
    });

    it('should correctly pass errors when validate function returns a string', async () => {
      const handleValidity = vi.fn();

      await render(
        <Field.Root validationMode="onBlur" validate={() => 'error'}>
          <Field.Control />
          <Field.Validity>{handleValidity}</Field.Validity>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(handleValidity.mock.lastCall?.[0].error).toBe('error');
      expect(handleValidity.mock.lastCall?.[0].errors).toEqual(['error']);
    });

    it('should correctly pass errors when validate function returns an array of strings', async () => {
      const handleValidity = vi.fn();

      await render(
        <Field.Root validationMode="onBlur" validate={() => ['1', '2']}>
          <Field.Control />
          <Field.Validity>{handleValidity}</Field.Validity>
        </Field.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      fireEvent.focus(input);
      fireEvent.blur(input);

      expect(handleValidity.mock.lastCall?.[0].error).toBe('1');
      expect(handleValidity.mock.lastCall?.[0].errors).toEqual(['1', '2']);
    });
  });
});
