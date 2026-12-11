import { expect, vi, describe, it } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

describe('Listbox.createItems', () => {
  const fruits = [
    { id: 'apple', name: 'Apple' },
    { id: 'banana', name: 'Banana' },
  ];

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
  });

  describe('option: getGroup', () => {
    const tracks = [
      { id: 't1', album: 'First' },
      { id: 't2', album: 'First' },
      { id: 't3', album: 'Second' },
    ];

    it('passes each group and its items to `mapGroups`, in order', () => {
      const items = Listbox.createItems(tracks, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
        getGroup: (track) => track.album,
      });

      expect(
        items.mapGroups((album, albumTracks, index) => ({ album, albumTracks, index })),
      ).toEqual([
        { album: 'First', albumTracks: [tracks[0], tracks[1]], index: 0 },
        { album: 'Second', albumTracks: [tracks[2]], index: 1 },
      ]);
    });

    it('groups items by the identity of an object group', () => {
      const first = { title: 'First' };
      const second = { title: 'Second' };
      const data = [
        { id: 't1', album: first },
        { id: 't2', album: second },
        { id: 't3', album: second },
      ];
      const items = Listbox.createItems(data, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
        getGroup: (track) => track.album,
      });

      expect(items.mapGroups((album, albumTracks) => [album, albumTracks.length])).toEqual([
        [first, 1],
        [second, 2],
      ]);
    });

    it('keeps the items in their order for `map` and `get`', () => {
      const items = Listbox.createItems(tracks, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
        getGroup: (track) => track.album,
      });

      expect(items.map((track, index) => `${index}:${track.id}`)).toEqual(['0:t1', '1:t2', '2:t3']);
      expect(items.get('t3')).toBe(tracks[2]);
    });

    it('returns no groups from `mapGroups` without `getGroup`', () => {
      const items = Listbox.createItems(tracks, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
      });

      expect(items.mapGroups((album) => album)).toEqual([]);
    });

    it('logs an error and starts another group when the items of a group are apart', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const data = [tracks[0], tracks[2], tracks[1]];
      const items = Listbox.createItems(data, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
        getGroup: (track) => track.album,
      });

      expect(items.mapGroups((album, albumTracks) => [album, albumTracks.length])).toEqual([
        ['First', 1],
        ['Second', 1],
        ['First', 1],
      ]);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0][0]).toContain('not next to each other');
    });

    it('does not log an error when the items of every group are together', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const items = Listbox.createItems(tracks, {
        getValue: (track) => track.id,
        getLabel: (track) => track.id,
        getGroup: (track) => track.album,
      });

      items.mapGroups((album) => album);

      expect(errorSpy).not.toHaveBeenCalled();
    });
  });
});
