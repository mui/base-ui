import { stringifyLocale } from '@base-ui/utils/stringifyLocale';
import { stringifyAsLabel } from './resolveValueLabel';

const filterCache = new Map<string, Filter>();
const NON_ALPHANUMERIC = /[^a-z0-9]/g;

/**
 * Lowercased ASCII letters and digits of `text`, or `null` when `text` has non-ASCII characters.
 */
function getAsciiSearchKey(text: string): string | null {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 0x7f) {
      return null;
    }
  }
  return text.toLowerCase().replace(NON_ALPHANUMERIC, '');
}

export function getFilter(options: GetFilterParameters = {}): Filter {
  const { locale, ...restOptions } = options;
  const collatorOptions: Intl.CollatorOptions = {
    usage: 'search',
    sensitivity: 'base',
    ignorePunctuation: true,
    ...restOptions,
  };

  const cacheKey = `${stringifyLocale(locale)}|${JSON.stringify(collatorOptions)}`;
  const cachedFilter = filterCache.get(cacheKey);

  if (cachedFilter) {
    return cachedFilter;
  }

  const collator = new Intl.Collator(locale, collatorOptions);
  const resolvedOptions = collator.resolvedOptions();
  // Sort tailorings can equate different letters (Lithuanian sorts "y" as "i"), and numeric
  // collation equates different digit sequences ("01" and "1"). Search collation does neither.
  const canRejectByAsciiKey = resolvedOptions.usage === 'search' && !resolvedOptions.numeric;
  let lastQuery: string | undefined;
  let lastQueryKey: string | null = null;

  const filter: Filter = {
    contains<Item>(item: Item, query: string, itemToString?: (item: Item) => string) {
      if (!query) {
        return true;
      }

      const itemString = stringifyAsLabel(item, itemToString);

      if (canRejectByAsciiKey) {
        if (query !== lastQuery) {
          lastQuery = query;
          lastQueryKey = getAsciiSearchKey(query);
        }
        // Comparing every query-length slice with the collator is slow for long lists. Two ASCII
        // strings the collator considers equal share the same key, so a missing key substring
        // means no slice can match.
        if (lastQueryKey) {
          const itemKey = getAsciiSearchKey(itemString);
          if (itemKey !== null && !itemKey.includes(lastQueryKey)) {
            return false;
          }
        }
      }

      for (let i = 0; i <= itemString.length - query.length; i += 1) {
        if (collator.compare(itemString.slice(i, i + query.length), query) === 0) {
          return true;
        }
      }

      return false;
    },
    startsWith<Item>(item: Item, query: string, itemToString?: (item: Item) => string) {
      if (!query) {
        return true;
      }

      const itemString = stringifyAsLabel(item, itemToString);

      return collator.compare(itemString.slice(0, query.length), query) === 0;
    },
    endsWith<Item>(item: Item, query: string, itemToString?: (item: Item) => string) {
      if (!query) {
        return true;
      }

      const itemString = stringifyAsLabel(item, itemToString);
      const queryLength = query.length;

      return (
        itemString.length >= queryLength &&
        collator.compare(itemString.slice(itemString.length - queryLength), query) === 0
      );
    },
  };

  filterCache.set(cacheKey, filter);
  return filter;
}

export interface GetFilterParameters extends Intl.CollatorOptions {
  /**
   * The locale to use for string comparison.
   * Defaults to the user's runtime locale.
   */
  locale?: Intl.LocalesArgument | undefined;
}

export interface Filter {
  /** Returns whether the item matches the query anywhere. */
  contains: <Item>(item: Item, query: string, itemToString?: (item: Item) => string) => boolean;
  /** Returns whether the item starts with the query. */
  startsWith: <Item>(item: Item, query: string, itemToString?: (item: Item) => string) => boolean;
  /** Returns whether the item ends with the query. */
  endsWith: <Item>(item: Item, query: string, itemToString?: (item: Item) => string) => boolean;
}
