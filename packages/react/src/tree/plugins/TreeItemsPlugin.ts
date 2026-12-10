import type { TreeDefaultItem, TreeItemValue, TreeMultiple } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { countItem } from '../utils/countItem';
import { getItemIdKey } from '../utils/itemIdKey';
import { getRowsPerPage } from '../utils/viewport';
import type { TreeViewport } from '../utils/viewport';

export class TreeItemsPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private elements = new Map<string, HTMLElement>();

  /** The number of mounted `Tree.Checkbox` parts, keyed by item. */
  private checkboxCounts = new Map<string, number>();

  /**
   * Whether a `Tree.Checkbox` has ever mounted. It stays set while none is mounted, such
   * as while the filter matches nothing.
   */
  private rendersCheckboxes = false;

  /**
   * Whether the rows that unmounted rendered a `Tree.Checkbox`, so a row scrolled out of a
   * virtualized list keeps acting as it rendered, in a tree that renders checkboxes on some
   * rows only.
   */
  private unmountedCheckboxes = new Map<string, boolean>();

  /** The mounted list. */
  private viewport: TreeViewport | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    // Forgets the items removed while unmounted.
    void store.observe(selectors.itemMetaLookup, (lookup) => {
      for (const key of this.unmountedCheckboxes.keys()) {
        if (lookup[key] == null) {
          this.unmountedCheckboxes.delete(key);
        }
      }
    });
  }

  public getItemDOMElement(itemValue: TreeItemValue): HTMLElement | null {
    return this.elements.get(getItemIdKey(itemValue)) ?? null;
  }

  /** Whether the row of the item is rendered, or was before it unmounted. */
  public hasRendered(itemValue: TreeItemValue): boolean {
    const key = getItemIdKey(itemValue);
    return this.elements.has(key) || this.unmountedCheckboxes.has(key);
  }

  /**
   * Whether the item selects like a checkbox: its row renders a `Tree.Checkbox`. An unmounted
   * item does as its row last did, or, if it never rendered, such as one under a collapsed
   * parent, when the tree renders checkboxes. That guess is wrong for a never-rendered item
   * without a checkbox in a virtualized tree that mixes both, a case the tree accepts rather
   * than deferring the press, or the selection that follows focus with `multiple="opt-in"`.
   */
  public isCheckboxItem(itemValue: TreeItemValue): boolean {
    const key = getItemIdKey(itemValue);
    if (this.elements.has(key)) {
      return this.checkboxCounts.has(key);
    }
    return this.unmountedCheckboxes.get(key) ?? this.rendersCheckboxes;
  }

  /** Counts a `Tree.Checkbox` of an item's row. Returns the cleanup that uncounts it. */
  public registerCheckbox(itemValue: TreeItemValue): () => void {
    this.rendersCheckboxes = true;
    return countItem(this.checkboxCounts, itemValue);
  }

  public registerItemDOMElement(itemValue: TreeItemValue, element: HTMLElement): () => void {
    const key = getItemIdKey(itemValue);
    this.elements.set(key, element);
    this.unmountedCheckboxes.delete(key);
    return () => {
      if (this.elements.get(key) === element) {
        // Read before the row's checkbox, which unmounts after it, uncounts itself. An item
        // already removed isn't kept.
        if (selectors.hasItem(this.store.state, itemValue)) {
          this.unmountedCheckboxes.set(key, this.checkboxCounts.has(key));
        }
        this.elements.delete(key);
      }
    };
  }

  /**
   * @internal Attaches the mounted list, which keeps the focused row in view
   * until the returned function detaches it.
   */
  public attachViewport(viewport: TreeViewport): () => void {
    this.viewport = viewport;
    const unobserve = this.store.observe(
      selectors.focusedItemValue,
      (itemValue, previousItemId) => {
        if (this.viewport === viewport && itemValue != null && itemValue !== previousItemId) {
          this.revealItem(itemValue);
        }
      },
    );
    return () => {
      unobserve();
      if (this.viewport === viewport) {
        this.viewport = null;
      }
    };
  }

  /**
   * Scrolls the row of an item into view. The browser's focus scrolling is
   * suppressed, as it would also scroll every ancestor horizontally.
   */
  public revealItem(itemValue: TreeItemValue): void {
    this.viewport?.scrollToItem(itemValue);
  }

  /** Scrolls an element inside a row, such as a control, into view along both axes. */
  public revealElement(element: HTMLElement): void {
    this.viewport?.scrollElementIntoView(element);
  }

  /**
   * How many rows from the row of `itemValue` fit in the list: at least one, or `0`
   * while rows can't be measured.
   */
  public getPageSize(itemValue: TreeItemValue): number {
    const viewport = this.viewport;
    return viewport == null
      ? 0
      : getRowsPerPage(viewport.getScrollportHeight(), viewport.getRowHeight(itemValue));
  }

  /** Rebuilds all lookup tables from `state.items` and the current accessors. */
  public rebuildItemsState(): void {
    // The root already prepared them while rendering controlled items.
    this.store.update(
      this.store.itemMutation.prepareItemsState(
        this.store.state.items,
        this.store.state.itemCollection,
      ),
    );
  }

  public actions = {
    hasItem: (itemValue: TreeItemValue) => selectors.hasItem(this.store.state, itemValue),
    getItemModels: (itemValues: Iterable<TreeItemValue>) => {
      const models: TItem[] = [];
      for (const id of itemValues) {
        const model = selectors.itemModel(this.store.state, id);
        if (model != null) {
          models.push(model);
        }
      }
      return models;
    },
    getItemIndex: (itemValue: TreeItemValue) => selectors.itemIndex(this.store.state, itemValue),
    isItemDisabled: (itemValue: TreeItemValue) =>
      selectors.isItemDisabled(this.store.state, itemValue),
    getItemModel: (itemValue: TreeItemValue) => selectors.itemModel(this.store.state, itemValue),
    getChildValues: (itemValue: TreeItemValue | null) =>
      selectors.itemOrderedChildrenIds(this.store.state, itemValue).slice(),
    getItemDOMElement: (itemValue: TreeItemValue) => this.getItemDOMElement(itemValue),
    getParentValue: (itemValue: TreeItemValue) =>
      selectors.itemParentId(this.store.state, itemValue),
    getAncestorValues: (itemValue: TreeItemValue): TreeItemValue[] =>
      selectors.ancestorIds(this.store.state, itemValue).slice(),
  };
}
