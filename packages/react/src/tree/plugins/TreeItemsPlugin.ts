import type { TreeDefaultItem, TreeItemId, TreeItemKind, TreeMultiple } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { buildItemsState } from '../store/itemIndex';
import { getItemIdKey } from '../utils/itemIdKey';
import { getRowsPerPage } from '../utils/viewport';
import type { TreeViewport } from '../utils/viewport';

export class TreeItemsPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private elements = new Map<string, { element: HTMLElement; kind: TreeItemKind }>();

  /**
   * Whether a `Tree.CheckboxItem` has ever mounted. It stays set while none is mounted, such
   * as while the filter matches nothing.
   */
  private rendersCheckboxItems = false;

  /**
   * Whether the rows that unmounted selected like a checkbox, so a tree that mixes both
   * keeps each kind for a row scrolled out of a virtualized list.
   */
  private unmountedCheckboxes = new Map<string, boolean>();

  /** The mounted list. */
  private viewport: TreeViewport | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  public getItemDOMElement(itemId: TreeItemId): HTMLElement | null {
    return this.elements.get(getItemIdKey(itemId))?.element ?? null;
  }

  /** The part the item renders as. A grid row with a checkbox selects like `Tree.CheckboxItem`. */
  public getItemKind(itemId: TreeItemId): TreeItemKind {
    const kind = this.elements.get(getItemIdKey(itemId))?.kind ?? 'item';
    return kind === 'item' && this.store.grid?.hasRowCheckbox(itemId) ? 'checkbox' : kind;
  }

  /**
   * Whether the item selects like a checkbox. An unmounted item does as its row last did,
   * or, if it never rendered, such as one under a collapsed parent, when the tree renders
   * checkboxes.
   */
  public isCheckboxItem(itemId: TreeItemId): boolean {
    const key = getItemIdKey(itemId);
    if (this.elements.has(key)) {
      return this.getItemKind(itemId) === 'checkbox';
    }
    return (
      this.unmountedCheckboxes.get(key) ??
      (this.rendersCheckboxItems || (this.store.grid?.hasRowCheckboxes() ?? false))
    );
  }

  public registerItemDOMElement(
    itemId: TreeItemId,
    element: HTMLElement,
    kind: TreeItemKind,
  ): () => void {
    const key = getItemIdKey(itemId);
    const entry = { element, kind };
    this.elements.set(key, entry);
    if (kind === 'checkbox') {
      this.rendersCheckboxItems = true;
    }
    return () => {
      if (this.elements.get(key) === entry) {
        // Read before the row's checkbox, which unmounts after it, uncounts itself.
        this.unmountedCheckboxes.set(key, this.getItemKind(itemId) === 'checkbox');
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
