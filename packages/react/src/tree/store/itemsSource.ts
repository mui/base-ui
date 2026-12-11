import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { warn } from '@base-ui/utils/warn';
import type { TreeItemLookupKey, TreeItemValue, TreeItemsState } from './types';
import { ITEM_READER_KEYS } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import { buildItemsState, getChangedParentKeys } from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';
import { EMPTY_SET } from './selectors';
import { getItemKey } from '../utils/itemKey';
import { areItemModelsEquivalent } from '../utils/areItemModelsEquivalent';

/*
 * Where the items of the tree come from: the parent that controls `items`, or the
 * tree itself. Both prepare the items state the rows render, take edits, and
 * receive the items the parent passes. A parent that controls the items gets
 * each edit as a proposal, which takes effect once it passes the items back,
 * while the tree commits the edits of its own items at once. Either way, the
 * source hands what took effect to the tree, which updates the state that
 * follows the items, such as the selection.
 */

/** The state the items source reads and writes. */
export interface TreeItemsSourceState<TItem> extends TreeItemsState<TItem> {
  items: readonly TItem[];
  /** The `items` prop, or `undefined` while the tree owns its items. */
  itemsProp: readonly TItem[] | undefined;
  itemCollection: InternalTreeItemCollection<TItem>;
  hasItemsChangeHandler: boolean;
}

/** The store of the items: the source reads its state and writes the items it installs. */
export interface TreeItemsSourceHost<TItem, State extends TreeItemsSourceState<TItem>> {
  readonly state: State;
  update(changes: Partial<TreeItemsSourceState<TItem>>): void;
}

/** What an items change that took effect did. */
export interface TreeItemsEffect<State> {
  /** The state with the items and their lookups, which the host doesn't hold yet after a commit. */
  state: State;
  /** The items it removed, with their descendants. The items it added back don't count. */
  removedValues: ReadonlySet<TreeItemValue>;
  /** The parents whose set of children it changed. */
  changedParentKeys: ReadonlySet<TreeItemLookupKey>;
  /** The children of each parent before the change. */
  previousChildren: TreeItemsState['itemOrderedChildValuesLookup'];
}

