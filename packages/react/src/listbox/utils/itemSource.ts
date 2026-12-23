/**
 * What the list reads about its items, by position. The items are the `items` collection when the
 * root has one, which includes those that aren't rendered, and the rendered items otherwise.
 */
export interface ItemSource {
  /** How many positions there are. */
  readonly size: number;
  /** Whether there's an item at a position. */
  has: (index: number) => boolean;
  /** The value of the item at a position, or `undefined` when there's no item. */
  valueAt: (index: number) => any;
  /** The position of the item with a value, or `-1`. */
  indexOf: (value: unknown) => number;
  /**
   * The label of the item at a position, used by typeahead: `null` when it has none, and
   * `undefined` when it's matched by its text instead.
   */
  getLabel: (index: number) => string | null | undefined;
  /** Whether the item at a position is disabled on its own. */
  isDisabled: (index: number) => boolean;
}
