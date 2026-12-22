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

/** @deprecated Retained for compatibility. Each render now owns its store reads. */
export type StoreInstance = Instance & {
  syncIndex: number;
  syncTick: number;
  syncHooks: StoreRead<any>[];
  didChangeStore: boolean;
  subscribe: (onStoreChange: any) => () => void;
  getSnapshot: () => unknown;
};

type StoreRender = Instance & {
  reads: StoreRead[];
};

function useStoreSubscriptions(reads: StoreRead[]) {
  // Keep one dependency per read so the list stays the same length even when stores merge or split.
  const stores = reads.map((read) => read.store);
  const subscribe = React.useMemo(() => {
    const first = stores[0];
    if (stores.every((store) => store === first)) {
      return first.subscribe;
    }

    const uniqueStores = new Set(stores);
    return (notify: () => void) =>
      mergeCleanups(...Array.from(uniqueStores, (store) => store.subscribe(notify)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, stores);

  // Keep the snapshot and its reads local to this render. A suspended render may
  // select from a different store while React is still checking the committed one.
  let snapshot = {};
  function getSnapshot() {
    let changed = false;
    for (const read of reads) {
      const value = read.selector(read.store.getSnapshot(), read.a1, read.a2, read.a3);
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

  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

register({
  before(instance: StoreRender) {
    // Only collect reads on the instance. Never read it from a subscription callback.
    instance.reads = [];
  },
  after(instance: StoreRender) {
    if (instance.reads.length > 0) {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      useStoreSubscriptions(instance.reads);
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

  const value = selector(store.getSnapshot(), a1, a2, a3);
  instance.reads.push({ store, selector, a1, a2, a3, value });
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
