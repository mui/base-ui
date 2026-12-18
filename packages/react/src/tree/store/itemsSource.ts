import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { NOOP } from '@base-ui/utils/empty';
import { Timeout } from '@base-ui/utils/useTimeout';
import { warn } from '@base-ui/utils/warn';
import type { TreeItemLookupKey, TreeItemValue, TreeItemsState } from './types';
import { ITEM_READER_KEYS } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import { buildItemsState, getChangedParentKeys } from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';
import { EMPTY_SET } from './selectors';
import { getLookups, hasItem } from './itemLookups';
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
interface TreeItemsSourceHost<TItem, State extends TreeItemsSourceState<TItem>> {
  readonly state: State;
  update(changes: Partial<TreeItemsSourceState<TItem>>): void;
}

/** What an items change that took effect did. */
export interface TreeItemsEffect<State> {
  /** The state with the items and their lookups, which the host doesn't hold yet after a commit. */
  state: State;
  /** The items it removed, with their descendants. The items it added back don't count. */
  removedValues: ReadonlySet<TreeItemValue>;
  /** The parents whose set of children it changed, found once read. */
  readonly changedParentKeys: ReadonlySet<TreeItemLookupKey>;
  /** The hierarchy before the change, including the metadata of removed items. */
  previousItems: TreeItemsState;
}

export interface TreeItemsSource<TItem, State extends TreeItemsSourceState<TItem>> {
  /**
   * The lookups of controlled `items` read with `collection`. The root prepares them as it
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
class OwnedItems<TItem, State extends TreeItemsSourceState<TItem>> implements Omit<
  TreeItemsSource<TItem, State>,
  'prepare'
> {
  constructor(
    private readonly host: TreeItemsSourceHost<TItem, State>,
    private readonly apply: (effect: TreeItemsEffect<State>) => void,
  ) {}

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
    this.apply(
      createEffect(
        next,
        getRemovedValues(edit.removedValues, next),
        readEditedParentKeys(base, edit),
        state,
      ),
    );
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
  /** Finds the parents whose children this proposal and the ones it builds on changed. */
  readChangedParentKeys: () => ReadonlySet<TreeItemLookupKey>;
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

