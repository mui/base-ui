import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { CheckboxGroup } from '@base-ui/react/checkbox-group';
import { Checkbox } from '@base-ui/react/checkbox';

describe('useCheckboxGroupParent', () => {
  const { render } = createRenderer();
  const allValues = ['a', 'b', 'c'];

  it('should control child checkboxes', async () => {
    const parentCheckedChange = vi.fn();
    const childCheckedChange = vi.fn();
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" onCheckedChange={parentCheckedChange} />
          <Checkbox.Root value="a" />
          <Checkbox.Root value="b" onCheckedChange={childCheckedChange} />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    const checkboxes = screen
      .getAllByRole('checkbox')
      .filter((v) => v.getAttribute('data-parent') == null);
    const parent = screen.getByTestId('parent');

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
    });

    fireEvent.click(parent);
    expect(parent).toHaveAttribute('aria-checked', 'true');

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'true');
    });

    expect(parentCheckedChange.mock.calls.length).toBe(1);
    expect(childCheckedChange.mock.calls.length).toBe(0);

    fireEvent.click(parent);
    expect(parent).toHaveAttribute('aria-checked', 'false');

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
    });

    expect(parentCheckedChange.mock.calls.length).toBe(2);
    expect(childCheckedChange.mock.calls.length).toBe(0);
  });

  it('parent should be marked as mixed if some children are checked', async () => {
    const childCheckedChange = vi.fn();
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" onCheckedChange={childCheckedChange} />
          <Checkbox.Root value="b" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    const checkboxes = screen
      .getAllByRole('checkbox')
      .filter((v) => v.getAttribute('data-parent') == null);

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
    });
    fireEvent.click(checkboxes[0]);
    expect(childCheckedChange.mock.calls.length).toBe(1);

    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'mixed');
  });

  it('updates uncontrolled parent-enabled groups from child clicks without duplicate callbacks', async () => {
    const handleValueChange = vi.fn();

    await render(
      <CheckboxGroup allValues={allValues} onValueChange={handleValueChange}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="checkboxA" />
        <Checkbox.Root value="b" data-testid="checkboxB" />
        <Checkbox.Root value="c" data-testid="checkboxC" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');
    const checkboxA = screen.getByTestId('checkboxA');
    const checkboxB = screen.getByTestId('checkboxB');
    const checkboxC = screen.getByTestId('checkboxC');

    fireEvent.click(checkboxA);

    expect(handleValueChange.mock.calls.length).toBe(1);
    expect(handleValueChange.mock.calls[0][0]).toEqual(['a']);
    expect(parent).toHaveAttribute('aria-checked', 'mixed');
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(checkboxB).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(parent);

    expect(handleValueChange.mock.calls.length).toBe(2);
    expect(handleValueChange.mock.calls[1][0]).toEqual(['a', 'b', 'c']);
    expect(parent).toHaveAttribute('aria-checked', 'true');
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(checkboxB).toHaveAttribute('aria-checked', 'true');
    expect(checkboxC).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(parent);

    expect(handleValueChange.mock.calls.length).toBe(3);
    expect(handleValueChange.mock.calls[2][0]).toEqual([]);
    expect(parent).toHaveAttribute('aria-checked', 'false');
    expect(checkboxA).toHaveAttribute('aria-checked', 'false');
    expect(checkboxB).toHaveAttribute('aria-checked', 'false');
    expect(checkboxC).toHaveAttribute('aria-checked', 'false');
  });

  it('should correctly initialize the values array', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>(['a']);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="checkboxA" />
          <Checkbox.Root value="b" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'mixed');

    expect(screen.getByTestId('checkboxA')).toHaveAttribute('aria-checked', 'true');
  });

  it('should update the values array when a child checkbox is clicked', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>(['a']);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="checkboxA" />
          <Checkbox.Root value="b" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'mixed');

    const checkboxes = screen
      .getAllByRole('checkbox')
      .filter((v) => v.getAttribute('data-parent') == null);

    const checkboxA = screen.getByTestId('checkboxA');
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');

    checkboxes.forEach((checkbox) => {
      if (checkbox !== checkboxA) {
        fireEvent.click(checkbox);
      }
    });

    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'true');
  });

  it('should apply space-separated aria-controls attribute with child names', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          {allValues.map((v) => (
            <Checkbox.Root key={v} value={v} data-testid={v} />
          ))}
        </CheckboxGroup>
      );
    }

    await render(<App />);

    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      allValues.map((v) => screen.getByTestId(v).id).join(' '),
    );
  });

  it('keeps a custom child id in aria-controls', async () => {
    await render(
      <CheckboxGroup allValues={['a']}>
        <Checkbox.Root parent data-testid="parent" nativeButton render={<button />} />
        <Checkbox.Root id="custom" value="a" data-testid="a" nativeButton render={<button />} />
      </CheckboxGroup>,
    );

    expect(screen.getByTestId('a')).toHaveAttribute('id', 'custom');
    expect(screen.getByTestId('parent')).toHaveAttribute('aria-controls', 'custom');
  });

  it.each([false, true])(
    'keeps a rendered child id in aria-controls (nativeButton=%s)',
    async (nativeButton) => {
      await render(
        <CheckboxGroup allValues={['a']}>
          <Checkbox.Root
            parent
            data-testid="parent"
            nativeButton={nativeButton}
            render={nativeButton ? <button /> : undefined}
          />
          <Checkbox.Root
            value="a"
            nativeButton={nativeButton}
            render={nativeButton ? <button id="rendered" /> : <span id="rendered" />}
          />
        </CheckboxGroup>,
      );

      expect(screen.getByTestId('parent')).toHaveAttribute('aria-controls', 'rendered');
    },
  );

  it('references the exposed child rather than its custom-id input without nativeButton', async () => {
    await render(
      <CheckboxGroup allValues={['a']}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root id="custom" value="a" data-testid="a" />
      </CheckboxGroup>,
    );

    // The custom `id` lands on the hidden input, so `aria-controls` has to name the exposed
    // element instead.
    expect(document.querySelector('input[type="checkbox"][id="custom"]')).not.toBe(null);
    expect(screen.getByTestId('a').id).not.toBe('custom');
    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      screen.getByTestId('a').id,
    );
  });

  it('does not read aria-controls ids off Object.prototype', async () => {
    await render(
      <CheckboxGroup allValues={['a', 'constructor']}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="a" />
      </CheckboxGroup>,
    );

    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      screen.getByTestId('a').id,
    );
  });

  it('drops an unmounted child from aria-controls', async () => {
    function App(props: { showB: boolean }) {
      return (
        <CheckboxGroup allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="a" />
          {props.showB && <Checkbox.Root value="b" data-testid="b" />}
        </CheckboxGroup>
      );
    }

    const { rerender } = await render(<App showB />);
    await rerender(<App showB={false} />);

    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      screen.getByTestId('a').id,
    );
  });

  it('keeps both ids for checkboxes sharing a value and retains the survivor', async () => {
    function App(props: { showSecondB: boolean }) {
      return (
        <CheckboxGroup allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="a" />
          <Checkbox.Root value="b" data-testid="b" />
          {props.showSecondB && <Checkbox.Root value="b" data-testid="second-b" />}
        </CheckboxGroup>
      );
    }

    const { rerender } = await render(<App showSecondB />);

    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      `${screen.getByTestId('a').id} ${screen.getByTestId('b').id} ${screen.getByTestId('second-b').id}`,
    );

    await rerender(<App showSecondB={false} />);

    expect(screen.getByTestId('parent')).toHaveAttribute(
      'aria-controls',
      `${screen.getByTestId('a').id} ${screen.getByTestId('b').id}`,
    );
  });

  it('does not select a child without an identifying value', async () => {
    await render(
      <CheckboxGroup allValues={['a']}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root id="standalone" data-testid="no-value" />
        <Checkbox.Root value="a" data-testid="checkbox-a" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');
    const noValue = screen.getByTestId('no-value');
    const checkboxA = screen.getByTestId('checkbox-a');

    fireEvent.click(parent);

    expect(parent).toHaveAttribute('aria-checked', 'true');
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(noValue).toHaveAttribute('aria-checked', 'false');
    expect(noValue.nextElementSibling).toHaveAttribute('id', 'standalone');
  });

  it('lets a child without a value toggle its own state', async () => {
    await render(
      <CheckboxGroup allValues={['a']}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root data-testid="no-value" />
        <Checkbox.Root value="a" data-testid="checkbox-a" />
      </CheckboxGroup>,
    );

    const noValue = screen.getByTestId('no-value');
    expect(noValue).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(noValue);

    expect(noValue).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('checkbox-a')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'false');
  });

  it('unchecks a child whose value appears more than once in the group value', async () => {
    const handleValueChange = vi.fn();
    await render(
      <CheckboxGroup value={['a', 'a']} onValueChange={handleValueChange} allValues={allValues}>
        <Checkbox.Root parent />
        <Checkbox.Root value="a" data-testid="a" />
      </CheckboxGroup>,
    );

    expect(screen.getByTestId('a')).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByTestId('a'));

    expect(handleValueChange.mock.calls[0][0]).toEqual([]);
  });

  it('preserves initial state if mixed when parent is clicked', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="checkboxA" />
          <Checkbox.Root value="b" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    const checkboxes = screen
      .getAllByRole('checkbox')
      .filter((v) => v.getAttribute('data-parent') == null);
    const checkboxA = screen.getByTestId('checkboxA');
    const parent = screen.getByTestId('parent');

    fireEvent.click(checkboxA);

    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'mixed');

    fireEvent.click(parent);

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'true');
    });

    fireEvent.click(parent);

    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
    });

    fireEvent.click(parent);

    expect(parent).toHaveAttribute('aria-checked', 'mixed');
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    checkboxes.forEach((checkbox) => {
      expect(checkbox).toHaveAttribute('aria-checked', checkbox === checkboxA ? 'true' : 'false');
    });
  });

  it('returns to the mixed value in its original order', async () => {
    const onValueChange = vi.fn();
    await render(
      <CheckboxGroup defaultValue={['c', 'a']} onValueChange={onValueChange} allValues={allValues}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" />
        <Checkbox.Root value="b" />
        <Checkbox.Root value="c" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');

    fireEvent.click(parent);
    expect(onValueChange.mock.lastCall?.[0]).toEqual(allValues);

    fireEvent.click(parent);
    expect(onValueChange.mock.lastCall?.[0]).toEqual([]);

    fireEvent.click(parent);
    expect(onValueChange.mock.lastCall?.[0]).toEqual(['c', 'a']);
  });

  it('lets a parent checkbox cancel a parent-enabled group change', async () => {
    const handleValueChange = vi.fn();
    const handleParentChange = vi.fn((_, eventDetails: Checkbox.Root.ChangeEventDetails) => {
      eventDetails.cancel();
    });

    await render(
      <CheckboxGroup allValues={allValues} onValueChange={handleValueChange}>
        <Checkbox.Root parent data-testid="parent" onCheckedChange={handleParentChange} />
        <Checkbox.Root value="a" data-testid="checkboxA" />
        <Checkbox.Root value="b" data-testid="checkboxB" />
        <Checkbox.Root value="c" data-testid="checkboxC" />
      </CheckboxGroup>,
    );

    fireEvent.click(screen.getByTestId('parent'));

    expect(handleParentChange.mock.calls.length).toBe(1);
    expect(handleValueChange.mock.calls.length).toBe(0);
    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('checkboxA')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('checkboxB')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('checkboxC')).toHaveAttribute('aria-checked', 'false');
  });

  it('lets a child checkbox cancel a parent-enabled group change', async () => {
    const handleValueChange = vi.fn();
    const handleChildChange = vi.fn((_, eventDetails: Checkbox.Root.ChangeEventDetails) => {
      eventDetails.cancel();
    });

    await render(
      <CheckboxGroup allValues={allValues} onValueChange={handleValueChange}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="checkboxA" onCheckedChange={handleChildChange} />
        <Checkbox.Root value="b" />
        <Checkbox.Root value="c" />
      </CheckboxGroup>,
    );

    fireEvent.click(screen.getByTestId('checkboxA'));

    expect(handleChildChange.mock.calls.length).toBe(1);
    expect(handleValueChange.mock.calls.length).toBe(0);
    expect(screen.getByTestId('parent')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('checkboxA')).toHaveAttribute('aria-checked', 'false');
  });

  it('does not advance the parent toggle cycle when the group cancels a parent change', async () => {
    const handleValueChange = vi.fn((_, eventDetails: CheckboxGroup.ChangeEventDetails) => {
      eventDetails.cancel();
    });

    await render(
      <CheckboxGroup value={['a']} allValues={allValues} onValueChange={handleValueChange}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" />
        <Checkbox.Root value="b" />
        <Checkbox.Root value="c" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');

    // From a mixed state the parent proposes checking all, which the group cancels.
    fireEvent.click(parent);
    // A second click must propose checking all again rather than move on to none.
    fireEvent.click(parent);

    expect(handleValueChange).toHaveBeenCalledTimes(2);
    expect(handleValueChange.mock.calls[0][0]).toEqual(allValues);
    expect(handleValueChange.mock.calls[1][0]).toEqual(allValues);
  });

  it('does not remember a child change the group cancels', async () => {
    const handleValueChange = vi.fn((_, eventDetails: CheckboxGroup.ChangeEventDetails) => {
      eventDetails.cancel();
    });

    await render(
      <CheckboxGroup value={allValues} allValues={allValues} onValueChange={handleValueChange}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="checkboxA" />
        <Checkbox.Root value="b" />
        <Checkbox.Root value="c" />
      </CheckboxGroup>,
    );

    // Unchecking a child is canceled, so the parent must not remember it.
    fireEvent.click(screen.getByTestId('checkboxA'));
    // The parent still sees an all-checked group and toggles to none rather than proposing
    // to check everything again.
    fireEvent.click(screen.getByTestId('parent'));

    expect(handleValueChange).toHaveBeenCalledTimes(2);
    expect(handleValueChange.mock.calls[0][0]).toEqual(['b', 'c']);
    expect(handleValueChange.mock.calls[1][0]).toEqual([]);
  });

  it('handles unchecked disabled checkboxes', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" disabled data-testid="checkboxA" />
          <Checkbox.Root value="b" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    const parent = screen.getByTestId('parent');
    fireEvent.click(parent);

    expect(parent).toHaveAttribute('aria-checked', 'mixed');
    expect(screen.getByTestId('checkboxA')).toHaveAttribute('aria-checked', 'false');
  });

  it('handles checked disabled checkboxes', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>(['a']);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="checkboxA" disabled />
          <Checkbox.Root value="b" data-testid="checkboxB" />
          <Checkbox.Root value="c" />
        </CheckboxGroup>
      );
    }

    await render(<App />);

    const checkboxA = screen.getByTestId('checkboxA');
    const checkboxB = screen.getByTestId('checkboxB');
    const parent = screen.getByTestId('parent');

    fireEvent.click(parent);
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(checkboxB).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(parent);
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(checkboxB).toHaveAttribute('aria-checked', 'false');

    // Only the disabled checkbox is checked, which is as unchecked as the group gets.
    fireEvent.click(parent);
    expect(checkboxA).toHaveAttribute('aria-checked', 'true');
    expect(checkboxB).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps read-only checkboxes unchanged', async () => {
    function App(props: { readOnly: boolean }) {
      const [value, setValue] = React.useState<string[]>(['a']);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" readOnly={props.readOnly} data-testid="a" />
          <Checkbox.Root value="b" readOnly={props.readOnly} data-testid="b" />
          <Checkbox.Root value="c" data-testid="c" />
        </CheckboxGroup>
      );
    }

    const { rerender } = await render(<App readOnly />);
    const parent = screen.getByTestId('parent');

    fireEvent.click(parent);
    expect(getCheckedValues()).toEqual(['a', 'c']);
    expect(parent).toHaveAttribute('aria-checked', 'mixed');

    fireEvent.click(parent);
    expect(getCheckedValues()).toEqual(['a']);

    await rerender(<App readOnly={false} />);
    fireEvent.click(parent);
    expect(getCheckedValues()).toEqual(allValues);
  });

  describe('disabled child that leaves the tree', () => {
    const pending = new Promise<never>(() => {});
    function Suspender(props: { suspended: boolean; children: React.ReactNode }) {
      if (props.suspended) {
        throw pending;
      }
      return props.children;
    }

    function App(props: { hidden: 'no' | 'suspended' | 'unmounted' }) {
      const [value, setValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={['a', 'b']}>
          <Checkbox.Root parent data-testid="parent" />
          <Checkbox.Root value="a" data-testid="a" />
          <React.Suspense fallback={<span data-testid="fallback" />}>
            <Suspender suspended={props.hidden === 'suspended'}>
              {props.hidden !== 'unmounted' && <Checkbox.Root value="b" disabled data-testid="b" />}
            </Suspender>
          </React.Suspense>
        </CheckboxGroup>
      );
    }

    it.each([
      { name: 'keeps it unchecked while Suspense hides it', hidden: 'suspended', checked: 'false' },
      { name: 'checks its value once it unmounts', hidden: 'unmounted', checked: 'true' },
    ] as const)('$name', async ({ hidden, checked }) => {
      const { rerender } = await render(<App hidden="no" />);
      const parent = screen.getByTestId('parent');
      const childId = screen.getByTestId('b').id;
      expect(parent.getAttribute('aria-controls')).toContain(childId);

      await rerender(<App hidden={hidden} />);
      expect(screen.queryByTestId('fallback') != null).toBe(hidden === 'suspended');
      expect(parent.getAttribute('aria-controls')).not.toContain(childId);

      fireEvent.click(parent);
      expect(screen.getByTestId('a')).toHaveAttribute('aria-checked', 'true');

      await rerender(<App hidden="no" />);
      expect(screen.getByTestId('b')).toHaveAttribute('aria-checked', checked);
    });
  });

  function getCheckedValues(values = allValues) {
    return values.filter(
      (value) => screen.getByTestId(value).getAttribute('aria-checked') === 'true',
    );
  }

  describe('child disabled after the parent was clicked', () => {
    function App(props: { initialValue: string[]; disabledValue?: string }) {
      const [value, setValue] = React.useState(props.initialValue);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
          <Checkbox.Root parent data-testid="parent" />
          {allValues.map((v) => (
            <Checkbox.Root key={v} value={v} disabled={v === props.disabledValue} data-testid={v} />
          ))}
        </CheckboxGroup>
      );
    }

    it('keeps it checked when it was disabled after checking all', async () => {
      const { rerender } = await render(<App initialValue={[]} />);

      const parent = screen.getByTestId('parent');

      fireEvent.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await rerender(<App initialValue={[]} disabledValue="a" />);
      fireEvent.click(parent);

      expect(getCheckedValues()).toEqual(['a']);
    });

    it('keeps it unchecked when it was disabled after unchecking all', async () => {
      const { rerender } = await render(<App initialValue={['a']} />);

      const parent = screen.getByTestId('parent');

      fireEvent.click(parent);
      fireEvent.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await rerender(<App initialValue={['a']} disabledValue="a" />);
      fireEvent.click(parent);

      expect(getCheckedValues()).toEqual(['b', 'c']);
    });

    it('returns to the mixed value around it', async () => {
      const { rerender } = await render(<App initialValue={['a']} />);

      const parent = screen.getByTestId('parent');

      fireEvent.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await rerender(<App initialValue={['a']} disabledValue="b" />);
      fireEvent.click(parent);
      expect(getCheckedValues()).toEqual(['b']);

      fireEvent.click(parent);
      expect(getCheckedValues()).toEqual(['a', 'b']);
    });
  });

  it.each([
    { name: 'disabled one first', disabledFirst: true },
    { name: 'disabled one last', disabledFirst: false },
  ])(
    'keeps a value checked while any checkbox sharing it is disabled ($name)',
    async ({ disabledFirst }) => {
      const disabledB = <Checkbox.Root value="b" disabled data-testid="disabled-b" />;
      await render(
        <CheckboxGroup defaultValue={['b']} allValues={['a', 'b']}>
          <Checkbox.Root parent data-testid="parent" />
          {disabledFirst && disabledB}
          <Checkbox.Root value="a" data-testid="a" />
          <Checkbox.Root value="b" data-testid="b" />
          {!disabledFirst && disabledB}
        </CheckboxGroup>,
      );

      const parent = screen.getByTestId('parent');
      fireEvent.click(parent);
      expect(screen.getByTestId('a')).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(parent);

      expect(screen.getByTestId('a')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByTestId('disabled-b')).toHaveAttribute('aria-checked', 'true');
    },
  );

  it('checks every child once a child is enabled after checking all from an empty group', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>([]);
      const [enabled, setEnabled] = React.useState(false);
      return (
        <div>
          <button onClick={() => setEnabled(true)}>enable</button>
          <CheckboxGroup value={value} onValueChange={setValue} allValues={allValues}>
            <Checkbox.Root parent data-testid="parent" />
            <Checkbox.Root value="a" data-testid="a" />
            <Checkbox.Root value="b" data-testid="b" />
            <Checkbox.Root value="c" data-testid="c" disabled={!enabled} />
          </CheckboxGroup>
        </div>
      );
    }

    const { user } = await render(<App />);

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    expect(getCheckedValues()).toEqual(['a', 'b']);

    await user.click(screen.getByRole('button', { name: 'enable' }));
    expect(screen.getByTestId('c')).not.toHaveAttribute('data-disabled');

    await user.click(parent);
    expect(getCheckedValues()).toEqual(allValues);
  });

  it('checks every remaining child after unchecking all and the list shrinks', async () => {
    function App() {
      const [value, setValue] = React.useState<string[]>(allValues);
      const [values, setValues] = React.useState(allValues);
      return (
        <div>
          <button onClick={() => setValues(['a', 'b'])}>shrink</button>
          <CheckboxGroup value={value} onValueChange={setValue} allValues={values}>
            <Checkbox.Root parent data-testid="parent" />
            {values.map((v) => (
              <Checkbox.Root key={v} value={v} data-testid={v} />
            ))}
          </CheckboxGroup>
        </div>
      );
    }

    const { user } = await render(<App />);

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    expect(getCheckedValues()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'shrink' }));
    expect(screen.queryByTestId('c')).toBe(null);

    await user.click(parent);
    expect(parent).toHaveAttribute('aria-checked', 'true');
    expect(getCheckedValues(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('checks every child after unchecking all and the list grows', async () => {
    function App() {
      const [value, setValue] = React.useState(['a', 'b']);
      const [values, setValues] = React.useState(['a', 'b']);
      return (
        <div>
          <button onClick={() => setValues(allValues)}>grow</button>
          <CheckboxGroup value={value} onValueChange={setValue} allValues={values}>
            <Checkbox.Root parent data-testid="parent" />
            {values.map((v) => (
              <Checkbox.Root key={v} value={v} data-testid={v} />
            ))}
          </CheckboxGroup>
        </div>
      );
    }

    const { user } = await render(<App />);

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    expect(getCheckedValues(['a', 'b'])).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'grow' }));
    expect(getCheckedValues()).toEqual([]);

    await user.click(parent);
    expect(getCheckedValues()).toEqual(allValues);
  });

  it('unchecks every child once a disabled checked child is enabled after checking all', async () => {
    function App() {
      const [enabled, setEnabled] = React.useState(false);
      return (
        <div>
          <button onClick={() => setEnabled(true)}>enable</button>
          <CheckboxGroup defaultValue={['c']} allValues={allValues}>
            <Checkbox.Root parent data-testid="parent" />
            <Checkbox.Root value="a" data-testid="a" />
            <Checkbox.Root value="b" data-testid="b" />
            <Checkbox.Root value="c" data-testid="c" disabled={!enabled} />
          </CheckboxGroup>
        </div>
      );
    }

    const { user } = await render(<App />);

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    expect(getCheckedValues()).toEqual(allValues);

    await user.click(screen.getByRole('button', { name: 'enable' }));
    expect(screen.getByTestId('c')).not.toHaveAttribute('data-disabled');

    await user.click(parent);
    expect(getCheckedValues()).toEqual([]);

    await user.click(parent);
    expect(getCheckedValues()).toEqual(['c']);
  });

  it('cycles an uncontrolled group through all, none and the mixed value', async () => {
    const { user } = await render(
      <CheckboxGroup defaultValue={['a']} allValues={allValues}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="a" />
        <Checkbox.Root value="b" data-testid="b" />
        <Checkbox.Root value="c" data-testid="c" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');
    expect(parent).toHaveAttribute('aria-checked', 'mixed');

    await user.click(parent);
    expect(getCheckedValues()).toEqual(allValues);

    await user.click(parent);
    expect(getCheckedValues()).toEqual([]);

    await user.click(parent);
    expect(getCheckedValues()).toEqual(['a']);
  });

  it('checks every child after a child is checked and unchecked following a full cycle', async () => {
    const { user } = await render(
      <CheckboxGroup defaultValue={['a']} allValues={allValues}>
        <Checkbox.Root parent data-testid="parent" />
        <Checkbox.Root value="a" data-testid="a" />
        <Checkbox.Root value="b" data-testid="b" />
        <Checkbox.Root value="c" data-testid="c" />
      </CheckboxGroup>,
    );

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    await user.click(parent);
    expect(getCheckedValues()).toEqual([]);

    await user.click(screen.getByTestId('b'));
    await user.click(screen.getByTestId('b'));
    expect(getCheckedValues()).toEqual([]);

    await user.click(parent);
    expect(getCheckedValues()).toEqual(allValues);
  });

  it('returns to the mixed value after a child change is canceled', async () => {
    function App() {
      const [value, setValue] = React.useState(['a']);
      const [canceling, setCanceling] = React.useState(false);
      return (
        <div>
          <button onClick={() => setCanceling((prev) => !prev)}>toggle canceling</button>
          <CheckboxGroup
            value={value}
            onValueChange={(nextValue, eventDetails) => {
              if (canceling) {
                eventDetails.cancel();
              } else {
                setValue(nextValue);
              }
            }}
            allValues={allValues}
          >
            <Checkbox.Root parent data-testid="parent" />
            <Checkbox.Root value="a" data-testid="a" />
            <Checkbox.Root value="b" data-testid="b" />
            <Checkbox.Root value="c" data-testid="c" />
          </CheckboxGroup>
        </div>
      );
    }

    const { user } = await render(<App />);

    const parent = screen.getByTestId('parent');

    await user.click(parent);
    await user.click(parent);
    expect(getCheckedValues()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
    await user.click(screen.getByTestId('b'));
    expect(getCheckedValues()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
    await user.click(parent);
    expect(getCheckedValues()).toEqual(['a']);
  });

  describe('value changed from outside', () => {
    function App(props: {
      outsideValue?: string[];
      otherOutsideValue?: string[];
      disabledValues?: string[];
      keepDisabled?: string;
    }) {
      const [value, setValue] = React.useState<string[]>([]);
      const [canceling, setCanceling] = React.useState(false);
      // A ref, so toggling it doesn't rerender the group.
      const ignoringRef = React.useRef(false);
      const [enabled, setEnabled] = React.useState(false);
      const [indeterminate, setIndeterminate] = React.useState(false);
      return (
        <div>
          <button
            onClick={() => {
              ignoringRef.current = !ignoringRef.current;
            }}
          >
            toggle ignoring
          </button>
          <button onClick={() => setValue(props.outsideValue ?? [])}>set outside</button>
          <button onClick={() => setIndeterminate((prev) => !prev)}>toggle indeterminate</button>
          <button onClick={() => setValue(props.otherOutsideValue ?? [])}>set other outside</button>
          <button onClick={() => setValue([])}>clear outside</button>
          <button onClick={() => setCanceling((prev) => !prev)}>toggle canceling</button>
          <button onClick={() => setEnabled(true)}>enable all</button>
          <CheckboxGroup
            value={value}
            onValueChange={(nextValue, eventDetails) => {
              if (canceling) {
                eventDetails.cancel();
              } else if (!ignoringRef.current) {
                setValue(nextValue);
              }
            }}
            allValues={allValues}
          >
            <Checkbox.Root parent indeterminate={indeterminate} data-testid="parent" />
            {allValues.map((v) => (
              <Checkbox.Root
                key={v}
                value={v}
                disabled={
                  props.disabledValues?.includes(v) && (!enabled || v === props.keepDisabled)
                }
                data-testid={v}
              />
            ))}
          </CheckboxGroup>
        </div>
      );
    }

    it.each([
      { name: 'with nothing clicked', clicked: [], before: [], outsideValue: ['a'] },
      {
        name: 'after another child was clicked',
        clicked: ['a'],
        before: ['a'],
        outsideValue: ['b'],
      },
      {
        name: 'after the parent checked all',
        clicked: ['a', 'parent'],
        before: allValues,
        outsideValue: ['b'],
      },
      {
        name: 'after the parent unchecked all',
        clicked: ['a', 'parent', 'parent'],
        before: [],
        outsideValue: ['b'],
      },
    ])('returns to a mixed value set $name', async ({ clicked, before, outsideValue }) => {
      const { user } = await render(<App outsideValue={outsideValue} />);

      const parent = screen.getByTestId('parent');

      for (const id of clicked) {
        // eslint-disable-next-line no-await-in-loop
        await user.click(screen.getByTestId(id));
      }
      expect(getCheckedValues()).toEqual(before);

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(parent).toHaveAttribute('aria-checked', 'mixed');
      expect(getCheckedValues()).toEqual(outsideValue);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(parent).toHaveAttribute('aria-checked', 'mixed');
      expect(getCheckedValues()).toEqual(outsideValue);
    });

    it('unchecks every child after all of them were checked from outside', async () => {
      const { user } = await render(<App outsideValue={allValues} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      expect(parent).toHaveAttribute('aria-checked', 'mixed');

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(parent).toHaveAttribute('aria-checked', 'true');
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(parent).toHaveAttribute('aria-checked', 'false');
      expect(getCheckedValues()).toEqual([]);
    });

    it('keeps the cycle when the same values are set from outside in another order', async () => {
      const { user } = await render(<App outsideValue={['c', 'b', 'a']} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(parent).toHaveAttribute('aria-checked', 'true');

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a']);
    });

    it('returns to the second of two mixed values set from outside', async () => {
      const { user } = await render(<App outsideValue={['b']} otherOutsideValue={['c']} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      await user.click(parent);
      await user.click(screen.getByRole('button', { name: 'set outside' }));
      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(screen.getByRole('button', { name: 'set other outside' }));
      expect(getCheckedValues()).toEqual(['c']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['c']);
    });

    it('keeps a disabled child checked from outside while toggling the others', async () => {
      const { user } = await render(<App outsideValue={['c']} disabledValues={['b', 'c']} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(getCheckedValues()).toEqual(['c']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a', 'c']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['c']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a', 'c']);
    });

    it('checks every child once a child is enabled after checking all around a disabled checked one', async () => {
      const { user } = await render(
        <App outsideValue={['a']} disabledValues={['a', 'c']} keepDisabled="a" />,
      );

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a', 'b']);

      await user.click(screen.getByRole('button', { name: 'enable all' }));
      expect(screen.getByTestId('c')).not.toHaveAttribute('data-disabled');

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);
    });

    it('does not return to a mixed value that was cleared from outside', async () => {
      const { user } = await render(<App />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      expect(getCheckedValues()).toEqual(['a']);

      await user.click(screen.getByRole('button', { name: 'clear outside' }));
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);
    });

    it('treats an outside value after a canceled change as a new mixed value', async () => {
      const { user } = await render(<App outsideValue={['b']} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(getCheckedValues()).toEqual(['b']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['b']);
    });

    it('treats an outside value after an ignored change as a new mixed value', async () => {
      const { user } = await render(<App outsideValue={['b']} />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByRole('button', { name: 'toggle ignoring' }));
      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'toggle ignoring' }));
      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(getCheckedValues()).toEqual(['b']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['b']);
    });

    it('keeps the mixed value when a forced indeterminate change is canceled', async () => {
      const { user } = await render(<App />);

      const parent = screen.getByTestId('parent');

      await user.click(screen.getByTestId('a'));
      await user.click(parent);
      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'toggle indeterminate' }));
      expect(parent).toHaveAttribute('aria-checked', 'mixed');
      await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'toggle canceling' }));
      await user.click(screen.getByRole('button', { name: 'toggle indeterminate' }));
      expect(parent).toHaveAttribute('aria-checked', 'false');

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a']);
    });
  });

  describe('value stored by onValueChange', () => {
    function App(props: {
      defaultValue?: string[];
      sync?: boolean;
      deferred?: boolean;
      derived?: boolean;
      exclude?: string;
    }) {
      const [value, setValue] = React.useState<string[]>(props.defaultValue ?? []);
      const [, rerender] = React.useReducer((count: number) => count + 1, 0);
      const deferredRef = React.useRef<string[][]>([]);
      return (
        <div>
          <button onClick={() => setValue(deferredRef.current.shift()!)}>land</button>
          <button onClick={() => setValue(['b'])}>set outside</button>
          <button onClick={rerender}>rerender</button>
          <CheckboxGroup
            value={props.derived ? [...value] : value}
            onValueChange={(nextValue) => {
              if (props.deferred) {
                deferredRef.current.push(nextValue);
              } else if (props.sync) {
                ReactDOM.flushSync(() => setValue(nextValue));
              } else {
                setValue(nextValue.filter((v) => v !== props.exclude));
              }
            }}
            allValues={allValues}
          >
            <Checkbox.Root parent data-testid="parent" />
            <Checkbox.Root value="a" data-testid="a" />
            <Checkbox.Root value="b" data-testid="b" />
            <Checkbox.Root value="c" data-testid="c" />
          </CheckboxGroup>
        </div>
      );
    }

    it('keeps the cycle when a change is landed synchronously', async () => {
      const { user } = await render(<App sync defaultValue={['a']} />);

      const parent = screen.getByTestId('parent');

      await user.click(parent);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a']);
    });

    it('keeps the cycle when the handler filters the value', async () => {
      const { user } = await render(<App exclude="c" defaultValue={['a']} />);

      const parent = screen.getByTestId('parent');

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a', 'b']);

      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      expect(getCheckedValues()).toEqual(['a']);
    });

    it.each([
      { name: 'an empty', value: [], requested: allValues },
      { name: 'a full', value: allValues, requested: [] },
      { name: 'a mixed', value: ['a'], requested: allValues },
    ])(
      'retries a parent change when $name group keeps the same selection in a new array',
      async ({ value, requested }) => {
        const onValueChange = vi.fn();
        function Group() {
          const [selection, setSelection] = React.useState(value);
          return (
            <CheckboxGroup
              value={selection}
              allValues={allValues}
              onValueChange={(nextValue) => {
                onValueChange(nextValue);
                setSelection(onValueChange.mock.calls.length === 1 ? [...selection] : nextValue);
              }}
            >
              <Checkbox.Root parent data-testid="parent" />
              {allValues.map((v) => (
                <Checkbox.Root key={v} value={v} data-testid={v} />
              ))}
            </CheckboxGroup>
          );
        }

        const { user } = await render(<Group />);
        const parent = screen.getByTestId('parent');

        expect(getCheckedValues()).toEqual(value);
        await user.click(parent);
        expect(onValueChange.mock.lastCall?.[0]).toEqual(requested);
        expect(getCheckedValues()).toEqual(value);

        await user.click(parent);
        expect(onValueChange).toHaveBeenCalledTimes(2);
        expect(onValueChange.mock.lastCall?.[0]).toEqual(requested);
        expect(getCheckedValues()).toEqual(requested);
      },
    );

    it('keeps a child change that lands after the parent was clicked', async () => {
      const { user } = await render(<App deferred />);

      const parent = screen.getByTestId('parent');
      const land = screen.getByRole('button', { name: 'land' });

      await user.click(screen.getByTestId('a'));
      await user.click(parent);
      expect(getCheckedValues()).toEqual([]);

      await user.click(land);
      await user.click(land);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(parent);
      await user.click(land);
      expect(getCheckedValues()).toEqual([]);

      await user.click(parent);
      await user.click(land);
      expect(getCheckedValues()).toEqual(['a']);
    });

    it('returns to a mixed value set from outside while changes are deferred', async () => {
      const { user } = await render(<App deferred />);

      const parent = screen.getByTestId('parent');
      const land = screen.getByRole('button', { name: 'land' });

      await user.click(parent);
      await user.click(land);
      expect(getCheckedValues()).toEqual(allValues);

      await user.click(screen.getByRole('button', { name: 'set outside' }));
      expect(getCheckedValues()).toEqual(['b']);

      for (const checkedValues of [allValues, [], ['b']]) {
        // eslint-disable-next-line no-await-in-loop
        await user.click(parent);
        // eslint-disable-next-line no-await-in-loop
        await user.click(land);
        expect(getCheckedValues()).toEqual(checkedValues);
      }
    });

    it('keeps the cycle when a derived value rerenders before a deferred change lands', async () => {
      const { user } = await render(<App deferred derived />);

      const parent = screen.getByTestId('parent');
      const land = screen.getByRole('button', { name: 'land' });
      const rerender = screen.getByRole('button', { name: 'rerender' });

      await user.click(screen.getByTestId('a'));
      await user.click(land);
      expect(getCheckedValues()).toEqual(['a']);

      for (const checkedValues of [allValues, [], ['a']]) {
        // eslint-disable-next-line no-await-in-loop
        await user.click(parent);
        // eslint-disable-next-line no-await-in-loop
        await user.click(rerender);
        // eslint-disable-next-line no-await-in-loop
        await user.click(land);
        expect(getCheckedValues()).toEqual(checkedValues);
      }
    });
  });

  describe('allValues set after mount', () => {
    function App(props: { allValues?: string[] | undefined; showParent?: boolean | undefined }) {
      const [value, setValue] = React.useState<string[]>(['a', 'b']);
      return (
        <CheckboxGroup value={value} onValueChange={setValue} allValues={props.allValues}>
          {props.showParent !== false && <Checkbox.Root parent data-testid="parent" />}
          <Checkbox.Root value="a" data-testid="a" />
          <Checkbox.Root value="b" data-testid="b" />
        </CheckboxGroup>
      );
    }

    it('checks a mounted parent once every child is checked', async () => {
      const { rerender } = await render(<App />);
      const parent = screen.getByTestId('parent');
      expect(getCheckedValues(['a', 'b'])).toEqual(['a', 'b']);
      expect(parent).toHaveAttribute('aria-checked', 'false');

      await rerender(<App allValues={['a', 'b']} />);

      expect(parent).toHaveAttribute('aria-checked', 'true');
    });

    it('returns to a child selection made before the parent was added', async () => {
      const { rerender, user } = await render(<App showParent={false} />);
      await user.click(screen.getByTestId('b'));
      expect(getCheckedValues(['a', 'b'])).toEqual(['a']);

      await rerender(<App allValues={['a', 'b']} />);
      const parent = screen.getByTestId('parent');

      await user.click(parent);
      expect(getCheckedValues(['a', 'b'])).toEqual(['a', 'b']);
      await user.click(parent);
      expect(getCheckedValues(['a', 'b'])).toEqual([]);
      await user.click(parent);
      expect(getCheckedValues(['a', 'b'])).toEqual(['a']);
    });
  });

  describe('nested group', () => {
    const nestedValues = ['n1', 'n2'];
    const leaves = ['x', 'y', 'n1', 'n2'];

    // The nested group's parent stands for the outer group's `nested` value, as in the docs demo.
    function App() {
      const [outerValue, setOuterValue] = React.useState<string[]>([]);
      const [nestedValue, setNestedValue] = React.useState<string[]>([]);
      return (
        <CheckboxGroup
          value={outerValue}
          onValueChange={(value) => {
            if (value.includes('nested')) {
              setNestedValue(nestedValues);
            } else if (nestedValue.length === nestedValues.length) {
              setNestedValue([]);
            }
            setOuterValue(value);
          }}
          allValues={['x', 'nested', 'y']}
        >
          <Checkbox.Root
            parent
            indeterminate={nestedValue.length > 0 && nestedValue.length !== nestedValues.length}
            data-testid="outer-parent"
          />
          <Checkbox.Root value="x" data-testid="x" />
          <Checkbox.Root value="y" data-testid="y" />
          <CheckboxGroup
            value={nestedValue}
            onValueChange={(value) => {
              if (value.length === nestedValues.length) {
                setOuterValue((prev) => Array.from(new Set([...prev, 'nested'])));
              } else {
                setOuterValue((prev) => prev.filter((v) => v !== 'nested'));
              }
              setNestedValue(value);
            }}
            allValues={nestedValues}
          >
            <Checkbox.Root parent data-testid="nested-parent" />
            <Checkbox.Root value="n1" data-testid="n1" />
            <Checkbox.Root value="n2" data-testid="n2" />
          </CheckboxGroup>
        </CheckboxGroup>
      );
    }

    it.each([
      {
        name: 'outer parent returns to the value set by the nested parent',
        clicked: ['nested-parent'],
        before: ['n1', 'n2'],
        expected: [leaves, [], ['n1', 'n2']],
      },
      {
        // Checking all lands on the value the outer parent last produced.
        name: 'outer parent checks all after a nested child is unchecked twice',
        clicked: ['outer-parent', 'n1', 'outer-parent', 'n1'],
        before: ['x', 'y', 'n2'],
        expected: [leaves],
      },
      {
        // The nested group appends its value, so the outer value comes back in another order.
        name: 'outer parent returns to its mixed value after a nested child is unchecked and checked',
        clicked: ['x', 'outer-parent', 'n1', 'n1'],
        before: leaves,
        expected: [[], ['x']],
      },
      {
        name: 'outer parent checks all after a nested child is checked following a full cycle',
        clicked: ['x', 'outer-parent', 'outer-parent', 'n1'],
        before: ['n1'],
        expected: [leaves, [], leaves],
      },
    ])('$name', async ({ clicked, before, expected }) => {
      const { user } = await render(<App />);

      for (const id of clicked) {
        // eslint-disable-next-line no-await-in-loop
        await user.click(screen.getByTestId(id));
      }
      expect(getCheckedValues(leaves)).toEqual(before);

      for (const checkedLeaves of expected) {
        // eslint-disable-next-line no-await-in-loop
        await user.click(screen.getByTestId('outer-parent'));
        expect(getCheckedValues(leaves)).toEqual(checkedLeaves);
      }
    });
  });
});