export interface TreeItemsSource<TItem, State extends TreeItemsSourceState<TItem>> {
  /**
   * The lookups of `items` read with `collection`. The root prepares controlled items as it
   * renders, so that its rows render them in the commit that passes them, and `receive()`
   * installs the same lookups.
   */
  prepare(
    items: readonly TItem[],
    collection: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem>;
  /**
   * Installs the items the host's props hold now, read with its collection: new controlled
   * items, which settle the changes proposed to the parent, or the same items read with a new
   * collection.
   */
  receive(items: readonly TItem[]): void;
  /**
   * Commits an edit, or proposes it to the parent that controls the items.
   * `build` returns the edit of the state it applies to, or `null` when it changes nothing.
   * `notify` reports a copy of its items to `onItemsChange`, and returns `false` when the
   * change was canceled. It can submit another edit, which doesn't build on this one.
   * Returns whether the edit was committed or proposed.
   */
  submit(
    build: (base: State) => TreeItemsEdit<TItem> | null,
    notify: (items: TItem[], edit: TreeItemsEdit<TItem>) => boolean,
  ): boolean;
}

/** The items of a tree without an `items` prop: it commits their edits at once. */
class OwnedItems<TItem, State extends TreeItemsSourceState<TItem>> implements TreeItemsSource<
  TItem,
  State
> {
  constructor(
    private readonly host: TreeItemsSourceHost<TItem, State>,
    private readonly apply: (effect: TreeItemsEffect<State>) => void,
  ) {}

  /** Nothing reuses them, and keeping them would keep the items removed since in memory. */
  public prepare(
    items: readonly TItem[],
    collection: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem> {
    return buildItemsState(items, collection);
  }

  public receive(items: readonly TItem[]): void {
    this.host.update({ items, ...buildItemsState(items, this.host.state.itemCollection) });
  }

  public submit(
    build: (base: State) => TreeItemsEdit<TItem> | null,
    notify: (items: TItem[], edit: TreeItemsEdit<TItem>) => boolean,
  ): boolean {
    const base = this.host.state;
    const edit = build(base);
    // A copy, so a handler that sorts it in place doesn't reorder the items the tree keeps.
    if (edit == null || !notify(edit.items.slice(), edit)) {
      return false;
    }
    const { state } = this.host;
    // `onItemsChange` changed the items, such as by passing an `items` prop with `flushSync`:
    // committing would overwrite them.
    if (state.items !== base.items) {
      return false;
    }
    const next = { ...state, items: edit.items, ...edit.lookups };
    this.apply({
      state: next,
      removedValues: getRemovedValues(edit.removedValues, next),
      changedParentKeys: getEditedParentKeys(base, edit),
      previousChildren: state.itemOrderedChildValuesLookup,
    });
    return true;
  }
}

interface Proposal<TItem, State> {
  items: readonly TItem[];
  /**
   * The state the proposal describes and the host's lookups when it was made. Only the latest
   * proposal keeps them: earlier ones can still be accepted, but their lookups are rebuilt
   * rather than reused.
   */
  snapshot: { state: State; hostLookups: TreeItemsState<TItem> } | null;
  /** The items this proposal and the ones it builds on removed. */
  removedValues: ReadonlySet<TreeItemValue>;
  /** The parents whose children this proposal and the ones it builds on changed. */
  changedParentKeys: ReadonlySet<TreeItemLookupKey>;
}

/**
 * The items of a parent that controls them: each edit is proposed to `onItemsChange`, and takes
 * effect once the parent passes the items back. The edits made in one task build on each other,
 * and the parent can pass back any of them.
 */
class ControlledItems<TItem, State extends TreeItemsSourceState<TItem>> implements TreeItemsSource<
  TItem,
  State
> {
  /** The proposals the parent hasn't passed back yet, oldest first. */
  private proposals: Proposal<TItem, State>[] = [];

  /** The items `onItemsChange` is being told about, before their proposal is recorded. */
  private notifyingItems: readonly TItem[] | null = null;

  /** Whether the current task proposed a change. The changes that follow in it build on it. */
  private batchOpen = false;

  /** The lookups `prepare()` returned last, with the items and collection they describe. */
  declare private prepared: {
    items: readonly TItem[];
    collection: InternalTreeItemCollection<TItem>;
    lookups: TreeItemsState<TItem>;
  } | null;

  constructor(
    private readonly host: TreeItemsSourceHost<TItem, State>,
    private readonly apply: (effect: TreeItemsEffect<State>) => void,
  ) {
    const { state } = host;
    // The lookups the host was created with, which the root prepares on its first render.
    this.prepared =
      state.itemsProp === undefined
        ? null
        : { items: state.items, collection: state.itemCollection, lookups: getLookups(state) };
  }

  public prepare(
    items: readonly TItem[],
    collection: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem> {
    const prepared = this.prepared;
    if (prepared != null && prepared.items === items && prepared.collection === collection) {
      return prepared.lookups;
    }
    const lookups =
      this.getProposedLookups(items, collection) ?? buildItemsState(items, collection);
    this.prepared = { items, collection, lookups };
    return lookups;
  }

  public receive(items: readonly TItem[]): void {
    const { state } = this.host;
    this.host.update({ items, ...this.prepare(items, state.itemCollection) });
    if (items !== state.items) {
      this.settle(items, state.itemOrderedChildValuesLookup);
    }
  }

  public submit(
    build: (base: State) => TreeItemsEdit<TItem> | null,
    notify: (items: TItem[], edit: TreeItemsEdit<TItem>) => boolean,
  ): boolean {
    if (!this.batchOpen && this.proposals.length > 0) {
      // A later task doesn't build on the proposals the parent ignored. The host already
      // holds the rendered items, so none of their children is new.
      this.settle(this.host.state.items, this.host.state.itemOrderedChildValuesLookup);
    }
    const latest = this.proposals.at(-1) ?? null;
    const base = latest?.snapshot?.state ?? this.host.state;
    const edit = build(base);
    if (edit == null) {
      return false;
    }
    if (!this.host.state.hasItemsChangeHandler) {
      if (process.env.NODE_ENV !== 'production') {
        warn(
          'a component with a controlled `items` prop tried to change its items, ' +
            'but no `onItemsChange` handler is set, so the change is dropped and the hierarchy ' +
            'stays as rendered. Handle `onItemsChange` and pass the new items back through ' +
            '`items`, or use `defaultItems` to let the component own them.',
        );
      }
      return false;
    }
    const { items: itemsBefore, itemOrderedChildValuesLookup: childrenBefore } = this.host.state;
    const previousNotifyingItems = this.notifyingItems;
    this.notifyingItems = edit.items;
    let notified: boolean;
    try {
      // A copy, so a handler that sorts it in place doesn't reorder the proposed items.
      notified = notify(edit.items.slice(), edit);
    } finally {
      this.notifyingItems = previousNotifyingItems;
    }
    if (!notified) {
      return false;
    }
    this.propose(latest, base, edit);
    // A `flushSync` parent already passed the items back from `onItemsChange`.
    if (this.host.state.items !== itemsBefore) {
      this.settle(this.host.state.items, childrenBefore);
    }
    return true;
  }

  /** Records a proposal of `edit`, made on `base`, the state of `latest` or the host's. */
  private propose(
    latest: Proposal<TItem, State> | null,
    base: State,
    edit: TreeItemsEdit<TItem>,
  ): void {
    if (!this.batchOpen) {
      this.batchOpen = true;
      queueMicrotask(() => {
        this.batchOpen = false;
      });
    }
    // The proposal it was built on, unless `onItemsChange` settled it. A change proposed from
    // `onItemsChange` is recorded before the one that called it, which doesn't build on it.
    const chained = latest != null && this.proposals.includes(latest) ? latest : null;
    const removedValues = new Set(chained?.removedValues);
    edit.removedValues?.forEach((id) => removedValues.add(id));
    const changedParentKeys = new Set(chained?.changedParentKeys);
    getEditedParentKeys(base, edit).forEach((key) => changedParentKeys.add(key));
    const previous = this.proposals.at(-1);
    if (previous != null) {
      // Only the latest proposal is built on, or has its lookups reused.
      previous.snapshot = null;
    }
    this.proposals.push({
      items: edit.items,
      snapshot: {
        state: { ...base, items: edit.items, ...edit.lookups },
        hostLookups: this.host.state,
      },
      removedValues,
      changedParentKeys,
    });
  }

  /**
   * The lookups of the latest proposal, the only one that keeps them, when `items` holds its
   * top-level items, such as the copy `onItemsChange` received, the host's lookups are the ones
   * it was made with, and `readers` are the ones it was built with.
   */
  private getProposedLookups(
    items: readonly TItem[],
    readers: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem> | null {
    const latest = this.proposals.at(-1);
    if (latest?.snapshot == null || !areArraysEqual(latest.items, items)) {
      return null;
    }
    const { hostLookups, state } = latest.snapshot;
    const current = this.host.state;
    if (
      hostLookups.itemModelLookup !== current.itemModelLookup ||
      hostLookups.itemMetaLookup !== current.itemMetaLookup ||
      hostLookups.itemOrderedChildValuesLookup !== current.itemOrderedChildValuesLookup ||
      ITEM_READER_KEYS.some((key) => state.itemCollection[key] !== readers[key])
    ) {
      return null;
    }
    return getLookups(state);
  }

  /**
   * Settles the proposals against the items the host holds, which replaced the ones with
   * `previousChildren`, and applies what the accepted one did.
   */
  private settle(
    items: readonly TItem[],
    previousChildren: TreeItemsState['itemOrderedChildValuesLookup'],
  ): void {
    const accepted = this.accept(items);
    if (accepted == null) {
      return;
    }
    const { state } = this.host;
    this.apply({
      state,
      removedValues: getRemovedValues(accepted.removedValues, state),
      changedParentKeys: accepted.changedParentKeys,
      previousChildren,
    });
  }

  /**
   * Settles the proposals against `items`: the latest proposal they match is accepted with the
   * ones it builds on, the later ones stay pending, and the others are rejected. Returns `null`
   * while `onItemsChange` passes back the items it is told about.
   */
  private accept(
    items: readonly TItem[],
  ): Pick<Proposal<TItem, State>, 'removedValues' | 'changedParentKeys'> | null {
    const matches = (expected: readonly TItem[]) =>
      areItemModelsEquivalent(items, expected, this.host.state.itemCollection);
    if (this.notifyingItems != null && matches(this.notifyingItems)) {
      return null;
    }
    const proposals = this.proposals;
    let acceptedIndex = proposals.length - 1;
    while (acceptedIndex >= 0 && !matches(proposals[acceptedIndex].items)) {
      acceptedIndex -= 1;
    }
    if (acceptedIndex === -1) {
      this.proposals = [];
      return { removedValues: EMPTY_SET, changedParentKeys: EMPTY_SET };
    }
    // The later proposals build on the accepted one, so the parent can still pass them back.
    this.proposals = proposals.slice(acceptedIndex + 1);
    return proposals[acceptedIndex];
  }
}

/**
 * Creates the source of the items in `host`, which hands each change that takes effect to
 * `apply`. The props of `host` tell whether the parent or the tree owns the items.
 */
export function createTreeItemsSource<TItem, State extends TreeItemsSourceState<TItem>>(
  host: TreeItemsSourceHost<TItem, State>,
  apply: (effect: TreeItemsEffect<State>) => void,
): TreeItemsSource<TItem, State> {
  const owned = new OwnedItems(host, apply);
  const controlled = new ControlledItems(host, apply);
  const current = () => (host.state.itemsProp === undefined ? owned : controlled);
  return {
    prepare: (items, collection) => current().prepare(items, collection),
    receive: (items) => current().receive(items),
    submit: (build, notify) => current().submit(build, notify),
  };
}

function getLookups<TItem>(state: TreeItemsState<TItem>): TreeItemsState<TItem> {
  const { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup } = state;
  return { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup };
}

/** The parents whose set of children `edit` changed in `base`. */
function getEditedParentKeys<TItem>(
  base: TreeItemsState<TItem>,
  edit: TreeItemsEdit<TItem>,
): ReadonlySet<TreeItemLookupKey> {
  const children = edit.lookups.itemOrderedChildValuesLookup;
  return children == null
    ? EMPTY_SET
    : getChangedParentKeys(base.itemOrderedChildValuesLookup, children);
}

/** The values of `removedValues` that `state` doesn't hold, such as an item added back. */
function getRemovedValues(
  removedValues: ReadonlySet<TreeItemValue> | undefined,
  state: TreeItemsState,
): ReadonlySet<TreeItemValue> {
  if (removedValues == null || removedValues.size === 0) {
    return EMPTY_SET;
  }
  const removed = new Set<TreeItemValue>();
  for (const id of removedValues) {
    if (state.itemMetaLookup[getItemKey(id)] == null) {
      removed.add(id);
    }
  }
  return removed;
}
