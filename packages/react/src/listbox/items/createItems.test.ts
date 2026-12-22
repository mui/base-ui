import { expect, vi, describe, it } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

describe('Listbox.createItems', () => {
  const fruits = [
    { id: 'apple', name: 'Apple' },
    { id: 'banana', name: 'Banana' },
  ];

  function createFruits() {
    return Listbox.createItems(fruits, {
      getValue: (fruit) => fruit.id,
      getLabel: (fruit) => fruit.name,
    });
  }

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
  describe('length', () => {
    it('counts the items', () => {
      expect(createFruits().length).toBe(2);
    });

    it('is 0 while the data is loading', () => {
      const items = Listbox.createItems(undefined as typeof fruits | undefined, {
        getValue: (fruit) => fruit.id,
        getLabel: (fruit) => fruit.name,
      });

      expect(items.length).toBe(0);
    });
  });

  describe('at', () => {
    it('returns the item at an index', () => {
      expect(createFruits().at(1)).toBe(fruits[1]);
    });

    it.each([
      { name: 'past the last item', index: 2 },
      { name: 'negative', index: -1 },
      { name: 'a fraction', index: 0.5 },
      { name: 'not a number', index: NaN },
    ])('throws a plain Error for an index that is $name', ({ index }) => {
      const items = createFruits();

      expect(() => items.at(index)).toThrow(expect.objectContaining({ constructor: Error }));
    });
  });

  describe('indexOf', () => {
    it('returns the index of the item with a value', () => {
      expect(createFruits().indexOf('banana')).toBe(1);
    });

    it('returns -1 for a value that no item has', () => {
      expect(createFruits().indexOf('cherry')).toBe(-1);
    });
  });

  it('has no `groups` when it is not grouped', () => {
    expect('groups' in createFruits()).toBe(false);
  });

  describe('iteration', () => {
    it('yields the items in order', () => {
      expect(Array.from(createFruits())).toEqual(fruits);
    });

    it('starts from the first item every time', () => {
      const items = createFruits();
      Array.from(items);

      expect(Array.from(items, (fruit) => fruit.id)).toEqual(['apple', 'banana']);
    });
  });

  describe('groupBy', () => {
    const tracks = [
      { id: 't1', album: 'First' },
      { id: 't2', album: 'First' },
      { id: 't3', album: 'Second' },
    ];
    const scattered = [tracks[2], tracks[0], tracks[1]];

    function createTracks(data: typeof tracks) {
      return Listbox.createItems(data, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
      });
    }

    it('has each group with its key and its items, in order', () => {
      const items = createTracks(tracks).groupBy((track) => track.album);

      expect(items.groups).toEqual([
        { key: 'First', items: [tracks[0], tracks[1]] },
        { key: 'Second', items: [tracks[2]] },
      ]);
    });

    it('collects the items of a group that are apart, with groups in order of appearance', () => {
      const items = createTracks(scattered).groupBy((track) => track.album);

      expect(items.groups).toEqual([
        { key: 'Second', items: [tracks[2]] },
        { key: 'First', items: [tracks[0], tracks[1]] },
      ]);
    });

    it('keeps keys of different types in different groups', () => {
      const data = [
        { id: 'a', group: 1 as number | string },
        { id: 'b', group: '1' },
      ];
      const items = Listbox.createItems(data, {
        getValue: (item) => item.id,
        getLabel: (item) => item.id,
      }).groupBy((item) => item.group);

      expect(items.groups.map((group) => group.key)).toEqual([1, '1']);
    });

    it('reads the items group by group, without the headings', () => {
      const items = createTracks([tracks[0], tracks[2], tracks[1]]).groupBy((track) => track.album);

      expect({
        length: items.length,
        iterated: Array.from(items, (track) => track.id),
        at: [items.at(0).id, items.at(1).id, items.at(2).id],
        indexOf: [items.indexOf('t1'), items.indexOf('t2'), items.indexOf('t3')],
      }).toEqual({
        length: 3,
        iterated: ['t1', 't2', 't3'],
        at: ['t1', 't2', 't3'],
        indexOf: [0, 1, 2],
      });
    });

    it('returns an item of any group by its value', () => {
      const items = createTracks(scattered).groupBy((track) => track.album);

      expect(items.get('t2')).toBe(tracks[1]);
    });

    it('leaves the collection it was called on in its order', () => {
      const items = createTracks(scattered);
      items.groupBy((track) => track.album);

      expect(Array.from(items, (track) => track.id)).toEqual(['t3', 't1', 't2']);
    });

    it('groups a grouped collection again from its items', () => {
      const items = createTracks(tracks)
        .groupBy((track) => track.album)
        .groupBy((track) => (track.id === 't2' ? 'second' : 'rest'));

      expect(items.groups).toEqual([
        { key: 'rest', items: [tracks[0], tracks[2]] },
        { key: 'second', items: [tracks[1]] },
      ]);
    });

    it.each([
      { name: 'an object', key: { title: 'First' }, received: 'a value of type object' },
      { name: 'null', key: null, received: 'null' },
      { name: 'a boolean', key: true, received: 'a value of type boolean' },
      { name: 'a bigint', key: BigInt(1), received: 'a value of type bigint' },
    ])('logs an error for a group key that is $name', ({ key, received }) => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        createTracks(tracks).groupBy(() => key as unknown as string);

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining(`returned ${received} for an item`),
        );
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
