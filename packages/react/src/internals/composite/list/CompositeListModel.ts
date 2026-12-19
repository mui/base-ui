/* eslint-disable no-bitwise */
import type * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { CompositeListContextValue, CompositeListRegistration } from './CompositeListContext';

export type CompositeMetadata<CustomMetadata> = {
  index: number;
} & CustomMetadata;

const OBSERVER_OPTIONS: MutationObserverInit = { childList: true };

interface CompositeListItem<Metadata> {
  index: number;
  element: HTMLElement;
  registration: CompositeListRegistration<Metadata>;
}

export interface CompositeListModelParameters<Metadata> {
  /**
   * A ref to the list of HTML elements, ordered by their index.
   * Explicit indexes can leave empty slots in the array.
   * `useListNavigation`'s `listRef` prop.
   */
  elementsRef: React.RefObject<Array<HTMLElement | null>>;
  /**
   * A ref to the list of element labels, ordered by their index.
   * `usePopupTypeahead`'s `listRef` prop.
   */
  labelsRef?: React.RefObject<Array<string | null>> | undefined;
  onMapChange?: ((newMap: Map<Element, CompositeMetadata<Metadata>>) => void) | undefined;
  /**
   * Schedules a commit of the list's owner, which then calls `flush` from a layout effect.
   * Called once per batch of registrations made while the list is clean.
   */
  requestFlush: () => void;
}

/** The items of one composite list, kept ordered by index in `elementsRef` and `labelsRef`. */
export class CompositeListModel<Metadata> implements CompositeListContextValue<Metadata> {
  // Fields assigned in the constructor are declared rather than initialized, so they are not
  // defined twice: data grids construct one model per cell while rendering.
  declare elementsRef: React.RefObject<Array<HTMLElement | null>>;

  declare labelsRef: React.RefObject<Array<string | null>> | undefined;

  declare onMapChange: CompositeListModelParameters<Metadata>['onMapChange'];

  declare private readonly requestFlush: () => void;

  /** Starts dirty so the mount commit flushes the registrations collected while mounting. */
  dirty = true;

  #registrations: Map<Element, CompositeListRegistration<Metadata>> | null = null;

  /** Allocated by the first subscription. */
  #listeners: Set<(map: Map<Element, CompositeMetadata<Metadata>>) => void> | null = null;

  /** The last flushed snapshot, or `null` before the first flush. */
  #items: readonly CompositeListItem<Metadata>[] | null = null;

  /** The render-order index reserved for the next item that guesses. */
  #nextIndex = 0;

  #observer: MutationObserver | null = null;

  /** The automatically indexed items of the last flushed snapshot, in document order. */
  #automaticItems: readonly CompositeListItem<Metadata>[] = EMPTY_ARRAY;

  /** The automatically indexed items `#observer` watches for reorders. */
  #observedItems: readonly CompositeListItem<Metadata>[] = EMPTY_ARRAY;

  constructor(params: CompositeListModelParameters<Metadata>) {
    this.elementsRef = params.elementsRef;
    this.labelsRef = params.labelsRef;
    this.onMapChange = params.onMapChange;
    this.requestFlush = params.requestFlush;
  }