  // A handler can await each transaction before React commits the parent's updates.
  // Keep the batch open through those microtasks.
  private batch = Timeout.create();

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
      this.settle(items, state);
    }
  }

  public submit(
    build: (base: State) => TreeItemsEdit<TItem> | null,
    notify: (items: TItem[], edit: TreeItemsEdit<TItem>) => boolean,
  ): boolean {
    if (this.proposals.length > 0 && !this.batch.isStarted()) {
      // A later task doesn't build on the proposals the parent ignored. The host already
      // holds the rendered items, so none of their children is new.
      this.settle(this.host.state.items, this.host.state);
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
    const before = this.host.state;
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
    if (this.host.state.items !== before.items) {
      this.settle(this.host.state.items, before);
    }
    return true;
  }

  /** Records a proposal of `edit`, made on `base`, the state of `latest` or the host's. */
  private propose(
    latest: Proposal<TItem, State> | null,
    base: State,
    edit: TreeItemsEdit<TItem>,
  ): void {
    if (!this.batch.isStarted()) {
      this.batch.start(0, NOOP);
    }
    // The proposal it was built on, unless `onItemsChange` settled it. A change proposed from
    // `onItemsChange` is recorded before the one that called it, which doesn't build on it.
    const chained = latest != null && this.proposals.includes(latest) ? latest : null;
    const removedValues = new Set(chained?.removedValues);
    edit.removedValues?.forEach((id) => removedValues.add(id));
    const readChainedKeys = chained?.readChangedParentKeys;
    const readEditedKeys = readEditedParentKeys(base, edit);
    const readChangedParentKeys = once(() => {
      const keys = new Set(readChainedKeys?.());
      readEditedKeys().forEach((key) => keys.add(key));
      return keys;
    });
    const previous = this.proposals.at(-1);
    if (previous != null) {
      // Only the latest proposal is built on, or has its lookups reused.
      previous.snapshot = null;
    }
    this.proposals.push({
      items: edit.items,
      snapshot: {
        state: { ...base, items: edit.items, ...edit.lookups },
        hostLookups: getLookups(this.host.state),
      },
      removedValues,
      readChangedParentKeys,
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
   * Settles the proposals against the items the host holds and applies the accepted edit.
   */
  private settle(items: readonly TItem[], previousItems: TreeItemsState): void {
    const accepted = this.accept(items);
    if (accepted == null) {
      return;
    }
    const { state } = this.host;
    this.apply(
      createEffect(
        state,
        getRemovedValues(accepted.removedValues, state),
        accepted.readChangedParentKeys,
        previousItems,
      ),
    );
  }

  /**
   * Settles the proposals against `items`: the latest proposal they match is accepted with the
   * ones it builds on, the later ones stay pending, and the others are rejected. Returns `null`
   * while `onItemsChange` passes back the items it is told about.
   */
  private accept(
    items: readonly TItem[],
  ): Pick<Proposal<TItem, State>, 'removedValues' | 'readChangedParentKeys'> | null {
    const matches = (expected: readonly TItem[]) => {
      if (areItemModelsEquivalent(items, expected, this.host.state.itemCollection)) {
        return true;
      }
      // A parent can sort the top-level items before passing them back. Their order
      // changes the lookups, but the edit's removals and changed parents still apply.
      if (items.length !== expected.length) {
        return false;
      }
      const remaining = new Set(expected);
      return items.every((item) => remaining.delete(item));
    };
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
      return { removedValues: EMPTY_SET, readChangedParentKeys: () => EMPTY_SET };
    }
    // The later proposals build on the accepted one, so the parent can still pass them back.
    this.proposals = proposals.slice(acceptedIndex + 1);
    return proposals[acceptedIndex];
  }
}

/**
 * Creates the source of the items in `host`, which hands each change that takes effect to
 * `apply`. The props of `host` tell whether the parent or the tree owns the items, except for
 * `prepare()`, which only the root calls, and only for controlled items.
 */
export function createTreeItemsSource<TItem, State extends TreeItemsSourceState<TItem>>(
  host: TreeItemsSourceHost<TItem, State>,
  apply: (effect: TreeItemsEffect<State>) => void,
): TreeItemsSource<TItem, State> {
  const owned = new OwnedItems(host, apply);
  const controlled = new ControlledItems(host, apply);
  const current = () => (host.state.itemsProp === undefined ? owned : controlled);
  return {
    prepare: (items, collection) => controlled.prepare(items, collection),
    receive: (items) => current().receive(items),
    submit: (build, notify) => current().submit(build, notify),
  };
}

/**
 * An effect whose `changedParentKeys` are found once read: the selection only reads them to
 * reconcile checkbox propagation.
 */
function createEffect<State>(
  state: State,
  removedValues: ReadonlySet<TreeItemValue>,
  readChangedParentKeys: () => ReadonlySet<TreeItemLookupKey>,
  previousItems: TreeItemsState,
): TreeItemsEffect<State> {
  return {
    state,
    removedValues,
    get changedParentKeys() {
      return readChangedParentKeys();
    },
    previousItems,
  };
}

/** Calls `read` once, on the first call, and returns its result from then on. */
function once<T>(read: () => T): () => T {
  let result: { value: T } | null = null;
  return () => {
    result ??= { value: read() };
    return result.value;
  };
}

/** Finds the parents whose set of children `edit` changed in `base`, once called. */
function readEditedParentKeys<TItem>(
  base: TreeItemsState<TItem>,
  edit: TreeItemsEdit<TItem>,
): () => ReadonlySet<TreeItemLookupKey> {
  const before = base.itemOrderedChildValuesLookup;
  const after = edit.lookups.itemOrderedChildValuesLookup;
  return after == null ? () => EMPTY_SET : once(() => getChangedParentKeys(before, after));
}

/** The values of `removedValues` that `state` doesn't hold, such as an item added back. */
function getRemovedValues(
  removedValues: ReadonlySet<TreeItemValue> | undefined,
  state: TreeItemsState,
): ReadonlySet<TreeItemValue> {
  if (removedValues == null) {
    return EMPTY_SET;
  }
  // Copied only when an item came back.
  let removed: Set<TreeItemValue> | null = null;
  for (const id of removedValues) {
    if (hasItem(state, id)) {
      removed ??= new Set(removedValues);
      removed.delete(id);
    }
  }
  const result = removed ?? removedValues;
  return result.size === 0 ? EMPTY_SET : result;
}
