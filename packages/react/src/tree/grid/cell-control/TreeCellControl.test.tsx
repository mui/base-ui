import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '../..';
import type { TreeDefaultItem } from '../../store/types';
import { FLAT_ITEMS, SingleRowTree } from '../utils/test-utils';
import type { Item } from '../utils/test-utils';

const { render } = createRenderer();

function press(element: HTMLElement, key: string) {
  fireEvent.keyDown(element, { key });
}

describe('<Tree.CellControl />', () => {
  it('keeps every key by default', async () => {
    await render(
      <SingleRowTree>
        <Tree.CellControl
          render={<span role="slider" aria-valuenow={1} aria-label="Level" />}
          data-testid="slider"
        />
      </SingleRowTree>,
    );

    const row = screen.getByTestId('row-documents');
    act(() => row.focus());
    press(row, 'ArrowRight');
    const slider = screen.getByTestId('slider');
    expect(slider).toHaveFocus();

    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Home', 'Escape']) {
      expect(fireEvent.keyDown(slider, { key })).toBe(true);
    }
    expect(slider).toHaveFocus();
  });

  it('keeps clicks away from the item', async () => {
    await render(
      <Tree.ControlProvider>
        <Tree.Root items={FLAT_ITEMS}>
          <Tree.List>
            {(item: Item) => (
              <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                <Tree.Cell>
                  {item.label}
                  <Tree.CellControl data-testid={`control-${item.id}`}>
                    <span>Widget</span>
                  </Tree.CellControl>
                </Tree.Cell>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );

    const control = screen.getByTestId('control-music');
    fireEvent.click(control.querySelector('span')!);
    expect(screen.getByTestId('row-music')).toHaveAttribute('aria-selected', 'false');
  });

  it('hands key groups to the tree with controlKeys', async () => {
    await render(
      <SingleRowTree>
        <Tree.CellControl
          render={<span role="slider" aria-valuenow={1} aria-label="Level" />}
          controlKeys={{ vertical: 'tree', escape: 'tree' }}
          data-testid="slider"
        />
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

  it.each([
    { name: 'can be focused', rowFocusable: true },
    { name: 'cannot be focused', rowFocusable: false },
  ])(
    'lets a press focus a control of a disabled row only when the row $name',
    async ({ rowFocusable }) => {
      const { user } = await render(
        <Tree.ControlProvider>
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
                  <Tree.Cell>
                    {item.label}
                    <Tree.CellControl
                      role="slider"
                      aria-label={`Priority of ${item.label}`}
                      aria-valuenow={1}
                    />
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );
      const control = screen.getByRole('slider', { name: 'Priority of About' });
      expect(control).not.toHaveFocus();

      await user.click(control);

      expect(control.ownerDocument.activeElement === control).toBe(rowFocusable);
    },
  );
});