  register(node: Element, registration: CompositeListRegistration<Metadata>) {
    this.#registrations ??= new Map();
    const shadowed = this.#registrations.get(node);
    this.#registrations.set(
      node,
      shadowed && shadowed.setIndex !== registration.setIndex
        ? shareIndex(shadowed, registration)
        : registration,
    );
    this.#markDirty();
  }

  unregister(node: Element) {
    if (this.#registrations?.delete(node)) {
      this.#markDirty();
    }
  }

  subscribeMapChange(fn: (map: Map<Element, CompositeMetadata<Metadata>>) => void) {
    this.#listeners ??= new Set();
    const listeners = this.#listeners;
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  guessIndex() {
    const index = this.#nextIndex;
    this.#nextIndex += 1;
    return index;
  }

  /** Moves the items to new refs on the next flush, emptying the previous ones. */
  setRefs(
    elementsRef: CompositeListModel<Metadata>['elementsRef'],
    labelsRef: CompositeListModel<Metadata>['labelsRef'],
  ) {
    if (this.elementsRef === elementsRef && this.labelsRef === labelsRef) {
      return;
    }

    this.#clearRefs();
    this.elementsRef = elementsRef;
    this.labelsRef = labelsRef;
    // The next flush skips an empty list, so it would not empty refs that arrive with content.
    elementsRef.current.length = 0;
    if (labelsRef) {
      labelsRef.current.length = 0;
    }
    this.dirty = true;
  }

  /** Resolves pending registrations. Call it from the owner's layout effect. */
  flush() {
    this.dirty = false;

    if (!this.#registrations?.size) {
      this.#flushEmpty();
      return;
    }

    const previousItems = this.#items;
    const items = this.#snapshot(this.#registrations);
    this.#items = items;

    this.#syncRefs(items);

    // The observer's roots follow from the nodes' ancestry, which React only changes by
    // remounting them as new nodes, so an unchanged node order keeps the observer.
    if (!hasSameNodes(this.#observedItems, this.#automaticItems)) {
      this.#observe(this.#automaticItems);
    }

    if (previousItems && publishesSameMap(previousItems, items)) {
      return;
    }

    for (let i = 0; i < items.length; i += 1) {
      const { index, registration } = items[i];
      if (receivesIndex(registration)) {
        registration.setIndex(index);
      }
    }

    this.#publish(items);
  }

  /**
   * Disconnects the observer and empties the refs. The registrations are kept and the list marked
   * dirty: React 18 Strict Mode replays effects without replaying callback refs, so a replayed
   * mount rebuilds the refs and observation from them. The snapshot is dropped so the replayed
   * flush publishes the map again to owners that emptied what they derived from it.
   */
  dispose() {
    this.#disconnectObserver();
    this.#clearRefs();
    this.#items = null;
    this.dirty = true;
  }

  // Many lists, such as data grid cells, hold no item most of the time. Settling an empty list
  // without sorting or observing keeps them nearly free.
  #flushEmpty() {
    this.#nextIndex = 0;

    if (this.#items?.length === 0) {
      return;
    }

    this.#items = EMPTY_ARRAY;
    this.#automaticItems = EMPTY_ARRAY;
    this.#disconnectObserver();
    this.elementsRef.current.length = 0;
    if (this.labelsRef) {
      this.labelsRef.current.length = 0;
    }
    this.#publish(EMPTY_ARRAY);
  }

  #publish(items: readonly CompositeListItem<Metadata>[]) {
    if (!this.#listeners?.size && !this.onMapChange) {
      return;
    }

    const map = createMetadataMap(items);
    this.#listeners?.forEach((listener) => listener(map));
    this.onMapChange?.(map);
  }

  // Item refs can attach without the owner rendering. Request one commit for the whole batch.
  #markDirty() {
    if (this.dirty) {
      return;
    }

    this.dirty = true;
    this.requestFlush();
  }

  /**
   * Indexes the connected registrations and sorts them by index. Automatic items take the indexes
   * explicit ones leave free, in document order, and are kept in `#automaticItems`.
   */
  #snapshot(registrations: Map<Element, CompositeListRegistration<Metadata>>) {
    // Sized up front, as appending to an empty array reserves more slots than a short list needs.
    const items: CompositeListItem<Metadata>[] = new Array(registrations.size);
    let count = 0;
    let reservedIndices: Set<number> | undefined;

    registrations.forEach((registration, node) => {
      const { index } = registration;
      // Written to skip `NaN` too.
      if (!node.isConnected || (index !== null && !(index >= 0))) {
        return;
      }

      if (index !== null) {
        reservedIndices ??= new Set();
        reservedIndices.add(index);
      }
      items[count] = { index: index ?? -1, element: node as HTMLElement, registration };
      count += 1;
    });
    items.length = count;

    const automaticItems = reservedIndices ? items.filter(isAutomatic) : items;
    automaticItems.sort(compareByDocumentPosition);
    let nextIndex = 0;
    for (let i = 0; i < automaticItems.length; i += 1) {
      while (reservedIndices?.has(nextIndex)) {
        nextIndex += 1;
      }
      automaticItems[i].index = nextIndex;
      nextIndex += 1;
    }

    if (reservedIndices) {
      items.sort(compareByIndex);
    }

    this.#automaticItems = automaticItems;
    return items;
  }

  #syncRefs(items: readonly CompositeListItem<Metadata>[]) {
    const elements = this.elementsRef.current;
    const labels = this.labelsRef?.current;
    // Indexes from 0 without gaps overwrite every slot, so the arrays are refilled in place and cut
    // to length, which allocates nothing while the length holds and keeps them packed. Otherwise
    // they are emptied first to clear stale slots, and the writes leave gaps sparse.
    const inPlace = hasDenseIndexes(items);
    if (!inPlace) {
      elements.length = 0;
      if (labels) {
        labels.length = 0;
      }
    }

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      elements[item.index] = item.element;

      if (labels) {
        labels[item.index] = getLabel(item);
      }
    }

    if (inPlace) {
      elements.length = items.length;
      if (labels) {
        labels.length = items.length;
      }
    }

    this.#nextIndex = elements.length;
  }

  #clearRefs() {
    this.elementsRef.current = [];
    if (this.labelsRef) {
      this.labelsRef.current = [];
    }
  }

  #observe(items: readonly CompositeListItem<Metadata>[]) {
    this.#disconnectObserver();
    this.#observedItems = items;

    // A single item can't reorder.
    if (typeof MutationObserver !== 'function' || items.length < 2) {
      return;
    }

    const observer = new MutationObserver((entries) => {
      // Only verify the order after a move: a node that was removed and later
      // re-added within the same batch. Additions and removals alone can't
      // change the relative order of the remaining items, and items that mount
      // or unmount re-sort through `register`/`unregister`.
      if (hasMovedNode(entries) && !isInDocumentOrder(items)) {
        this.#disconnectObserver();
        this.#markDirty();
      }
    });
    this.#observer = observer;

    // A reorder that changes item indexes must invert at least one adjacent pair
    // from the previous sorted order. Observing each pair's common parent catches
    // both direct item moves and ancestor wrapper moves at the boundary.
    let previousRoot: Element | null = null;
    for (let i = 1; i < items.length; i += 1) {
      const root = getCommonAncestor(items[i - 1].element, items[i].element);
      // Observing a root again only replaces its options. Adjacent pairs mostly share their
      // parent, so consecutive repeats are skipped.
      if (root && root !== previousRoot) {
        observer.observe(root, OBSERVER_OPTIONS);
        previousRoot = root;
      }
    }
  }

  #disconnectObserver() {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#observedItems = EMPTY_ARRAY;
  }
}

