import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { AlertDialog } from '../../alert-dialog';
import { Combobox } from '../../combobox';
import { Menu } from '../../menu';
import { Popover } from '../../popover';
import { TreeGrid } from '..';
import { SingleRowTree } from '../utils/test-utils';

const { render } = createRenderer();

function press(element: HTMLElement, key: string) {
  fireEvent.keyDown(element, { key });
}

describe('<TreeGrid.CellButton />', () => {
  it('keeps a disabled button that remains focusable in the navigation', async () => {
    const onClick = vi.fn();
    await render(
      <SingleRowTree>
        <TreeGrid.CellButton disabled onClick={onClick} data-testid="disabled">
          Disabled
        </TreeGrid.CellButton>
      </SingleRowTree>,
    );

    const row = screen.getByTestId('row-documents');
    const button = screen.getByTestId('disabled');
    act(() => row.focus());
    press(row, 'ArrowRight');
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');

    press(button, 'Enter');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();

    press(button, 'ArrowLeft');
    expect(row).toHaveFocus();

    act(() => button.focus());
    press(button, 'ArrowDown');
    expect(screen.getByTestId('row-music')).toHaveFocus();
  });

  it('keeps a disabled button focusable through the render prop', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellButton disabled render={<button type="button" />} data-testid="focusable">
          Focusable
        </TreeGrid.CellButton>
        <TreeGrid.CellButton
          disabled
          focusableWhenDisabled={false}
          render={<button type="button" />}
          data-testid="unfocusable"
        >
          Unfocusable
        </TreeGrid.CellButton>
      </SingleRowTree>,
    );

    const focusable = screen.getByTestId<HTMLButtonElement>('focusable');
    const unfocusable = screen.getByTestId<HTMLButtonElement>('unfocusable');
    expect(focusable.disabled).toBe(false);
    expect(unfocusable.disabled).toBe(true);

    act(() => focusable.focus());
    expect(fireEvent.keyDown(focusable, { key: 'ArrowRight' })).toBe(false);
    expect(focusable).toHaveFocus();
  });

  it('updates the native disabled state of a rendered button', async () => {
    function DisabledTrigger(props: { focusableWhenDisabled: boolean }) {
      return (
        <SingleRowTree>
          <TreeGrid.CellButton
            disabled
            focusableWhenDisabled={props.focusableWhenDisabled}
            render={<button type="button" />}
            data-testid="native"
          >
            Native
          </TreeGrid.CellButton>
          <Menu.Root>
            <TreeGrid.CellButton
              disabled
              focusableWhenDisabled={props.focusableWhenDisabled}
              render={<Menu.Trigger />}
              data-testid="trigger"
            >
              Actions
            </TreeGrid.CellButton>
          </Menu.Root>
        </SingleRowTree>
      );
    }

    const { setProps } = await render(<DisabledTrigger focusableWhenDisabled />);
    const native = screen.getByTestId<HTMLButtonElement>('native');
    const trigger = screen.getByTestId<HTMLButtonElement>('trigger');
    expect(native.disabled).toBe(false);
    expect(trigger.disabled).toBe(false);
    expect(trigger).toHaveAttribute('aria-disabled', 'true');

    await setProps({ focusableWhenDisabled: false });
    expect(native.disabled).toBe(true);
    expect(trigger.disabled).toBe(true);

    await setProps({ focusableWhenDisabled: true });
    expect(native.disabled).toBe(false);
    expect(trigger.disabled).toBe(false);
  });

  it('keeps the native disabled state of an enabled rendered button', async () => {
    await render(
      <SingleRowTree>
        <TreeGrid.CellButton render={<button type="button" disabled />} data-testid="action">
          Action
        </TreeGrid.CellButton>
      </SingleRowTree>,
    );

    expect(screen.getByTestId<HTMLButtonElement>('action').disabled).toBe(true);
  });

  describe('popup triggers', () => {
    it('lets a popup trigger keep the vertical arrows', async () => {
      await render(
        <SingleRowTree>
          <TreeGrid.CellButton aria-haspopup="menu" data-testid="trigger">
            Actions
          </TreeGrid.CellButton>
        </SingleRowTree>,
      );

      const trigger = screen.getByTestId('trigger');
      act(() => trigger.focus());
      expect(fireEvent.keyDown(trigger, { key: 'ArrowDown' })).toBe(true);
      expect(trigger).toHaveFocus();
    });

    it('moves between rows from a button with aria-haspopup="false"', async () => {
      await render(
        <SingleRowTree>
          <TreeGrid.CellButton aria-haspopup="false" data-testid="action">
            Action
          </TreeGrid.CellButton>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      act(() => action.focus());
      press(action, 'ArrowDown');

      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it('moves between rows from a disabled popup trigger', async () => {
      await render(
        <SingleRowTree>
          <TreeGrid.CellButton aria-haspopup="menu" disabled data-testid="trigger">
            Actions
          </TreeGrid.CellButton>
        </SingleRowTree>,
      );

      const trigger = screen.getByTestId('trigger');
      act(() => trigger.focus());
      press(trigger, 'ArrowDown');

      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it.each([
      {
        name: 'Popover.Trigger',
        trigger: (
          <Popover.Root>
            <TreeGrid.CellButton render={<Popover.Trigger />} data-testid="trigger">
              Details
            </TreeGrid.CellButton>
          </Popover.Root>
        ),
      },
      {
        name: 'AlertDialog.Trigger',
        trigger: (
          <AlertDialog.Root>
            <TreeGrid.CellButton render={<AlertDialog.Trigger />} data-testid="trigger">
              Delete
            </TreeGrid.CellButton>
          </AlertDialog.Root>
        ),
      },
    ])('moves between rows from $name, which opens a dialog', async ({ trigger }) => {
      await render(<SingleRowTree>{trigger}</SingleRowTree>);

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
          <Combobox.Root items={['Alice', 'Bob']}>
            <TreeGrid.CellButton render={<Combobox.Trigger />} data-testid="trigger">
              Assignee
            </TreeGrid.CellButton>
          </Combobox.Root>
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
});
