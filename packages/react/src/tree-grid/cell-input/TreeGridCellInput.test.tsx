import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { TreeGrid } from '..';
import { SingleRowTree } from '../utils/test-utils';

const { render } = createRenderer();

function press(element: HTMLElement, key: string) {
  fireEvent.keyDown(element, { key });
}

describe('<TreeGrid.CellInput />', () => {
  it.each([
    ['ltr', 'ArrowRight', 'ArrowLeft'],
    ['rtl', 'ArrowLeft', 'ArrowRight'],
  ] as const)(
    'keeps the horizontal arrows in %s until the caret reaches the edge of the text',
    async (direction, nextKey, previousKey) => {
      await render(
        <SingleRowTree direction={direction}>
          <TreeGrid.CellInput
            aria-label="Name"
            data-testid="input"
            defaultValue="Notes"
            dir={direction}
          />
          <TreeGrid.CellButton data-testid="action">Action</TreeGrid.CellButton>
        </SingleRowTree>,
      );

      const input = screen.getByTestId('input') as HTMLInputElement;
      act(() => input.focus());
      input.setSelectionRange(2, 2);
      for (const key of [nextKey, previousKey, 'Home', 'End', 'm', ' ']) {
        expect(fireEvent.keyDown(input, { key })).toBe(true);
      }
      input.setSelectionRange(5, 5);
      expect(fireEvent.keyDown(input, { key: nextKey, shiftKey: true })).toBe(true);
      input.setSelectionRange(0, 5);
      expect(fireEvent.keyDown(input, { key: nextKey })).toBe(true);
      expect(input).toHaveFocus();

      input.setSelectionRange(5, 5);
      press(input, nextKey);
      expect(screen.getByTestId('action')).toHaveFocus();

      act(() => input.focus());
      input.setSelectionRange(0, 0);
      press(input, previousKey);
      expect(screen.getByTestId('row-documents')).toHaveFocus();
    },
  );

  it('follows the text direction of an input whose direction differs from the tree', async () => {
    await render(
      <SingleRowTree direction="rtl">
        <TreeGrid.CellInput aria-label="Name" data-testid="input" defaultValue="abc" dir="ltr" />
        <TreeGrid.CellButton data-testid="action">Action</TreeGrid.CellButton>
      </SingleRowTree>,
    );

    const input = screen.getByTestId('input') as HTMLInputElement;
    act(() => input.focus());
    input.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
    input.setSelectionRange(3, 3);
    expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
    expect(input).toHaveFocus();

    press(input, 'ArrowRight');
    expect(screen.getByTestId('row-documents')).toHaveFocus();

    act(() => input.focus());
    input.setSelectionRange(0, 0);
    press(input, 'ArrowLeft');
    expect(screen.getByTestId('action')).toHaveFocus();
  });

  // Email and number inputs hide their caret, so the arrows always move it.
  it.each([{ type: 'email' }, { type: 'number' }, { type: 'range' }])(
    'keeps the horizontal arrows in a $type input',
    async ({ type }) => {
      await render(
        <SingleRowTree>
          <TreeGrid.CellInput type={type} aria-label="Value" data-testid="input" />
          <TreeGrid.CellButton data-testid="action">Action</TreeGrid.CellButton>
        </SingleRowTree>,
      );

      const input = screen.getByTestId('input');
      act(() => input.focus());

      expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
      expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
      expect(input).toHaveFocus();
    },
  );

  it('moves between items with the vertical arrows from a single-line input', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput aria-label="Name" data-testid="input" />
      </SingleRowTree>,
    );

    const input = screen.getByTestId('input');
    act(() => input.focus());
    press(input, 'ArrowDown');

    expect(screen.getByTestId('row-music')).toHaveFocus();
  });

  it('keeps the vertical arrows in an input with suggestions', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput list="suggestions" aria-label="Name" data-testid="input" />
        <datalist id="suggestions">
          <option value="Notes" />
        </datalist>
      </SingleRowTree>,
    );

    const input = screen.getByTestId('input');
    act(() => input.focus());
    expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
    expect(input).toHaveFocus();
  });

  it('keeps the vertical arrows in a number input', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput type="number" aria-label="Count" data-testid="input" />
      </SingleRowTree>,
    );

    const input = screen.getByTestId('input');
    act(() => input.focus());
    expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
    expect(input).toHaveFocus();
  });

  it('keeps a disabled input focusable and in the navigation by default', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput
          disabled
          required
          readOnly={false}
          aria-label="Name"
          data-testid="input"
          defaultValue="Notes"
        />
        <TreeGrid.CellButton data-testid="action">Action</TreeGrid.CellButton>
      </SingleRowTree>,
    );

    const row = screen.getByTestId('row-documents');
    const input = screen.getByTestId<HTMLInputElement>('input');
    expect(input.disabled).toBe(false);
    expect(input.readOnly).toBe(true);
    expect(input.willValidate).toBe(false);
    expect(input).toHaveAttribute('aria-disabled', 'true');
    expect(input).toHaveAttribute('data-disabled');
    expect(input).toHaveAttribute('data-focusable');

    act(() => row.focus());
    press(row, 'ArrowRight');
    expect(input).toHaveFocus();
    expect(fireEvent.keyDown(input, { key: 'm' })).toBe(false);
    expect(fireEvent.pointerDown(input)).toBe(false);
    expect(fireEvent.drop(input)).toBe(false);

    // An enabled input keeps End to move its caret.
    press(input, 'End');
    expect(screen.getByTestId('action')).toHaveFocus();
  });

  it.each([
    { name: 'disabled', disabled: true, expected: false },
    { name: 'enabled', disabled: false, expected: true },
  ])('calls the handlers of a $name checkbox input', async ({ disabled, expected }) => {
    const onClick = vi.fn();
    function Example() {
      const [checked, setChecked] = React.useState(false);
      return (
        <SingleRowTree>
          <TreeGrid.CellInput
            type="checkbox"
            disabled={disabled}
            checked={checked}
            onChange={(event) => setChecked(event.currentTarget.checked)}
            onClick={onClick}
            aria-label="Done"
            data-testid="input"
          />
          <output data-testid="state">{String(checked)}</output>
        </SingleRowTree>
      );
    }
    const { user } = await render(<Example />);

    expect(screen.getByTestId('state').textContent).toBe('false');
    await user.click(screen.getByTestId('input'));

    expect(screen.getByTestId('state').textContent).toBe(String(expected));
    expect(onClick).toHaveBeenCalledTimes(expected ? 1 : 0);
  });

  it.each([
    { name: 'disabled', disabled: true, valid: true },
    { name: 'enabled', disabled: false, valid: false },
  ])('validates a required checkbox input only while $name', async ({ disabled, valid }) => {
    await render(
      <form data-testid="form">
        <SingleRowTree>
          <TreeGrid.CellInput type="checkbox" required disabled={disabled} aria-label="Done" />
        </SingleRowTree>
      </form>,
    );

    expect(screen.getByTestId<HTMLFormElement>('form').checkValidity()).toBe(valid);
  });

  it('skips a disabled input that is not focusable', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput
          disabled
          focusableWhenDisabled={false}
          aria-label="Name"
          data-testid="input"
        />
        <TreeGrid.CellButton data-testid="action">Action</TreeGrid.CellButton>
      </SingleRowTree>,
    );

    const row = screen.getByTestId('row-documents');
    const input = screen.getByTestId<HTMLInputElement>('input');
    expect(input.disabled).toBe(true);
    expect(input).not.toHaveAttribute('aria-disabled');
    expect(input).not.toHaveAttribute('data-focusable');

    act(() => row.focus());
    press(row, 'ArrowRight');
    expect(screen.getByTestId('action')).toHaveFocus();
  });

  it('returns to the row with Escape unless a search field has a value', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellInput type="search" aria-label="Search" data-testid="input" />
      </SingleRowTree>,
    );

    const input = screen.getByTestId('input');
    act(() => input.focus());
    fireEvent.change(input, { target: { value: 'notes' } });
    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(true);
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: '' } });
    press(input, 'Escape');
    expect(screen.getByTestId('row-documents')).toHaveFocus();
  });
});
