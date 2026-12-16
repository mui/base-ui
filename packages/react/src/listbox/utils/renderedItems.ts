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

  /** The position of the first item whose value passes a test, or `-1`. */
  private findIndex(test: (value: any, index: number) => boolean) {
    return this.items.findIndex((item, index) => item !== undefined && test(item.value, index));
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

  /**
   * Logs an error in development when another item has the value of the item at a position. Used
   * after an item's value changed, once every item that changed with it is recorded. An item
   * removed in the same commit stays recorded until the list registers its items again, so
   * `isRendered` tells whether the item at a position is still in the list.
   */
  reportDuplicateOf(index: number, isRendered: (index: number) => boolean) {
    if (process.env.NODE_ENV !== 'production') {
      const item = this.items[index];
      if (
        item !== undefined &&
        this.findIndex(
          (value, otherIndex) =>
            otherIndex !== index && Object.is(value, item.value) && isRendered(otherIndex),
        ) !== -1
      ) {
        reportDuplicateValue(item.value);
      }
    }
  }

  /** Replaces every item when items are added, removed or reordered. */
  replaceAll(items: Iterable<RenderedItem & { index: number }>) {
    this.items = [];
    this.indexByValue = undefined;
    for (const item of items) {
      this.set(item.index, item);
    }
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
