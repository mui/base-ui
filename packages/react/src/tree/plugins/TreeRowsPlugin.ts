import type { TreeDefaultItem, TreeItemValue, TreeMultiple } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { countItem } from '../utils/countItem';
import { getRowsPerPage } from '../utils/viewport';
import type { TreeViewport } from '../utils/viewport';

export class TreeRowsPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private elements = new Map<TreeItemValue, HTMLElement>();

  private checkboxCounts = new Map<TreeItemValue, number>();

  /** Stays `true` while none is mounted, such as while the filter matches nothing. */
  private rendersCheckboxes = false;

  /**
   * Whether each unmounted row had a checkbox, so a row scrolled out of a virtualized list keeps
   * acting as it rendered.
   */
  private unmountedCheckboxes = new Map<TreeItemValue, boolean>();

  private viewport: TreeViewport | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    void store.observe(selectors.itemMetaLookup, (lookup) => {
      for (const itemValue of this.unmountedCheckboxes.keys()) {
        if (!lookup.has(itemValue)) {
          this.unmountedCheckboxes.delete(itemValue);
        }
      }
    });
  }

  public getItemDOMElement(itemValue: TreeItemValue): HTMLElement | null {
    return this.elements.get(itemValue) ?? null;
  }

  public hasRendered(itemValue: TreeItemValue): boolean {
    return this.getRenderedCheckbox(itemValue) !== undefined;
  }

  /** `undefined` for a row that never rendered. */
  private getRenderedCheckbox(itemValue: TreeItemValue): boolean | undefined {
    return this.elements.has(itemValue)
      ? this.checkboxCounts.has(itemValue)
      : this.unmountedCheckboxes.get(itemValue);
  }

  /**
   * A key can reach a virtualized row before it renders. Assume it has a checkbox
   * if any row did, so the press doesn't have to wait for the row to mount.
   */
  public isCheckboxItem(itemValue: TreeItemValue): boolean {
    return this.getRenderedCheckbox(itemValue) ?? this.rendersCheckboxes;
  }

  /**
   * Only infer a checkbox for a never-rendered folder if every row we have seen
   * has one. Check this at most once per mutation, even when many folders change.
   */
  public getCheckboxPredicateForMutation() {
    let allHaveCheckboxes: boolean | undefined;
    return (itemValue: TreeItemValue) => {
      const known = this.getRenderedCheckbox(itemValue);
      if (known !== undefined) {
        return known;
      }
      allHaveCheckboxes ??= this.allRowsHaveCheckboxes();
      return allHaveCheckboxes;
    };
  }

  private allRowsHaveCheckboxes(): boolean {
    if (
      this.elements.size !== this.checkboxCounts.size ||
      (this.elements.size === 0 && this.unmountedCheckboxes.size === 0)
    ) {
      return false;
    }
    for (const hasCheckbox of this.unmountedCheckboxes.values()) {
      if (!hasCheckbox) {
        return false;
      }
    }
    return true;
  }

  public registerCheckbox(itemValue: TreeItemValue): () => void {
    this.rendersCheckboxes = true;
    return countItem(this.checkboxCounts, itemValue);
  }

  public registerItemDOMElement(itemValue: TreeItemValue, element: HTMLElement): () => void {
    this.elements.set(itemValue, element);
    this.unmountedCheckboxes.delete(itemValue);
    return () => {
      if (this.elements.get(itemValue) === element) {
        // Read before the row's checkbox, which unmounts after it, uncounts itself.
        if (selectors.hasItem(this.store.state, itemValue)) {
          this.unmountedCheckboxes.set(itemValue, this.checkboxCounts.has(itemValue));
        }
        this.elements.delete(itemValue);
      }
    };
  }

  /** @internal */
  public attachViewport(viewport: TreeViewport): () => void {
    this.viewport = viewport;
    const unobserve = this.store.observe(
      selectors.focusedItemValue,
      (itemValue, previousItemValue) => {
        if (this.viewport === viewport && itemValue != null && itemValue !== previousItemValue) {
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

  public revealItem(itemValue: TreeItemValue): void {
    this.viewport?.scrollToItem(itemValue);
  }

  public revealElement(element: HTMLElement): void {
    this.viewport?.scrollElementIntoView(element);
  }

  /** `0` while rows can't be measured. */
  public getPageSize(itemValue: TreeItemValue): number {
    const viewport = this.viewport;
    return viewport == null
      ? 0
      : getRowsPerPage(viewport.getScrollportHeight(), viewport.getRowHeight(itemValue));
  }
}
