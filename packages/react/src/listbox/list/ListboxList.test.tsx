import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, fireEvent, screen, within } from '@mui/internal-test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';

describe('<Listbox.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Listbox.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Listbox.Root>{node}</Listbox.Root>);
    },
  }));

  describe('ARIA attributes', () => {
    it.each([
      { name: 'multiple selection', multiple: true, expected: 'true' },
      { name: 'opt-in selection', multiple: 'opt-in' as const, expected: 'true' },
      { name: 'single selection', multiple: false, expected: null },
    ])('sets aria-multiselectable to $expected with $name', async ({ multiple, expected }) => {
      await render(
        <Listbox.Root multiple={multiple}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe(expected);
    });

    it.each([
      { name: 'enabled', disabled: false, expected: null },
      { name: 'disabled', disabled: true, expected: 'true' },
    ])(
      'sets aria-disabled to $expected when the listbox is $name',
      async ({ disabled, expected }) => {
        await render(
          <Listbox.Root disabled={disabled}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        expect(screen.getByRole('listbox').getAttribute('aria-disabled')).toBe(expected);
      },
    );

    it.each([
      { name: 'vertical by default', orientation: undefined, expected: 'vertical' },
      { name: 'horizontal', orientation: 'horizontal' as const, expected: 'horizontal' },
    ])('sets aria-orientation to $name', async ({ orientation, expected }) => {
      await render(
        <Listbox.Root orientation={orientation}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('listbox')).toHaveAttribute('aria-orientation', expected);
    });
  });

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

    it('passes each group of grouped items to a function child', async () => {
      const data = [
        { name: 'Apple', kind: 'Fruits' },
        { name: 'Banana', kind: 'Fruits' },
        { name: 'Carrot', kind: 'Vegetables' },
      ];
      const items = Listbox.createItems(data, {
        getValue: (item) => item.name,
        getLabel: (item) => item.name,
        getGroup: (item) => item.kind,
      });

      await render(
        <Listbox.Root items={items}>
          <Listbox.List>
            {(entry: { group: string; items: readonly (typeof data)[number][] }) => (
              <Listbox.Group key={entry.group}>
                <Listbox.GroupLabel>{entry.group}</Listbox.GroupLabel>
                {entry.items.map((item) => (
                  <Listbox.Item key={item.name} value={item.name}>
                    {item.name}
                  </Listbox.Item>
                ))}
              </Listbox.Group>
            )}
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(
        screen.getAllByRole('group').map((group) =>
          within(group)
            .getAllByRole('option')
            .map((option) => option.textContent),
        ),
      ).toEqual([['Apple', 'Banana'], ['Carrot']]);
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

  describe('key presses from content inside the list', () => {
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

  describe('focus on the list element', () => {
    // JSDOM has no `scrollIntoView`, so the item gets one to record the calls.
    function spyOnScrollIntoView(element: HTMLElement) {
      const scrollIntoView = vi.fn();
      element.scrollIntoView = scrollIntoView;
      return scrollIntoView;
    }

    function renderList(rootProps: Listbox.Root.Props<string> = {}) {
      return render(
        <Listbox.Root {...rootProps}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it.each([
      { name: 'the selected item', rootProps: { defaultValue: 'c' }, expected: 'c' },
      { name: 'the first item when nothing is selected', rootProps: {}, expected: 'a' },
    ])(
      'passes focus to $name and scrolls to it when focus comes from elsewhere',
      async ({ rootProps, expected }) => {
        await renderList(rootProps);
        const list = screen.getByRole('listbox');
        const item = screen.getByRole('option', { name: expected });
        const scrollSpy = spyOnScrollIntoView(item);

        await act(async () => list.focus());

        expect(item).toHaveFocus();
        expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
      },
    );

    it.each([
      { name: 'the pointer was released', end: (list: HTMLElement) => fireEvent.pointerUp(list) },
      {
        name: 'the press was canceled',
        end: (list: HTMLElement) => fireEvent.pointerCancel(list),
      },
      {
        name: 'a key was pressed',
        end: () => fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Shift' }),
      },
      { name: 'focus left the list', end: (list: HTMLElement) => fireEvent.blur(list) },
    ])(
      'scrolls to the tab stop when the list receives focus after a press and $name',
      async ({ end }) => {
        await renderList({ defaultValue: 'a' });
        const list = screen.getByRole('listbox');
        const itemA = screen.getByRole('option', { name: 'a' });
        await act(async () => itemA.focus());
        const scrollSpy = spyOnScrollIntoView(itemA);

        fireEvent.pointerDown(list);
        end(list);
        await act(async () => list.focus());

        expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
      },
    );

    it.skipIf(isJSDOM)('passes focus to the tab stop without scrolling after a press', async () => {
      const names = Array.from({ length: 40 }, (_, index) => `item ${index}`);
      await render(
        <Listbox.Root defaultValue="item 0">
          <Listbox.List style={{ height: 100, overflow: 'auto' }}>
            {names.map((name) => (
              <Listbox.Item key={name} value={name} style={{ height: 20 }}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );

      const list = screen.getByRole('listbox');
      list.scrollTop = 400;
      expect(list.scrollTop).toBe(400);

      // A press on a gap between items or on a group label focuses the list.
      fireEvent.pointerDown(list);
      await act(async () => list.focus());

      expect(screen.getByRole('option', { name: 'item 0' })).toHaveFocus();
      expect(list.scrollTop).toBe(400);
    });
  });
});