const sharedRegistrations = new WeakSet<CompositeListRegistration<any>>();

// Nested items can attach to one DOM node. The last attached registration owns the entry,
// but every item attached to the node still renders with the node's index, including when the
// owner has an explicit index.
function shareIndex<Metadata>(
  shadowed: CompositeListRegistration<Metadata>,
  registration: CompositeListRegistration<Metadata>,
): CompositeListRegistration<Metadata> {
  const shared: CompositeListRegistration<Metadata> = {
    ...registration,
    setIndex(index) {
      if (receivesIndex(shadowed)) {
        shadowed.setIndex(index);
      }
      if (registration.index === null) {
        registration.setIndex(index);
      }
    },
  };
  sharedRegistrations.add(shared);
  return shared;
}

// An item with an explicit index renders it as is; only automatic items and the items that a
// shared registration shadows need the resolved index.
function receivesIndex<Metadata>(registration: CompositeListRegistration<Metadata>) {
  return registration.index === null || sharedRegistrations.has(registration);
}

function getLabel<Metadata>(item: CompositeListItem<Metadata>) {
  const { label, textRef } = item.registration;
  if (label !== undefined) {
    return label;
  }
  return textRef?.current?.textContent ?? item.element.textContent;
}

function publishesSameMap<Metadata>(
  previousItems: readonly CompositeListItem<Metadata>[],
  items: readonly CompositeListItem<Metadata>[],
) {
  if (previousItems.length !== items.length) {
    return false;
  }

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const previousItem = previousItems[i];
    if (
      item.index !== previousItem.index ||
      item.element !== previousItem.element ||
      item.registration.index !== previousItem.registration.index ||
      item.registration.metadata !== previousItem.registration.metadata
    ) {
      return false;
    }
  }

  return true;
}

