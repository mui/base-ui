import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Field } from '@base-ui/react/field';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { describeConformance, createRenderer, hiddenInputSizeTests } from '#test-utils';

describe('<Radio.Root />', () => {
  const { render } = createRenderer();

  describeConformance(<Radio.Root value="" />, () => ({
    refInstanceof: window.HTMLSpanElement,
    testRenderPropWith: 'span',
    button: true,
    render,
  }));

  hiddenInputSizeTests({
    render,
    createComponent: (props) => (
      <RadioGroup {...props}>
        <Radio.Root value="a" />
      </RadioGroup>
    ),
  });

  it('sets checked and unchecked data attributes', async () => {
    await render(
      <RadioGroup defaultValue="checked">
        <Radio.Root value="checked" data-testid="checked" />
        <Radio.Root value="unchecked" data-testid="unchecked" />
      </RadioGroup>,
    );

    expect(screen.getByTestId('checked')).toHaveAttribute('data-checked');
    expect(screen.getByTestId('checked')).not.toHaveAttribute('data-unchecked');
    expect(screen.getByTestId('unchecked')).toHaveAttribute('data-unchecked');
    expect(screen.getByTestId('unchecked')).not.toHaveAttribute('data-checked');
  });

  it('does not forward `value` prop', async () => {
    await render(
      <RadioGroup>
        <Radio.Root value="test" data-testid="radio-root" />
      </RadioGroup>,
    );

    expect(screen.getByTestId('radio-root')).not.toHaveAttribute('value');
  });

  it('keeps focus on the newly checked radio when a callback ref focuses the initial radio', async () => {
    function focusOnMount(node: HTMLElement | null) {
      node?.focus();
    }

    const { user } = await render(
      <RadioGroup defaultValue="a">
        <Radio.Root value="a" ref={focusOnMount} />
        <Radio.Root value="b" />
      </RadioGroup>,
    );
    const [a, b] = screen.getAllByRole('radio');
    expect(a).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(b).toBeChecked();
    expect(b).toHaveFocus();
  });

  it('allows `null` value', async () => {
    await render(
      <RadioGroup>
        <Radio.Root value={null} data-testid="radio-null" />
        <Radio.Root value="a" data-testid="radio-a" />
      </RadioGroup>,
    );

    const radioNull = screen.getByTestId('radio-null');
    const radioA = screen.getByTestId('radio-a');
    fireEvent.click(radioNull);
    expect(radioNull).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(radioA);
    expect(radioNull).toHaveAttribute('aria-checked', 'false');
  });

  it('associates `id` with the native button when `nativeButton=true`', async () => {
    await render(
      <div>
        <label data-testid="label" htmlFor="myRadio">
          A
        </label>

        <RadioGroup defaultValue="b">
          <Radio.Root value="a" id="myRadio" nativeButton render={<button />} data-testid="a" />
          <Radio.Root value="b" data-testid="b" />
        </RadioGroup>
      </div>,
    );

    const radioA = screen.getByTestId('a');
    expect(radioA).toHaveAttribute('id', 'myRadio');

    const hiddenInput = radioA.nextElementSibling as HTMLInputElement | null;
    expect(hiddenInput?.tagName).toBe('INPUT');
    expect(hiddenInput).not.toHaveAttribute('id', 'myRadio');

    expect(radioA).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByTestId('label'));
    expect(radioA).toHaveAttribute('aria-checked', 'true');
  });

  it('sets `aria-labelledby` from a sibling label associated with the hidden input', async () => {
    await render(
      <div>
        <label htmlFor="radio-input">Label</label>
        <RadioGroup>
          <Radio.Root value="a" id="radio-input" />
        </RadioGroup>
      </div>,
    );

    const label = screen.getByText('Label');
    expect(label.id).not.toBe('');
    expect(screen.getByRole('radio')).toHaveAttribute('aria-labelledby', label.id);
  });

  it('updates fallback `aria-labelledby` when the hidden input id changes', async () => {
    function TestCase() {
      const [id, setId] = React.useState('radio-input-a');

      return (
        <React.Fragment>
          <label htmlFor="radio-input-a">Label A</label>
          <label htmlFor="radio-input-b">Label B</label>
          <RadioGroup>
            <Radio.Root value="a" id={id} />
          </RadioGroup>
          <button type="button" onClick={() => setId('radio-input-b')}>
            Toggle
          </button>
        </React.Fragment>
      );
    }

    await render(<TestCase />);

    const radio = screen.getByRole('radio');
    const labelA = screen.getByText('Label A');

    expect(labelA.id).not.toBe('');
    expect(radio).toHaveAttribute('aria-labelledby', labelA.id);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

    const labelB = screen.getByText('Label B');

    await waitFor(() => {
      expect(radio).toHaveAttribute('aria-labelledby', labelB.id);
    });
    expect(labelB.id).not.toBe('');
    expect(labelB.id).not.toBe(labelA.id);
  });

  it('prefers `aria-label` over an associated label', async () => {
    await render(
      <RadioGroup>
        <label>
          <Radio.Root value="a" aria-label="Apple" />
          Apple
        </label>
      </RadioGroup>,
    );

    const radio = screen.getByRole('radio');
    expect(radio).not.toHaveAttribute('aria-labelledby');
    expect(radio).toHaveAccessibleName('Apple');
  });

  it("prefers a render element's `aria-label` over an associated label", async () => {
    await render(
      <RadioGroup>
        <label>
          <Radio.Root value="a" render={<span aria-label="Apple" />} />
          Apple
        </label>
      </RadioGroup>,
    );

    const radio = screen.getByRole('radio');
    expect(radio).not.toHaveAttribute('aria-labelledby');
    expect(radio).toHaveAccessibleName('Apple');
  });

  describe('prop: onClick', () => {
    it.each([false, true])(
      'propagates a single click event to ancestors per user click (nativeButton=%s)',
      async (nativeButton) => {
        const handleParentClick = vi.fn();
        await render(
          <RadioGroup>
            <div onClick={handleParentClick}>
              <Radio.Root
                value="a"
                nativeButton={nativeButton}
                render={nativeButton ? <button /> : undefined}
                data-testid="radio"
              />
            </div>
          </RadioGroup>,
        );

        fireEvent.click(screen.getByTestId('radio'));

        expect(handleParentClick).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('radio')).toHaveAttribute('aria-checked', 'true');
      },
    );

    it.each([false, true])(
      'does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)',
      async (nativeButton) => {
        const handleParentClick = vi.fn();
        await render(
          <RadioGroup>
            <div onClick={handleParentClick}>
              <Radio.Root
                value="a"
                nativeButton={nativeButton}
                render={nativeButton ? <button /> : undefined}
                data-testid="radio"
                onClick={(event) => event.stopPropagation()}
              />
            </div>
          </RadioGroup>,
        );

        fireEvent.click(screen.getByTestId('radio'));

        expect(handleParentClick).toHaveBeenCalledTimes(0);
        expect(screen.getByTestId('radio')).toHaveAttribute('aria-checked', 'true');
      },
    );

    it('does not propagate a click to ancestors when selecting with arrow keys', async () => {
      const handleParentClick = vi.fn();
      const { user } = await render(
        <div onClick={handleParentClick}>
          <RadioGroup defaultValue="a">
            <Radio.Root value="a" data-testid="radio-a" />
            <Radio.Root value="b" data-testid="radio-b" />
          </RadioGroup>
        </div>,
      );

      await user.click(screen.getByTestId('radio-a'));
      handleParentClick.mockClear();

      await user.keyboard('{ArrowDown}');

      expect(screen.getByTestId('radio-b')).toHaveAttribute('aria-checked', 'true');
      expect(handleParentClick).toHaveBeenCalledTimes(0);
    });
  });

  describe('prop: disabled', () => {
    it('uses aria-disabled instead of HTML disabled', async () => {
      await render(
        <RadioGroup>
          <Radio.Root value="a" disabled data-testid="radio" />
        </RadioGroup>,
      );

      const radio = screen.getByTestId('radio');
      expect(radio).not.toHaveAttribute('disabled');
      expect(radio).toHaveAttribute('aria-disabled', 'true');
    });

    it('does not acquire the field focused state when focused programmatically', async () => {
      await render(
        <Field.Root data-testid="field">
          <Radio.Root value="a" disabled data-testid="radio" />
        </Field.Root>,
      );

      const radio = screen.getByTestId('radio');

      act(() => {
        radio.focus();
      });

      expect(radio).toHaveFocus();
      expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
    });

    it('tabs to the first enabled radio when the checked native button is disabled', async () => {
      const { user } = await render(
        <RadioGroup defaultValue="b">
          <Radio.Root value="a" disabled nativeButton render={<button />}>
            A
          </Radio.Root>
          <Radio.Root value="b" disabled nativeButton render={<button />}>
            B
          </Radio.Root>
          <Radio.Root value="c" nativeButton render={<button />}>
            C
          </Radio.Root>
        </RadioGroup>,
      );

      const [a, b, c] = screen.getAllByRole('radio');
      expect([a.tabIndex, b.tabIndex, c.tabIndex]).toEqual([-1, -1, 0]);
      await user.tab();
      expect(c).toHaveFocus();
      expect(b).toBeChecked();
    });

    it('updates the tab stop as individual radios become available', async () => {
      function Group({ enabled }: { enabled: string[] }) {
        return (
          <RadioGroup defaultValue="b">
            <Radio.Root value="a" disabled={!enabled.includes('a')} />
            <Radio.Root value="b" disabled={!enabled.includes('b')} />
          </RadioGroup>
        );
      }

      const { setProps } = await render(<Group enabled={[]} />);
      const [a, b] = screen.getAllByRole('radio');
      expect([a.tabIndex, b.tabIndex]).toEqual([-1, 0]);

      await setProps({ enabled: ['a'] });
      expect([a.tabIndex, b.tabIndex]).toEqual([0, -1]);

      await setProps({ enabled: ['a', 'b'] });
      expect([a.tabIndex, b.tabIndex]).toEqual([-1, 0]);

      await setProps({ enabled: ['a'] });
      expect([a.tabIndex, b.tabIndex]).toEqual([0, -1]);
    });
  });

  describe('prop: hidden', () => {
    it('moves the tab stop when the checked radio is hidden or shown', async () => {
      function Group({ hidden }: { hidden: boolean }) {
        return (
          <RadioGroup defaultValue="b">
            <Radio.Root value="a" />
            <Radio.Root value="b" hidden={hidden} />
          </RadioGroup>
        );
      }

      const { setProps } = await render(<Group hidden={false} />);
      const [a, b] = screen.getAllByRole('radio');
      expect([a.tabIndex, b.tabIndex]).toEqual([-1, 0]);

      await setProps({ hidden: true });
      expect([a.tabIndex, b.tabIndex]).toEqual([0, -1]);

      await setProps({ hidden: false });
      expect([a.tabIndex, b.tabIndex]).toEqual([-1, 0]);
    });
  });

  describe('prop: value', () => {
    it('follows the checked radio when mounted options change value', async () => {
      function Group({ first, second }: { first: string; second: string }) {
        return (
          <RadioGroup value="a">
            <Radio.Root value={first}>First</Radio.Root>
            <Radio.Root value={second}>Second</Radio.Root>
          </RadioGroup>
        );
      }

      const { setProps, user } = await render(<Group first="a" second="b" />);
      const [first, second] = screen.getAllByRole('radio');
      expect(first).toBeChecked();
      expect(first.tabIndex).toBe(0);

      await setProps({ first: 'b', second: 'a' });
      expect(second).toBeChecked();

      await user.tab();
      expect(second).toHaveFocus();
    });
  });

  describe('prop: readOnly', () => {
    it('acquires the field focused state on focus', async () => {
      await render(
        <Field.Root data-testid="field">
          <Radio.Root value="a" readOnly data-testid="radio" />
        </Field.Root>,
      );

      act(() => {
        screen.getByTestId('radio').focus();
      });

      expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');
    });
  });
});
