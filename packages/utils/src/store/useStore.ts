import * as React from 'react';
/* We need to import the shim because React 17 does not support the `useSyncExternalStore` API.
 * More info: https://github.com/mui/mui-x/issues/18303#issuecomment-2958392341 */
import { useSyncExternalStore } from 'use-sync-external-store/shim';
import { isReactVersionAtLeast } from '../reactVersion';
import type { Instance } from '../fastHooks';
import { register, getInstance } from '../fastHooks';
import { mergeCleanups } from '../mergeCleanups';
import type { ReadonlyStore } from './Store';

/* Some tests fail in R18 with the raw useSyncExternalStore. It may be possible to make it work
 * but for now we only enable it for R19+. */
const canUseRawUseSyncExternalStore = isReactVersionAtLeast(19);
const useStoreImplementation = canUseRawUseSyncExternalStore ? useStoreFast : useStoreLegacy;

export function useStore<State, Value>(
  store: ReadonlyStore<State>,
  selector: (state: State) => Value,
): Value;
export function useStore<State, Value, A1>(
  store: ReadonlyStore<State>,
  selector: (state: State, a1: A1) => Value,
  a1: A1,
): Value;
export function useStore<State, Value, A1, A2>(
  store: ReadonlyStore<State>,
  selector: (state: State, a1: A1, a2: A2) => Value,
  a1: A1,
  a2: A2,
): Value;
export function useStore<State, Value, A1, A2, A3>(
  store: ReadonlyStore<State>,
  selector: (state: State, a1: A1, a2: A2, a3: A3) => Value,
  a1: A1,
  a2: A2,
  a3: A3,
): Value;
export function useStore(
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  return useStoreImplementation(store, selector, a1, a2, a3);
}

function useStoreR19(
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  const getSelection = React.useCallback(
    () => selector(store.getSnapshot(), a1, a2, a3),
    [store, selector, a1, a2, a3],
  );

  return useSyncExternalStore(store.subscribe, getSelection, getSelection);
}

type StoreRead<Store = ReadonlyStore<unknown>> = {
  store: Store;
  selector: Function;
  a1: unknown;
  a2: unknown;
  a3: unknown;
  value: unknown;
};

/** @deprecated Retained for compatibility. Store subscriptions now capture their own reads. */
export type StoreInstance = Instance & {
  syncIndex: number;
  syncTick: number;
  syncHooks: StoreRead<any>[];
  didChangeStore: boolean;
  subscribe: (onStoreChange: any) => () => void;
  getSnapshot: () => unknown;
};

type CachedRead = StoreRead & { state: unknown };

type StoreRender = Instance & {
  index: number;
  reads: CachedRead[];
  batch: StoreBatch | undefined;
};

type StoreBatch = {
  reads: CachedRead[];
  subscribe: (notify: () => void) => () => void;
  getSnapshot: () => object;
};

function createSubscribe(reads: CachedRead[], previous: StoreBatch | undefined) {
  const first = reads[0].store;
  if (reads.every((read) => read.store === first)) {
    return first.subscribe;
  }

  if (previous && reads.every((read, index) => read.store === previous.reads[index].store)) {
    return previous.subscribe;
  }

  const stores = new Set(reads.map((read) => read.store));
  return (notify: () => void) =>
    mergeCleanups(...Array.from(stores, (store) => store.subscribe(notify)));
}

function createBatch(reads: CachedRead[], previous: StoreBatch | undefined): StoreBatch {
  const subscribe = createSubscribe(reads, previous);

  // The committed listener must keep checking these reads even if another render
  // has started collecting different ones on the same component instance.
  let snapshot = {};
  function getSnapshot() {
    let changed = false;
    for (const read of reads) {
      const state = read.store.getSnapshot();
      if (Object.is(state, read.state)) {
        continue;
      }
      const value = read.selector(state, read.a1, read.a2, read.a3);
      read.state = state;
      if (!Object.is(read.value, value)) {
        read.value = value;
        changed = true;
      }
    }
    if (changed) {
      snapshot = {};
    }
    return snapshot;
  }

  return { reads, subscribe, getSnapshot };
}

register({
  before(instance: StoreRender) {
    instance.index = 0;
    instance.reads = instance.batch?.reads ?? [];
  },
  after(instance: StoreRender) {
    const { reads } = instance;
    if (reads.length > 0) {
      if (!instance.batch || reads !== instance.batch.reads) {
        instance.batch = createBatch(reads, instance.batch);
      }
      const { subscribe, getSnapshot } = instance.batch;
      // eslint-disable-next-line react-hooks/rules-of-hooks
      useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    }
  },
});

function useStoreFast(
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  const instance = getInstance() as StoreRender | undefined;
  if (!instance) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useStoreR19(store, selector, a1, a2, a3);
  }

  const index = instance.index;
  instance.index += 1;
  const read = instance.reads[index];
  const state = store.getSnapshot();
  if (read) {
    // The last render may have suspended before React subscribed to its stores.
    // In that case the store can change without running this batch's getSnapshot.
    if (
      read.store === store &&
      read.selector === selector &&
      Object.is(read.a1, a1) &&
      Object.is(read.a2, a2) &&
      Object.is(read.a3, a3) &&
      Object.is(read.state, state)
    ) {
      return read.value;
    }

    // A previous render may still be subscribed. Copy the prefix, including its
    // mutable selector caches, and collect the remaining reads from scratch.
    const nextReads: CachedRead[] = [];
    for (let i = 0; i < index; i += 1) {
      nextReads.push({ ...instance.reads[i] });
    }
    instance.reads = nextReads;
  }

  const value = selector(state, a1, a2, a3);
  instance.reads.push({ store, state, selector, a1, a2, a3, value });
  return value;
}

function useStoreLegacy(
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  // React 17 and 18 need a stable selection for repeated reads of the same
  // snapshot. Keep the cache local to this render so a new selector or new
  // arguments take effect immediately, even if the store has not changed.
  const { getSnapshot } = store;
  let initialized = false;
  let snapshot: unknown;
  let selection: unknown;

  function getSelection() {
    const next = getSnapshot();
    if (!initialized || !Object.is(snapshot, next)) {
      selection = selector(next, a1, a2, a3);
      snapshot = next;
      initialized = true;
    }
    return selection;
  }

  const value = useSyncExternalStore(store.subscribe, getSelection, getSelection);
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useDebugValue(value);
  }
  return value;
}
