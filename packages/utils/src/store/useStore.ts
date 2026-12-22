import * as React from 'react';
import { useSyncExternalStore } from '../useSyncExternalStore';
import { isReactVersionAtLeast } from '../reactVersion';
import type { Instance } from '../fastHooks';
import { register, getInstance } from '../fastHooks';
import { mergeCleanups } from '../mergeCleanups';
import type { ReadonlyStore } from './Store';

/* Some tests fail in R18 with the raw useSyncExternalStore. It may be possible to make it work
 * but for now we only enable it for R19+. */
const canUseRawUseSyncExternalStore = isReactVersionAtLeast(19);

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
  const instance = canUseRawUseSyncExternalStore
    ? (getInstance() as StoreInstance | undefined)
    : undefined;

  // A component either is a `fastComponent` or isn't, so the hooks it calls stay the same.
  /* eslint-disable react-hooks/rules-of-hooks */
  if (instance) {
    return readBatched(instance, store, selector, a1, a2, a3);
  }
  return canUseRawUseSyncExternalStore
    ? useStoreR19(store, selector, a1, a2, a3)
    : useStoreLegacy(store, selector, a1, a2, a3);
  /* eslint-enable react-hooks/rules-of-hooks */
}

function useStoreR19(
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  // Stable, so React doesn't check the snapshot of every subscriber again in each commit.
  const getSelection = React.useCallback(
    () => selector(store.getSnapshot(), a1, a2, a3),
    [store, selector, a1, a2, a3],
  );

  return useSyncExternalStore(store.subscribe, getSelection, getSelection);
}

export type StoreInstance = Instance & {
  syncIndex: number;
  syncTick: number;
  syncHooks: {
    store: any;
    selector: Function;
    a1: unknown;
    a2: unknown;
    a3: unknown;
    value: unknown;
  }[];
  didChangeStore: boolean;
  subscribe: (onStoreChange: any) => () => void;
  getSnapshot: () => unknown;
};

register({
  before(instance: StoreInstance) {
    instance.syncIndex = 0;

    if (!instance.didInitialize) {
      instance.syncTick = 1;
      instance.syncHooks = [];
      instance.didChangeStore = true;
      instance.getSnapshot = () => {
        let didChange = false;
        for (let i = 0; i < instance.syncHooks.length; i += 1) {
          const hook = instance.syncHooks[i];
          const value = hook.selector(hook.store.state, hook.a1, hook.a2, hook.a3);
          if (!Object.is(hook.value, value)) {
            didChange = true;
            hook.value = value;
          }
        }
        if (didChange) {
          instance.syncTick += 1;
        }
        return instance.syncTick;
      };
    }
  },
  after(instance: StoreInstance) {
    if (instance.syncHooks.length > 0) {
      if (instance.didChangeStore) {
        instance.didChangeStore = false;
        instance.subscribe = (onStoreChange) => {
          // Most components read several selectors from just one store.
          const hooks = instance.syncHooks;
          const first = hooks[0].store;
          if (hooks.every((hook) => hook.store === first)) {
            return first.subscribe(onStoreChange);
          }
          const stores = new Set<ReadonlyStore<unknown>>(hooks.map((hook) => hook.store));
          return mergeCleanups(...Array.from(stores, (store) => store.subscribe(onStoreChange)));
        };
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      useSyncExternalStore(instance.subscribe, instance.getSnapshot, instance.getSnapshot);
    }
  },
});

function readBatched(
  instance: StoreInstance,
  store: ReadonlyStore<unknown>,
  selector: Function,
  a1?: unknown,
  a2?: unknown,
  a3?: unknown,
): unknown {
  const index = instance.syncIndex;
  instance.syncIndex += 1;

  let hook;
  if (!instance.didInitialize) {
    hook = {
      store,
      selector,
      a1,
      a2,
      a3,
      value: selector(store.getSnapshot(), a1, a2, a3),
    };
    instance.syncHooks.push(hook);
  } else {
    hook = instance.syncHooks[index];
    if (
      hook.store !== store ||
      hook.selector !== selector ||
      !Object.is(hook.a1, a1) ||
      !Object.is(hook.a2, a2) ||
      !Object.is(hook.a3, a3)
    ) {
      if (hook.store !== store) {
        instance.didChangeStore = true;
      }
      hook.store = store;
      hook.selector = selector;
      hook.a1 = a1;
      hook.a2 = a2;
      hook.a3 = a3;
      hook.value = selector(store.getSnapshot(), a1, a2, a3);
    }
  }

  return hook.value;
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
