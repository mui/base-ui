import { stringifyAsLabel } from '../../../internals/resolveValueLabel';
import type { Filter } from './useFilter';

export type FilterItemToString = ((item: any) => string) & {
  selected?: ((value: any) => string) | undefined;
};

/**
 * Derives the default id assigned to `Combobox.Popup` when the input is rendered inside it.
 * Shared by the popup (which applies it) and the trigger (which references it via `aria-controls`)
 * so the convention only lives in one place.
 */
export function getComboboxPopupId(rootId: string | null | undefined) {
  return rootId == null ? undefined : `${rootId}-popup`;
}

/**
 * Whether `query` matches `selectedLabel` when surrounding whitespace on either side is ignored.
 */
export function matchesSelectedLabel(
  collatorFilter: Filter,
  selectedLabel: string,
  query: string,
): boolean {
  const trimmedSelected = selectedLabel.trim();
  const trimmedQuery = query.trim();
  return (
    trimmedSelected !== '' &&
    trimmedSelected.length === trimmedQuery.length &&
    collatorFilter.contains(trimmedSelected, trimmedQuery)
  );
}

/**
 * Keep all items visible while the query matches the single selection.
 * Each call to `contains` can supply its own label formatter.
 */
export function createComboboxFilter(coreFilter: Filter, selectedValue?: any): Filter {
  return {
    ...coreFilter,
    contains(item, query, itemToString?: FilterItemToString) {
      if (item == null) {
        return false;
      }
      if (!query) {
        return true;
      }
      if (selectedValue != null) {
        const label = stringifyAsLabel(selectedValue, itemToString?.selected ?? itemToString);
        if (matchesSelectedLabel(coreFilter, label, query)) {
          return true;
        }
      }

      return coreFilter.contains(item, query, itemToString);
    },
  };
}