function createMetadataMap<Metadata>(items: readonly CompositeListItem<Metadata>[]) {
  const map = new Map<Element, CompositeMetadata<Metadata>>();

  items.forEach((item) => {
    map.set(item.element, {
      ...(item.registration.metadata as Metadata),
      index: item.index,
    });
  });

  return map;
}

function isAutomatic<Metadata>(item: CompositeListItem<Metadata>) {
  return item.registration.index === null;
}

function hasDenseIndexes<Metadata>(items: readonly CompositeListItem<Metadata>[]) {
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].index !== i) {
      return false;
    }
  }
  return true;
}

function hasSameNodes<Metadata>(
  a: readonly CompositeListItem<Metadata>[],
  b: readonly CompositeListItem<Metadata>[],
) {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].element !== b[i].element) {
      return false;
    }
  }
  return true;
}

// A disconnected node has no meaningful document position, so the check skips it.
function isInDocumentOrder<Metadata>(items: readonly CompositeListItem<Metadata>[]) {
  let previousConnectedNode: Element | null = null;

  for (let i = 0; i < items.length; i += 1) {
    const node = items[i].element;
    if (!node.isConnected) {
      continue;
    }

    if (previousConnectedNode && sortByDocumentPosition(previousConnectedNode, node) > 0) {
      return false;
    }

    previousConnectedNode = node;
  }

  return true;
}

function getCommonAncestor(firstNode: Element, lastNode: Element) {
  let ancestor = firstNode.parentElement;

  // The `parentElement` walk cannot cross shadow boundaries, so the native
  // `contains` is sufficient here.
  while (ancestor && !ancestor.contains(lastNode)) {
    ancestor = ancestor.parentElement;
  }

  return ancestor;
}

function hasMovedNode(entries: MutationRecord[]) {
  for (const entry of entries) {
    for (let i = 0; i < entry.removedNodes.length; i += 1) {
      if (entry.removedNodes[i].isConnected) {
        return true;
      }
    }
  }

  return false;
}

function compareByIndex<Metadata>(a: CompositeListItem<Metadata>, b: CompositeListItem<Metadata>) {
  return a.index - b.index;
}

function compareByDocumentPosition<Metadata>(
  a: CompositeListItem<Metadata>,
  b: CompositeListItem<Metadata>,
) {
  return sortByDocumentPosition(a.element, b.element);
}

function sortByDocumentPosition(a: Element, b: Element) {
  // Adjacent siblings are the common case for lists that are already in order, and
  // `compareDocumentPosition` scans siblings from the parent's first child, so sorting
  // a long flat list would otherwise be quadratic.
  if (a.nextElementSibling === b) {
    return -1;
  }
  if (b.nextElementSibling === a) {
    return 1;
  }
  // `DOCUMENT_POSITION_CONTAINED_BY` is always reported alongside `FOLLOWING`, and `CONTAINS`
  // alongside `PRECEDING`, so testing `FOLLOWING` alone orders siblings and nested items alike.
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
