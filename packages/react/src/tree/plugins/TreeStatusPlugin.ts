import type { TreeItemValue, TreeState } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import type { TreeStatusChange, TreeStatusSelectionChange } from '../status/TreeStatus';
import { normalizeSelectedItems, selectors } from '../store/selectors';
import { haveSameMembers } from '../utils/haveSameMembers';
import type { SelectionModel } from './TreeSelectionPlugin';

/** How long the number of matches waits for the query to settle before it's announced. */
export const FILTER_ANNOUNCEMENT_DELAY = 500;

const FILTER_ANNOUNCEMENT_TIMEOUT = 'status-filter-announcement';

/**
 * The items a selection model selects, leaving out those that don't support selection.
 * Ids missing from the items count, such as the ones the app filters out itself.
 */
function getSelectedValues(state: TreeState, model: SelectionModel): readonly TreeItemValue[] {
  return normalizeSelectedItems(model).filter(
    (id) => selectors.itemMeta(state, id)?.selectable ?? true,
  );
}

/**
 * Describes a selection change: names the item when a single one is selected or
 * deselected, or when a change that replaces the selection leaves it the only one
 * selected, and counts the selected items in multiple selection, unless the change
 * only selects the first item or deselects the last one.
 */
function getSelectionChange(
  state: TreeState,
  previousModel: SelectionModel,
  model: SelectionModel,
): TreeStatusSelectionChange | null {
  const selected = getSelectedValues(state, model);
  const previous = getSelectedValues(state, previousModel);
  const selectedSet = new Set(selected);
  const previousSet = new Set(previous);
  const added = selected.filter((id) => !previousSet.has(id));
  const removed = previous.filter((id) => !selectedSet.has(id));

  let item: { itemValue: TreeItemValue; selected: boolean } | null = null;
  if (added.length === 1 && removed.length === 0) {
    item = { itemValue: added[0], selected: true };
  } else if (removed.length === 1 && added.length === 0) {
    item = { itemValue: removed[0], selected: false };
  } else if (selected.length === 1 && added.length > 0) {
    item = { itemValue: selected[0], selected: true };
  }
  const label = item == null ? '' : selectors.itemLabel(state, item.itemValue);
  const namedItem = item == null || label === '' ? null : { ...item, label };

  const hasCount =
    state.multiple !== false && (namedItem == null || selected.length > 1 || previous.length > 1);
  if (namedItem == null && !hasCount) {
    return null;
  }
  return { type: 'selection', item: namedItem, count: hasCount ? selected.length : null };
}

/**
 * Records the latest change `Tree.Status` announces. Installed by `Tree.Status`,
 * and only listens while one is mounted.
 */
export class TreeStatusPlugin {
  /** Adds the status announcements to a store. Installed by `Tree.Status`. */
  static install(store: TreeStore<any, any>): TreeStatusPlugin {
    store.status ??= new TreeStatusPlugin(store);
    return store.status;
  }

  private mountedCount = 0;

  private unsubscribe: (() => void) | null = null;

  /** The selection the last announcement describes. */
  private announcedSelection: SelectionModel = null;

  /**
   * The selection a press or a key proposed, announced once the tree selects
   * it. `undefined` when there is none.
   */
  private userSelection: SelectionModel | undefined = undefined;

  constructor(private readonly store: TreeStore<any, any>) {}

  /** Counts a mounted `Tree.Status`, listening while there is one. Returns the disposer. */
  public enable = (): (() => void) => {
    this.mountedCount += 1;
    if (this.mountedCount === 1) {
      this.unsubscribe = this.subscribe();
    }
    let disposed = false;
    return () => {
      if (disposed) {
        return;
      }
      disposed = true;
      this.mountedCount -= 1;
      if (this.mountedCount === 0) {
        this.unsubscribe?.();
        this.unsubscribe = null;
        // A status that mounts again must not replay the last change.
        this.setChange(null);
      }
    };
  };

  /**
   * Called before the tree proposes a selection: `model` for a press or a key,
   * announced once the tree selects it, and `undefined` for a change made
   * through `actionsRef`, which replaces the earlier proposal. Changes that
   * follow a change to the items, or that a controlled parent applies instead
   * of the proposal, are not announced either.
   */
  public handleSelectionProposal(model: SelectionModel | undefined): void {
    if (this.mountedCount > 0) {
      this.userSelection = model;
    }
  }

  /** Called when the proposal of `model` was canceled. */
  public discardUserSelection(model: SelectionModel): void {
    if (this.userSelection === model) {
      this.userSelection = undefined;
    }
  }

  /** Announces the selection once it changes. */
  public handleSelectionChange = (): void => {
    const { state } = this.store;
    const model = state.selectedValue;
    const previousModel = this.announcedSelection;
    if (this.mountedCount === 0 || model === previousModel) {
      return;
    }
    this.announcedSelection = model;
    const userSelection = this.userSelection;
    // Any other change supersedes the proposal, which a controlled parent ignored.
    this.userSelection = undefined;
    if (userSelection !== undefined && haveSameMembers(userSelection, model)) {
      const change = getSelectionChange(state, previousModel, model);
      if (change != null) {
        this.setChange(change);
      }
    }
  };

  private subscribe(): () => void {
    const { store } = this;
    this.announcedSelection = store.state.selectedValue;
    this.userSelection = undefined;
    const unsubscribers = [
      store.observe((state) => state.selectedValue, this.handleSelectionChange),
      // Only a change to what decides the matches is announced: a count that
      // changes because the items did would talk over their own change.
      store.observe(
        (state) => store.filtering?.getSession(state),
        (session, previousSession) => {
          if (session === previousSession) {
            return;
          }
          if (store.filtering!.getMatchCount(store.state) == null) {
            this.setChange(null);
            return;
          }
          // Waits for the user to stop typing, so that only the final count is announced.
          store.timeoutManager.start(FILTER_ANNOUNCEMENT_TIMEOUT, FILTER_ANNOUNCEMENT_DELAY, () => {
            const matchCount = store.filtering!.getMatchCount(store.state);
            this.setChange(matchCount == null ? null : { type: 'filter', matchCount });
          });
        },
      ),
    ];
    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
    };
  }

  private setChange(change: TreeStatusChange | null): void {
    // The latest change replaces a pending number of matches.
    this.store.timeoutManager.clear(FILTER_ANNOUNCEMENT_TIMEOUT);
    this.store.set('statusChange', change);
  }
}
