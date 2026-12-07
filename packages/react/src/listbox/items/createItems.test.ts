import { expect, vi, describe, it } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

describe('Listbox.createItems', () => {
  const fruits = [
    { id: 'apple', name: 'Apple' },
    { id: 'banana', name: 'Banana' },
  ];

  type Fruit = (typeof fruits)[number];
  type FruitNode = Fruit | { label: string; items: FruitNode[] };

  describe('get', () => {
    it('returns the item with a value', () => {
      const items = Listbox.createItems(fruits, {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      expect(items.get('banana')).toBe(fruits[1]);
    });

    it('returns undefined for a value that no item has', () => {
      const items = Listbox.createItems(fruits, {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      expect(items.get('cherry')).toBe(undefined);
    });

    it('returns undefined while the data is loading', () => {
      const items = Listbox.createItems(undefined as typeof fruits | undefined, {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      expect(items.get('apple')).toBe(undefined);
    });

    it('tells a number from the string with the same digits', () => {
      const rows = [
        { id: 1, name: 'One' },
        { id: 2, name: 'Two' },
      ];
      const items = Listbox.createItems(rows, {
        getValue: (row) => row.id,
        getLabel: (row) => row.name,
      });

      expect(items.get(2)).toBe(rows[1]);
      expect(items.get('2' as unknown as number)).toBe(undefined);
    });

    it('derives the values on the first lookup, not when the collection is created', () => {
      const getValue = vi.fn((fruit: (typeof fruits)[number]) => fruit.id);
      const items = Listbox.createItems(fruits, { getValue, getLabel: (fruit) => fruit.name });
      expect(getValue).not.toHaveBeenCalled();

      items.get('apple');
      items.get('banana');

      expect(getValue).toHaveBeenCalledTimes(fruits.length);
    });

    it('returns the first item and logs an error when two items derive the same value', () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const duplicated = [...fruits, { id: 'apple', name: 'Clone' }];

      try {
        const items = Listbox.createItems(duplicated, {
          getValue: (fruit) => fruit.id,
          getLabel: (fruit) => fruit.name,
        });

        expect(items.get('apple')).toBe(duplicated[0]);
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining('have the value apple'),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
  describe('map', () => {
    it('calls the callback with each item and its position, in order', () => {
      const items = Listbox.createItems(fruits, {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      expect(items.map((fruit, index) => `${index}:${fruit.id}`)).toEqual(['0:apple', '1:banana']);
    });

    it('visits the items of grouped data without their groups', () => {
      const items = Listbox.createItems<FruitNode, string>(
        [
          { label: 'First', items: [fruits[0]] },
          { label: 'Second', items: [fruits[1]] },
        ],
        {
          getValue: (node) => ('items' in node ? null : node.id),
          getLabel: (node) => ('items' in node ? node.label : node.name),
          getChildren: (node) => ('items' in node ? node.items : null),
        },
      );

      expect(items.map((fruit, index) => `${index}:${(fruit as Fruit).id}`)).toEqual([
        '0:apple',
        '1:banana',
      ]);
    });
  });

  describe('grouped data', () => {
    function create(data: FruitNode[]) {
      return Listbox.createItems<FruitNode, string>(data, {
        getValue: (node) => ('items' in node ? null : node.id),
        getLabel: (node) => ('items' in node ? node.label : node.name),
        getChildren: (node) => ('items' in node ? node.items : null),
      });
    }

    it('ignores the children of an item', () => {
      const getChildren = vi.fn(() => [fruits[1]]);
      const items = Listbox.createItems(fruits.slice(0, 1), {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
        getChildren,
      });

      expect(items.map((fruit) => fruit.id)).toEqual(['apple']);
      expect(getChildren).toHaveBeenCalledTimes(0);
    });

    it.each([
      {
        name: 'leaves out an item next to groups',
        data: [fruits[0], { label: 'Second', items: [fruits[1]] }],
        message: 'next to groups',
      },
      {
        name: 'leaves out a group nested in a group',
        data: [{ label: 'First', items: [{ label: 'Nested', items: [fruits[0]] }, fruits[1]] }],
        message: 'contains another group',
      },
    ])('$name, with an error', ({ data, message }) => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const items = create(data);

      expect(items.map((fruit) => (fruit as Fruit).id)).toEqual(['banana']);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0][0]).toContain(message);
    });

    it('logs an error for a group without an array of items', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const items = Listbox.createItems<{ id: string | null }, string>([{ id: null }], {
        getValue: (node) => node.id,
        getLabel: () => '',
      });

      expect(items.map((node) => node.id)).toEqual([]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0][0]).toContain('items are not an array');
    });

    it('returns an item of any group by its value', () => {
      const items = Listbox.createItems<FruitNode, string>(
        [
          { label: 'First', items: [fruits[0]] },
          { label: 'Second', items: [fruits[1]] },
        ],
        {
          getValue: (node) => ('items' in node ? null : node.id),
          getLabel: (node) => ('items' in node ? node.label : node.name),
          getChildren: (node) => ('items' in node ? node.items : null),
        },
      );

      expect(items.get('banana')).toBe(fruits[1]);
    });
  });
});
