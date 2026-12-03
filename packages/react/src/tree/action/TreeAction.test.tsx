import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer, waitSingleFrame } from '#test-utils';
import { AlertDialog } from '../../alert-dialog';
import { Button } from '../../button';
import { Combobox } from '../../combobox';
import { Popover } from '../../popover';
import { Tree } from '..';
import type { TreeDefaultItem } from '../store/types';
import { FLAT_ITEMS, SingleRowTree } from '../grid/utils/test-utils';
import type { Item } from '../grid/utils/test-utils';

const { render } = createRenderer();

function press(element: Element, key: string) {
  fireEvent.keyDown(element, { key });
}

describe('<Tree.Action />', () => {
  it('renders a grid cell', async () => {
    await render(
      <SingleRowTree>
        <Tree.Action data-testid="cell">
          <button type="button">Edit</button>
        </Tree.Action>
      </SingleRowTree>,
    );

    expect(screen.getByTestId('cell')).toHaveAttribute('role', 'gridcell');
    expect(screen.getByRole('gridcell', { name: 'Edit' })).toBe(screen.getByTestId('cell'));
  });

  it('marks the cell disabled while its item is disabled', async () => {
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={[{ id: 'docs', label: 'Docs', disabled: true }, FLAT_ITEMS[1]]}>
          <Tree.List>
            {(item: TreeDefaultItem) => (
              <Tree.Item itemId={item.id}>
                <Tree.Summary>{item.label}</Tree.Summary>
                <Tree.Action
                  data-testid={`cell-${item.id}`}
                  className={(state) => (state.disabled ? 'disabled' : undefined)}
                >
                  <button type="button">Edit</button>
                </Tree.Action>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );

    expect(screen.getByTestId('cell-docs')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('cell-docs')).toHaveClass('disabled');
    expect(screen.getByTestId('cell-music')).not.toHaveAttribute('data-disabled');
  });

  it('is announced as disabled while it takes focus in place of its disabled control', async () => {
    await render(
      <SingleRowTree>
        <Tree.Action data-testid="disabled-cell">
          <button type="button" disabled>
            Delete
          </button>
        </Tree.Action>
        <Tree.Action data-testid="empty-cell" />
      </SingleRowTree>,
    );

    const disabledCell = screen.getByTestId('disabled-cell');
    const emptyCell = screen.getByTestId('empty-cell');
    act(() => screen.getByTestId('row-documents').focus());
    press(screen.getByTestId('row-documents'), 'ArrowRight');
    expect(disabledCell).not.toHaveAttribute('aria-disabled');

    press(screen.getByTestId('summary-documents'), 'ArrowRight');
    expect(disabledCell).toHaveFocus();
    expect(disabledCell).toHaveAttribute('aria-disabled', 'true');

    press(disabledCell, 'ArrowRight');
    expect(emptyCell).toHaveFocus();
    expect(emptyCell).not.toHaveAttribute('aria-disabled');
    expect(disabledCell).not.toHaveAttribute('aria-disabled');
  });

  it('updates the disabled announcement while the cell keeps focus', async () => {
    function Retry({ disabled }: { disabled: boolean }) {
      return (
        <SingleRowTree>
          <Tree.Action data-testid="cell">
            <button type="button" disabled={disabled}>
              Retry
            </button>
          </Tree.Action>
        </SingleRowTree>
      );
    }
    const { setProps } = await render(<Retry disabled />);

    const cell = screen.getByTestId('cell');
    act(() => screen.getByTestId('row-documents').focus());
    press(screen.getByTestId('row-documents'), 'ArrowRight');
    press(screen.getByTestId('summary-documents'), 'ArrowRight');
    expect(cell).toHaveFocus();
    expect(cell).toHaveAttribute('aria-disabled', 'true');

    await setProps({ disabled: false });
    await waitSingleFrame();
    expect(cell).toHaveFocus();
    expect(cell).not.toHaveAttribute('aria-disabled');

    await setProps({ disabled: true });
    await waitSingleFrame();
    expect(cell).toHaveAttribute('aria-disabled', 'true');
  });

  it('updates the disabled announcement when an enclosing fieldset changes', async () => {
    function Retry({ disabled }: { disabled: boolean }) {
      return (
        <fieldset disabled={disabled}>
          <SingleRowTree>
            <Tree.Action data-testid="cell">
              <button type="button">Retry</button>
            </Tree.Action>
          </SingleRowTree>
        </fieldset>
      );
    }
    const { setProps } = await render(<Retry disabled />);

    const cell = screen.getByTestId('cell');
    act(() => screen.getByTestId('row-documents').focus());
    press(screen.getByTestId('row-documents'), 'ArrowRight');
    press(screen.getByTestId('summary-documents'), 'ArrowRight');
    expect(cell).toHaveFocus();
    expect(cell).toHaveAttribute('aria-disabled', 'true');

    await setProps({ disabled: false });
    await waitSingleFrame();
    expect(cell).not.toHaveAttribute('aria-disabled');

    await setProps({ disabled: true });
    await waitSingleFrame();
    expect(cell).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps clicks away from the item', async () => {
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={FLAT_ITEMS}>
          <Tree.List>
            {(item: Item) => (
              <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
                <Tree.Action data-testid={`control-${item.id}`}>
                  <span tabIndex={0}>
                    <span>Widget</span>
                  </span>
                </Tree.Action>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );

    const row = screen.getByTestId('row-music');
    fireEvent.click(
      screen.getByText('Widget', { selector: '[data-testid="control-music"] span span' }),
    );
    expect(row).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(screen.getByTestId('summary-music'));
    expect(row).toHaveAttribute('aria-selected', 'true');
  });

  describe('default keys', () => {
    it.each([
      { name: 'ltr', direction: 'ltr', nextKey: 'ArrowRight', previousKey: 'ArrowLeft' },
      { name: 'rtl', direction: 'rtl', nextKey: 'ArrowLeft', previousKey: 'ArrowRight' },
    ] as const)(
      'lets a text input keep the horizontal arrows in $name until the caret reaches the edge of the text',
      async ({ direction, nextKey, previousKey }) => {
        await render(
          <SingleRowTree direction={direction}>
            <Tree.Action data-testid="input-cell">
              <input aria-label="Name" data-testid="input" defaultValue="Notes" dir={direction} />
            </Tree.Action>
            <Tree.Action>
              <button type="button" data-testid="action">
                Action
              </button>
            </Tree.Action>
          </SingleRowTree>,
        );

        const input = screen.getByTestId<HTMLInputElement>('input');
        act(() => input.focus());
        input.setSelectionRange(2, 2);
        for (const key of [nextKey, previousKey, 'Home', 'End', 'm', ' ', 'Enter']) {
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
        expect(screen.getByTestId('summary-documents')).toHaveFocus();
      },
    );

    it('follows the text direction of an input whose direction differs from the tree', async () => {
      await render(
        <SingleRowTree direction="rtl">
          <Tree.Action>
            <input aria-label="Name" data-testid="input" defaultValue="abc" dir="ltr" />
          </Tree.Action>
          <Tree.Action>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');
      act(() => input.focus());
      input.setSelectionRange(0, 0);
      expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
      input.setSelectionRange(3, 3);
      expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
      expect(input).toHaveFocus();

      // In a right-to-left row, Right moves back.
      press(input, 'ArrowRight');
      expect(screen.getByTestId('summary-documents')).toHaveFocus();

      act(() => input.focus());
      input.setSelectionRange(0, 0);
      press(input, 'ArrowLeft');
      expect(screen.getByTestId('action')).toHaveFocus();
    });

    // Email and number inputs hide their caret, so the arrows always move it.
    it.each([{ type: 'email' }, { type: 'number' }, { type: 'range' }])(
      'lets a $type input keep the horizontal arrows',
      async ({ type }) => {
        await render(
          <SingleRowTree>
            <Tree.Action>
              <input type={type} aria-label="Value" data-testid="input" />
            </Tree.Action>
          </SingleRowTree>,
        );

        const input = screen.getByTestId('input');
        act(() => input.focus());

        expect(fireEvent.keyDown(input, { key: 'ArrowRight' })).toBe(true);
        expect(fireEvent.keyDown(input, { key: 'ArrowLeft' })).toBe(true);
        expect(input).toHaveFocus();
      },
    );

    it('moves to the next row with the vertical arrows from a single-line input', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <input aria-label="Name" data-testid="input" />
          </Tree.Action>
        </SingleRowTree>,
      );

      const input = screen.getByTestId('input');
      act(() => input.focus());
      press(input, 'ArrowDown');

      // The next row has no cell in that column.
      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it.each([
      {
        name: 'an input with suggestions',
        control: <input list="suggestions" aria-label="Name" data-testid="input" />,
      },
      {
        name: 'a number input',
        control: <input type="number" aria-label="Count" data-testid="input" />,
      },
      {
        name: 'a popup trigger',
        control: (
          <button type="button" aria-haspopup="menu" data-testid="input">
            Actions
          </button>
        ),
      },
    ])('lets $name keep the vertical arrows', async ({ control }) => {
      await render(
        <SingleRowTree>
          <Tree.Action>{control}</Tree.Action>
        </SingleRowTree>,
      );

      const input = screen.getByTestId('input');
      act(() => input.focus());
      expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
      expect(input).toHaveFocus();
    });

    it('moves to the next row from a disabled popup trigger that stays focusable', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Action>
                    <Button
                      aria-haspopup="menu"
                      disabled={item.id === 'documents'}
                      focusableWhenDisabled
                      data-testid={`trigger-${item.id}`}
                    >
                      Actions
                    </Button>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      const enabled = screen.getByTestId('trigger-music');
      act(() => enabled.focus());
      expect(fireEvent.keyDown(enabled, { key: 'ArrowUp' })).toBe(true);
      expect(enabled).toHaveFocus();

      const disabled = screen.getByTestId('trigger-documents');
      expect(disabled).toHaveAttribute('aria-disabled', 'true');
      act(() => disabled.focus());
      press(disabled, 'ArrowDown');
      expect(enabled).toHaveFocus();
    });

    it('returns to the row with Escape unless a search field has a value', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <input type="search" aria-label="Search" data-testid="input" />
          </Tree.Action>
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

    it('lets a widget that uses the arrows keep every key', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <span
              role="slider"
              tabIndex={0}
              aria-valuenow={1}
              aria-label="Level"
              data-testid="slider"
            />
          </Tree.Action>
        </SingleRowTree>,
      );

      const slider = screen.getByTestId('slider');
      act(() => slider.focus());
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Home', 'Escape']) {
        expect(fireEvent.keyDown(slider, { key })).toBe(true);
      }
      expect(slider).toHaveFocus();
    });

    it.each([
      {
        name: 'Popover.Trigger',
        trigger: (
          <Popover.Root>
            <Popover.Trigger data-testid="trigger">Details</Popover.Trigger>
          </Popover.Root>
        ),
      },
      {
        name: 'AlertDialog.Trigger',
        trigger: (
          <AlertDialog.Root>
            <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
          </AlertDialog.Root>
        ),
      },
    ])('moves between rows from $name, which opens a dialog', async ({ trigger }) => {
      await render(
        <SingleRowTree>
          <Tree.Action>{trigger}</Tree.Action>
        </SingleRowTree>,
      );

      const button = screen.getByTestId('trigger');
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
      act(() => button.focus());
      expect(fireEvent.keyDown(button, { key: 'ArrowDown' })).toBe(false);

      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    // Its input is in its popup, so it says `dialog` too, but opens with the vertical arrows.
    it('leaves Arrow Down to a Combobox.Trigger', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <Combobox.Root items={['Alice', 'Bob']}>
              <Combobox.Trigger data-testid="trigger">Assignee</Combobox.Trigger>
            </Combobox.Root>
          </Tree.Action>
        </SingleRowTree>,
      );

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      act(() => trigger.focus());
      press(trigger, 'ArrowDown');

      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(trigger).toHaveFocus();
    });
  });

  describe('prop: controlKeys', () => {
    it('hands key groups of a widget to the tree', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action controlKeys={{ vertical: 'tree', escape: 'tree' }}>
            <span
              role="slider"
              tabIndex={0}
              aria-valuenow={1}
              aria-label="Level"
              data-testid="slider"
            />
          </Tree.Action>
        </SingleRowTree>,
      );

      const slider = screen.getByTestId('slider');
      act(() => slider.focus());
      expect(fireEvent.keyDown(slider, { key: 'ArrowRight' })).toBe(true);
      press(slider, 'Escape');
      expect(screen.getByTestId('row-documents')).toHaveFocus();

      act(() => slider.focus());
      press(slider, 'ArrowDown');
      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it('lets a button keep key groups the tree would handle', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action controlKeys={{ horizontal: 'control' }}>
            <button type="button" data-testid="action">
              Rating
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      act(() => action.focus());
      expect(fireEvent.keyDown(action, { key: 'ArrowLeft' })).toBe(true);
      expect(action).toHaveFocus();
      press(action, 'Escape');
      expect(screen.getByTestId('row-documents')).toHaveFocus();
    });
  });

  it.each([
    { name: 'can be focused', rowFocusable: true },
    { name: 'cannot be focused', rowFocusable: false },
  ])(
    'lets a press focus a control of a disabled row only when the row $name',
    async ({ rowFocusable }) => {
      const { user } = await render(
        <Tree.ActionProvider>
          <Tree.Root
            items={[
              { id: 'docs', label: 'Docs' },
              { id: 'about', label: 'About', disabled: true },
            ]}
            itemFocusableWhenDisabled={rowFocusable}
          >
            <Tree.List aria-label="Pages">
              {(item: TreeDefaultItem) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Action>
                    <span
                      role="slider"
                      tabIndex={0}
                      aria-label={`Priority of ${item.label}`}
                      aria-valuenow={1}
                    />
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );
      const control = screen.getByRole('slider', { name: 'Priority of About' });
      expect(control).not.toHaveFocus();

      await user.click(control);

      expect(control.ownerDocument.activeElement === control).toBe(rowFocusable);
    },
  );

  describe('warnings', () => {
    it.each([
      {
        name: 'holds no control',
        children: <span>Widget</span>,
        message: 'A <Tree.Action> holds no element that can take focus.',
      },
      {
        name: 'holds several controls',
        children: (
          <React.Fragment>
            <button type="button">Edit</button>
            <button type="button">Delete</button>
          </React.Fragment>
        ),
        message: 'A <Tree.Action> holds 2 elements in the tab order.',
      },
    ])('warns when it $name', async ({ children, message }) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <SingleRowTree>
          <Tree.Action>{children}</Tree.Action>
        </SingleRowTree>,
      );
      await waitSingleFrame();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
    });

    it('does not warn for an empty cell, a disabled control, or a widget with inner elements', async () => {
      const warn = vi.spyOn(console, 'warn');
      await render(
        <SingleRowTree>
          <Tree.Action />
          <Tree.Action>
            <button type="button" disabled>
              Delete
            </button>
          </Tree.Action>
          <Tree.Action>
            <span role="switch" aria-checked="false" tabIndex={0} aria-label="Notify" />
            <input type="checkbox" aria-hidden tabIndex={-1} />
          </Tree.Action>
          <Tree.Action>
            <button type="button" tabIndex={-1}>
              Out of the tab order
            </button>
          </Tree.Action>
          <Tree.Action>
            <Combobox.Root items={['Alice', 'Bob']}>
              <Combobox.Input aria-label="Owner" />
              <Combobox.Trigger aria-label="Open owners" />
            </Combobox.Root>
          </Tree.Action>
        </SingleRowTree>,
      );
      await waitSingleFrame();

      expect(warn).not.toHaveBeenCalled();
    });

    it.each([
      { name: 'a Tree.Summary', Parent: Tree.Summary, message: 'placed inside a <Tree.Summary>' },
      { name: 'a Tree.Action', Parent: Tree.Action, message: 'placed inside a <Tree.Action>' },
    ])('warns when it is nested in $name', async ({ Parent, message }) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <SingleRowTree>
          <Parent>
            <Tree.Action>
              <button type="button">Edit</button>
            </Tree.Action>
          </Parent>
        </SingleRowTree>,
      );

      expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
    });
  });
});
