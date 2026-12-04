import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, screen } from '@mui/internal-test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { createRenderer, describeConformance } from '#test-utils';

describe('<Listbox.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Listbox.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Listbox.Root>{node}</Listbox.Root>);
    },
  }));

  describe('prop: children', () => {
    it('renders each of the root items with a function child', async () => {
      await render(
        <Listbox.Root items={['Apple', 'Banana']}>
          <Listbox.List>
            {(item: string, index: number) => (
              <Listbox.Item key={item} value={item}>
                {`${index}: ${item}`}
              </Listbox.Item>
            )}
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        '0: Apple',
        '1: Banana',
      ]);
    });

    it('passes the data given to createItems to a function child', async () => {
      const items = Listbox.createItems([{ id: 'apple', name: 'Apple' }], {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      await render(
        <Listbox.Root items={items}>
          <Listbox.List>
            {(fruit: { id: string; name: string }) => (
              <Listbox.Item key={fruit.id} value={fruit.id}>
                {fruit.name}
              </Listbox.Item>
            )}
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('option', { name: 'Apple' })).toBeVisible();
    });

    it('renders nothing and logs an error when the root has no items', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const renderItem = vi.fn(() => null);

      await render(
        <Listbox.Root>
          <Listbox.List>{renderItem}</Listbox.List>
        </Listbox.Root>,
      );

      expect(renderItem).not.toHaveBeenCalled();
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Pass `items` to <Listbox.Root>'),
      );
    });
  });

  describe('content rendered in a portal', () => {
    function renderList(input: React.ReactNode) {
      return render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="apple">Apple</Listbox.Item>
            <Listbox.Item value="banana">Banana</Listbox.Item>
            {input}
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('moves focus to the matching item when typing in an input inside the list', async () => {
      const { user } = await renderList(<input aria-label="Rename" />);
      await act(async () => screen.getByRole('textbox', { name: 'Rename' }).focus());

      await user.keyboard('b');

      expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
    });

    it('leaves typing in a portaled input to the input', async () => {
      const { user } = await renderList(
        ReactDOM.createPortal(<input aria-label="Rename" />, document.body),
      );
      const textbox = screen.getByRole('textbox', { name: 'Rename' });
      await act(async () => textbox.focus());

      await user.keyboard('b');

      expect(textbox).toHaveFocus();
      expect(textbox).toHaveValue('b');
    });
  });
});
