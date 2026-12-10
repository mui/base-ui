import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import type { TreeItemValue, TreeItemLookupKey, TreeItemsState, TreeState } from './types';
import { ITEM_READER_KEYS } from '../items/itemCollection';
import type { TreeItemReaders } from '../items/itemCollection';
import { EMPTY_SET } from './selectors';

export interface TreeItemsProposalEntry<TItem> {
  items: readonly TItem[];
  /**
   * The state the proposal describes and the store lookups it was built from.
   * Only the latest proposal keeps them: earlier ones can still be accepted, but
   * their lookups are rebuilt rather than reused.
   */
  snapshot: { state: TreeState<TItem>; baseItemsState: TreeItemsState<TItem> } | null;
  /**
   * The pending proposal this one was built on. A change made from
   * `onItemsChange` records its proposal before the one that called it, which
   * builds on neither.
   */
  base: TreeItemsProposalEntry<TItem> | null;
  /** Ids removed by this proposal and the ones it builds on, pruned on acceptance. */
  removedValues: ReadonlySet<TreeItemValue>;
  /** Parents whose children this proposal and the ones it builds on changed. */
  changedParentKeys: ReadonlySet<TreeItemLookupKey>;
}

/** What a rendered `items` value accepted, for the tree to prune and reconcile. */
export type TreeItemsAcceptance = Pick<
  TreeItemsProposalEntry<unknown>,
  'removedValues' | 'changedParentKeys'
>;

/**
 * The items changes proposed to a parent that controls `items`, until the
 * parent renders them. It decides which proposals a rendered `items` value
 * settles, the state the next change builds on, and whether a render can
 * reuse the lookups a proposal prepared. The item mutation plugin applies its
 * decisions to the store.
 */
export class TreeItemsProposals<TItem> {
  private proposals: Array<TreeItemsProposalEntry<TItem>> = [];

  /** The items passed to the running `onItemsChange`, before their proposal is recorded. */
  private notifyingItems: readonly TItem[] | null = null;

  /** Whether the current task proposed a change. The changes that follow in it build on it. */
  private batchOpen = false;

  constructor(
    /** Whether `items` holds the content of `expected`, such as an equivalent copy. */
    private readonly matches: (items: readonly TItem[], expected: readonly TItem[]) => boolean,
  ) {}

  /** The latest proposal, which a change about to notify builds on. */
  public get latest(): TreeItemsProposalEntry<TItem> | null {
    return this.proposals.at(-1) ?? null;
  }

  /** The state of the latest proposal, which the next change builds on. */
  public get baseState(): TreeState<TItem> | null {
    return this.latest?.snapshot?.state ?? null;
  }

  /**
   * Whether the proposals must settle against the rendered items before a change
   * made now. Changes in one task build on each other, but a later task doesn't
   * build on proposals the parent ignored.
   */
  public isStale(): boolean {
    return !this.batchOpen && this.latest != null;
  }

  /**
   * Runs `notify`, which calls `onItemsChange` with `items`. A `flushSync` parent
   * renders them before their proposal is recorded, which then settles them.
   */
  public notify<T>(items: readonly TItem[], notify: () => T): T {
    const previous = this.notifyingItems;
    this.notifyingItems = items;
    try {
      return notify();
    } finally {
      this.notifyingItems = previous;
    }
  }

  /** Records a proposal built on `base`, if `onItemsChange` didn't settle it meanwhile. */
  public propose(proposal: {
    base: TreeItemsProposalEntry<TItem> | null;
    items: readonly TItem[];
    state: TreeState<TItem>;
    baseItemsState: TreeItemsState<TItem>;
    removedValues: ReadonlySet<TreeItemValue> | undefined;
    changedParentKeys: ReadonlySet<TreeItemLookupKey>;
  }): void {
    if (!this.batchOpen) {
      this.batchOpen = true;
      queueMicrotask(() => {
        this.batchOpen = false;
      });
    }
    const base =
      proposal.base != null && this.proposals.includes(proposal.base) ? proposal.base : null;
    const removedValues = new Set(base?.removedValues);
    proposal.removedValues?.forEach((id) => removedValues.add(id));
    const changedParentKeys = new Set(base?.changedParentKeys);
    proposal.changedParentKeys.forEach((key) => changedParentKeys.add(key));
    const latest = this.latest;
    if (latest != null) {
      // Only the latest proposal is reused as a base or as prepared lookups.
      latest.snapshot = null;
    }
    this.proposals.push({
      items: proposal.items,
      snapshot: { state: proposal.state, baseItemsState: proposal.baseItemsState },
      base,
      removedValues,
      changedParentKeys,
    });
  }

  /**
   * The lookups of the latest proposal, the only one that keeps them, when `items`
   * holds its top-level items, such as the copy `onItemsChange` received, the
   * `current` lookups are the ones it was built from, and `readers` are the ones it
   * was built with.
   */
  public getPreparedItemsState(
    items: readonly TItem[],
    current: TreeItemsState<TItem>,
    readers: TreeItemReaders<TItem>,
  ): TreeItemsState<TItem> | null {
    const latest = this.latest;
    const snapshot = latest?.snapshot;
    if (latest == null || snapshot == null || !areArraysEqual(latest.items, items)) {
      return null;
    }
    const base = snapshot.baseItemsState;
    const collection = snapshot.state.itemCollection;
    if (
      base.itemModelLookup !== current.itemModelLookup ||
      base.itemMetaLookup !== current.itemMetaLookup ||
      base.itemOrderedChildValuesLookup !== current.itemOrderedChildValuesLookup ||
      ITEM_READER_KEYS.some((key) => collection[key] !== readers[key])
    ) {
      return null;
    }
    const { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup } = snapshot.state;
    return { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup };
  }

  /**
   * Settles the proposals against rendered `items`. The latest proposal they
   * match is accepted with the ones it builds on, the later ones stay pending,
   * and the others are rejected. Returns `null` while `onItemsChange` renders the
   * items it is proposing.
   */
  public accept(items: readonly TItem[]): TreeItemsAcceptance | null {
    if (this.notifyingItems != null && this.matches(items, this.notifyingItems)) {
      return null;
    }
    const proposals = this.proposals;
    let acceptedIndex = -1;
    for (let index = proposals.length - 1; index >= 0; index -= 1) {
      if (this.matches(items, proposals[index].items)) {
        acceptedIndex = index;
        break;
      }
    }
    if (acceptedIndex === -1) {
      this.proposals = [];
      return { removedValues: EMPTY_SET, changedParentKeys: EMPTY_SET };
    }
    // Later proposals build on the accepted one, so the parent can still accept them.
    this.proposals = proposals.slice(acceptedIndex + 1);
    for (const proposal of this.proposals) {
      if (proposal.base != null && !this.proposals.includes(proposal.base)) {
        proposal.base = null;
      }
    }
    return proposals[acceptedIndex];
  }
}
