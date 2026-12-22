import { expect, describe, it } from 'vitest';
import { getFilter } from '../../../internals/filter';
import { createComboboxFilter, getComboboxPopupId } from './index';

describe('Combobox root utilities', () => {
  const filter = getFilter({ locale: 'en' });

  describe('getComboboxPopupId', () => {
    it('derives an id only when the root has an id', () => {
      expect(getComboboxPopupId('fruit')).toBe('fruit-popup');
      expect(getComboboxPopupId(null)).toBe(undefined);
      expect(getComboboxPopupId(undefined)).toBe(undefined);
    });
  });

  describe('createComboboxFilter', () => {
    it('rejects nullish items and filters primitives and projected objects', () => {
      const { contains } = createComboboxFilter(filter);

      expect(contains(null, 'app')).toBe(false);
      expect(contains(undefined, 'app')).toBe(false);
      expect(contains('Apple', 'app')).toBe(true);
      expect(contains({ name: 'Banana' }, 'nan', (item) => item.name)).toBe(true);
    });

    it('shows all items for an empty query and rejects nullish items', () => {
      const { contains } = createComboboxFilter(filter, 'Apple');

      expect(contains(null, '')).toBe(false);
      expect(contains(undefined, 'apple')).toBe(false);
      expect(contains('Apple', '')).toBe(true);
    });

    it('shows all items when the query exactly matches the selected label', () => {
      const { contains } = createComboboxFilter(filter, 'Apple');

      expect(contains('Banana', 'apple')).toBe(true);
    });

    it('shows all items when the query matches a selected label with surrounding spaces', () => {
      const { contains } = createComboboxFilter(filter, ' Apple ');

      expect(contains('Banana', 'apple')).toBe(true);
      expect(contains('Banana', ' Apple ')).toBe(true);
    });

    it('otherwise filters the current item', () => {
      const { contains } = createComboboxFilter(filter, 'Apple');

      expect(contains('Banana', 'app')).toBe(false);
      expect(contains('Banana', 'nan')).toBe(true);
    });

    it('uses the current formatter for both the selected value and the item', () => {
      const { contains } = createComboboxFilter(filter, 0);
      const byName = (id: number) => (id === 0 ? 'Apple' : 'Banana');
      const byCode = (id: number) => `#${id}`;

      expect(contains(2, 'apple', byName)).toBe(true);
      expect(contains(2, 'apple', byCode)).toBe(false);
      expect(contains(2, '#2', byCode)).toBe(true);
    });

    it('uses the selected value formatter for a projected item', () => {
      const { contains } = createComboboxFilter(filter, 1);
      const item = { name: 'Banana' };
      const toLabel = Object.assign((fruit: typeof item) => fruit.name, {
        selected: (id: number) => (id === 1 ? 'Apple' : 'Cherry'),
      });

      expect(contains(item, 'apple', toLabel)).toBe(true);
      expect(contains(item, 'nan', toLabel)).toBe(true);
      expect(contains(item, 'cherry', toLabel)).toBe(false);
    });
  });
});
