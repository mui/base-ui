import { error } from '@base-ui/utils/error';
import type { ItemSource } from './itemSource';

/** What a rendered item tells the list about itself. */
export interface RenderedItem {
  value: any;
  /** The item's own disabled state, without the root's. */
  disabled: boolean;
  /** The item's `label` prop. Without one, the item is matched by its text when the user types. */
  label: string | undefined;
}

/**
 * The rendered items of a list that has no data for them, by position. A position has no item
 * while its item is still registering.
 */
export class RenderedItems implements ItemSource {
  private items: Array<RenderedItem | undefined> = [];

  /**
   * The position of each value, built on the first lookup after the items change, since values
   * are looked up on every pointer move and key press. The first item with a value wins.
   */
  private indexByValue: Map<any, number> | undefined;

  get size() {
    return this.items.length;
  }

  has(index: number) {
    return this.items[index] !== undefined;
  }

  valueAt(index: number) {
    return this.items[index]?.value;
  }

  indexOf(value: unknown) {
    if (!this.indexByValue) {
      this.indexByValue = new Map();
      for (let index = this.items.length - 1; index >= 0; index -= 1) {
        const item = this.items[index];
        if (item !== undefined) {
          this.indexByValue.set(item.value, index);
        }
      }
    }
    return this.indexByValue.get(value) ?? -1;
  }

  getLabel(index: number) {
    return this.items[index]?.label;
  }

  isDisabled(index: number) {
    return this.items[index]?.disabled ?? false;
  }

  /** Records the item at a position again after its props changed. */
  set(index: number, item: RenderedItem) {
    this.items[index] = { value: item.value, disabled: item.disabled, label: item.label };
    this.indexByValue = undefined;
  }

  /** Replaces every item when items are added, removed or reordered. */
  replaceAll(items: Iterable<RenderedItem & { index: number }>) {
    this.items = [];
    this.indexByValue = undefined;
    for (const item of items) {
      this.set(item.index, item);
    }
  }

  /** Check the completed batch so items can swap values without a temporary duplicate. */
  reportDuplicates() {
    if (process.env.NODE_ENV !== 'production') {
      const seenValues = new Set();
      for (const item of this.items) {
        if (item === undefined) {
          continue;
        }
        if (seenValues.has(item.value)) {
          reportDuplicateValue(item.value);
          break;
        }
        seenValues.add(item.value);
      }
    }
  }
}

function reportDuplicateValue(value: unknown) {
  error(
    `Two <Listbox.Item> parts have the value ${String(value)}, so selection and ` +
      'keyboard navigation cannot tell them apart. Give each item a unique value.',
  );
}
