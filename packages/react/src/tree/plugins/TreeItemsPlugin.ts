import type {
  TreeDefaultItem,
  TreeItemId,
  TreeItemKind,
  TreeItemPartKind,
  TreeMultiple,
} from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { buildItemsState } from '../store/itemIndex';
import { countItem } from '../utils/countItem';
import { getItemIdKey } from '../utils/itemIdKey';
import { getRowsPerPage } from '../utils/viewport';
import type { TreeViewport } from '../utils/viewport';

export class TreeItemsPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private elements = new Map<string, { element: HTMLElement; kind: TreeItemPartKind }>();

  /** The number of mounted `Tree.Checkbox` parts, keyed by item. */
  private checkboxCounts = new Map<string, number>();

  /**
   * Whether a `Tree.Checkbox` has ever mounted. It stays set while none is mounted, such
   * as while the filter matches nothing.
   */
  private rendersCheckboxes = false;

  /**
   * The kind of the rows that unmounted, so a row scrolled out of a virtualized list keeps
   * acting as it rendered, in a tree that mixes kinds.
   */
  private unmountedKinds = new Map<string, TreeItemKind>();

  /** The mounted list. */
  private viewport: TreeViewport | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    // Forgets the items removed while unmounted.
    void store.observe(selectors.itemMetaLookup, (lookup) => {
      for (const key of this.unmountedKinds.keys()) {
        if (lookup[key] == null) {
          this.unmountedKinds.delete(key);
        }
      }
    });
  }

  public getItemDOMElement(itemId: TreeItemId): HTMLElement | null {
    return this.elements.get(getItemIdKey(itemId))?.element ?? null;
  }

  /** How a press acts on the item as it renders, or rendered last while unmounted. */
  public getItemKind(itemId: TreeItemId): TreeItemKind {
    const key = getItemIdKey(itemId);
    const entry = this.elements.get(key);
    if (entry == null) {
      return this.unmountedKinds.get(key) ?? 'item';
    }
    return entry.kind === 'item' && this.checkboxCounts.has(key) ? 'checkbox' : entry.kind;
  }

  /** Whether the row of the item is rendered, or was before it unmounted. */
  public hasRendered(itemId: TreeItemId): boolean {
    const key = getItemIdKey(itemId);
    return this.elements.has(key) || this.unmountedKinds.has(key);
  }

  /**
   * Whether the item selects like a checkbox: its row renders a `Tree.Checkbox`. An unmounted
   * item does as its row last did, or, if it never rendered, such as one under a collapsed
   * parent, when the tree renders checkboxes. That guess is wrong for a never-rendered item
   * without a checkbox in a virtualized tree that mixes both, a case the tree accepts rather
   * than deferring the press, or the selection that follows focus with `multiple="opt-in"`.
   */
  public isCheckboxItem(itemId: TreeItemId): boolean {
    if (this.hasRendered(itemId)) {
      return this.getItemKind(itemId) === 'checkbox';
    }
    return this.rendersCheckboxes;
  }

  /** Counts a `Tree.Checkbox` of an item's row. Returns the cleanup that uncounts it. */
  public registerCheckbox(itemId: TreeItemId): () => void {
    this.rendersCheckboxes = true;
    return countItem(this.checkboxCounts, itemId);
  }

  public registerItemDOMElement(
    itemId: TreeItemId,
    element: HTMLElement,
    kind: TreeItemPartKind,
  ): () => void {
    const key = getItemIdKey(itemId);
    const entry = { element, kind };
    this.elements.set(key, entry);
    this.unmountedKinds.delete(key);
    return () => {
      if (this.elements.get(key) === entry) {
        // Read before the row's checkbox, which unmounts after it, uncounts itself. An item
        // already removed isn't kept.
        if (selectors.hasItem(this.store.state, itemId)) {
          this.unmountedKinds.set(key, this.getItemKind(itemId));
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
    const unobserve = this.store.observe(selectors.focusedItemId, (itemId, previousItemId) => {
      if (this.viewport === viewport && itemId != null && itemId !== previousItemId) {
        this.revealItem(itemId);
      }
    });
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
  public revealItem(itemId: TreeItemId): void {
    this.viewport?.scrollToItem(itemId);
  }

  /** Scrolls an element inside a row, such as a control, into view along both axes. */
  public revealElement(element: HTMLElement): void {
    this.viewport?.scrollElementIntoView(element);
  }

  /**
   * How many rows from the row of `itemId` fit in the list: at least one, or `0`
   * while rows can't be measured.
   */
  public getPageSize(itemId: TreeItemId): number {
    const viewport = this.viewport;
    return viewport == null
      ? 0
      : getRowsPerPage(viewport.getScrollportHeight(), viewport.getRowHeight(itemId));
  }

  /** Rebuilds all lookup tables from `state.items` and the current accessors. */
  public rebuildItemsState(): void {
    const { state } = this.store;
    this.store.update(buildItemsState(state.items, state.itemCollection));
  }

  public actions = {
    hasItem: (itemId: TreeItemId) => selectors.hasItem(this.store.state, itemId),
    getItemModels: (itemIds: Iterable<TreeItemId>) => {
      const models: TItem[] = [];
      for (const id of itemIds) {
        const model = selectors.itemModel(this.store.state, id);
        if (model != null) {
          models.push(model);
        }
      }
      return models;
    },
    getItemIndex: (itemId: TreeItemId) => selectors.itemIndex(this.store.state, itemId),
    isItemDisabled: (itemId: TreeItemId) => selectors.isItemDisabled(this.store.state, itemId),
    getItemModel: (itemId: TreeItemId) => selectors.itemModel(this.store.state, itemId),
    getChildIds: (itemId: TreeItemId | null) =>
      selectors.itemOrderedChildrenIds(this.store.state, itemId).slice(),
    getItemDOMElement: (itemId: TreeItemId) => this.getItemDOMElement(itemId),
    getParentId: (itemId: TreeItemId) => selectors.itemParentId(this.store.state, itemId),
    getAncestorIds: (itemId: TreeItemId): TreeItemId[] =>
      selectors.ancestorIds(this.store.state, itemId).slice(),
  };
}
