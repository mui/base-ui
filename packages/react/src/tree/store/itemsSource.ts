import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { NOOP } from '@base-ui/utils/empty';
import { Timeout } from '@base-ui/utils/useTimeout';
import { warn } from '@base-ui/utils/warn';
import type { TreeItemValue, TreeItemsState } from './types';
import { ITEM_READER_KEYS } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import { buildItemsState, getChangedParentValues } from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';
import { EMPTY_SET } from './selectors';
import { getLookups, hasItem } from './itemLookups';
import { areItemModelsEquivalent } from '../utils/areItemModelsEquivalent';

export interface TreeItemsSourceState<TItem> extends TreeItemsState<TItem> {
  items: readonly TItem[];
  itemsProp: readonly TItem[] | undefined;
  itemCollection: InternalTreeItemCollection<TItem>;
  hasItemsChangeHandler: boolean;
}

interface TreeItemsSourceHost<TItem, State extends TreeItemsSourceState<TItem>> {
  readonly state: State;
  update(changes: Partial<TreeItemsSourceState<TItem>>): void;
}

export interface TreeItemsEffect<State> {
  /** After a commit, the host doesn't hold this state yet. */
  state: State;
  /** Includes descendants, but not the items the change added back. */
  removedValues: ReadonlySet<TreeItemValue>;
  /** Computed when first read, as only checkbox propagation needs it. */
  readonly changedParentValues: ReadonlySet<TreeItemValue>;
  previousItems: TreeItemsState;
}

export interface TreeItemsSource<TItem, State extends TreeItemsSourceState<TItem>> {
  /** Called during render. `receive()` installs the same lookups afterwards. */
  prepare(
    items: readonly TItem[],
    collection: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem>;
  receive(items: readonly TItem[]): void;
  /**
   * `notify` returns `false` when the change was canceled. It can submit another edit, which
   * doesn't build on this one. Returns whether the edit was committed or proposed.
   */
  submit(
    build: (base: State) => TreeItemsEdit<TItem> | null,
    notify: (items: TItem[], edit: TreeItemsEdit<TItem>) => boolean,
  ): boolean;
}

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
        readEditedParentValues(base, edit),
        state,
      ),
    );
    return true;
  }
}

interface Proposal<TItem, State> {
  items: readonly TItem[];
  /**
   * Only the latest proposal keeps it. The parent can still accept an earlier one, whose lookups
   * are then rebuilt.
   */
  snapshot: { state: State; hostLookups: TreeItemsState<TItem> } | null;
  /** Like `readChangedParentValues`, includes the changes of the proposals this one builds on. */
  removedValues: ReadonlySet<TreeItemValue>;
  readChangedParentValues: () => ReadonlySet<TreeItemValue>;
}

/**
 * An edit takes effect once the parent passes its items back. The edits made in one task build on
 * each other, and the parent can pass back any of them.
 */
class ControlledItems<TItem, State extends TreeItemsSourceState<TItem>> implements TreeItemsSource<
  TItem,
  State
> {
  private proposals: Proposal<TItem, State>[] = [];

  /** The items `onItemsChange` is being told about, before their proposal is recorded. */
  private notifyingItems: readonly TItem[] | null = null;

  // A handler can await each transaction before React commits the parent's updates.
  // Keep the batch open through those microtasks.
  private batch = Timeout.create();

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

  private propose(
    latest: Proposal<TItem, State> | null,
    base: State,
    edit: TreeItemsEdit<TItem>,
  ): void {
    if (!this.batch.isStarted()) {
      this.batch.start(0, NOOP);
    }
    // `onItemsChange` can settle `latest`. A change it proposes is recorded before this one, which
    // doesn't build on it.
    const chained = latest != null && this.proposals.includes(latest) ? latest : null;
    const removedValues = new Set(chained?.removedValues);
    edit.removedValues?.forEach((id) => removedValues.add(id));
    const readChained = chained?.readChangedParentValues;
    const readEdited = readEditedParentValues(base, edit);
    const readChangedParentValues = once(() => {
      const values = new Set(readChained?.());
      readEdited().forEach((value) => values.add(value));
      return values;
    });
    const previous = this.proposals.at(-1);
    if (previous != null) {
      previous.snapshot = null;
    }
    this.proposals.push({
      items: edit.items,
      snapshot: {
        state: { ...base, items: edit.items, ...edit.lookups },
        hostLookups: getLookups(this.host.state),
      },
      removedValues,
      readChangedParentValues,
    });
  }

  /**
   * Compares the items rather than the arrays, as the parent can pass back the copy it received.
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
        accepted.readChangedParentValues,
        previousItems,
      ),
    );
  }

  /**
   * Accepts the latest matching proposal with the ones it builds on. Returns `null` while
   * `onItemsChange` passes back the items it is being told about, whose proposal isn't recorded
   * yet.
   */
  private accept(
    items: readonly TItem[],
  ): Pick<Proposal<TItem, State>, 'removedValues' | 'readChangedParentValues'> | null {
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
      return { removedValues: EMPTY_SET, readChangedParentValues: () => EMPTY_SET };
    }
    // The later proposals build on the accepted one, so the parent can still pass them back.
    this.proposals = proposals.slice(acceptedIndex + 1);
    return proposals[acceptedIndex];
  }
}

/** The root only calls `prepare()` for controlled items. */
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

function createEffect<State>(
  state: State,
  removedValues: ReadonlySet<TreeItemValue>,
  readChangedParentValues: () => ReadonlySet<TreeItemValue>,
  previousItems: TreeItemsState,
): TreeItemsEffect<State> {
  return {
    state,
    removedValues,
    get changedParentValues() {
      return readChangedParentValues();
    },
    previousItems,
  };
}

function once<T>(read: () => T): () => T {
  let result: { value: T } | null = null;
  return () => {
    result ??= { value: read() };
    return result.value;
  };
}

function readEditedParentValues<TItem>(
  base: TreeItemsState<TItem>,
  edit: TreeItemsEdit<TItem>,
): () => ReadonlySet<TreeItemValue> {
  const before = base.itemOrderedChildValuesLookup;
  const after = edit.lookups.itemOrderedChildValuesLookup;
  return after == null ? () => EMPTY_SET : once(() => getChangedParentValues(before, after));
}

function getRemovedValues(
  removedValues: ReadonlySet<TreeItemValue> | undefined,
  state: TreeItemsState,
): ReadonlySet<TreeItemValue> {
  if (removedValues == null) {
    return EMPTY_SET;
  }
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
