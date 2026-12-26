'use client';
import * as React from 'react';
import { Store } from './Store';
import { useStore } from './useStore';

function selectStateField<State extends object, Key extends keyof State>(
  state: State,
  key: Key,
): State[Key] {
  return state[key];
}

/**
 * A Store that holds non-reactive values and reads its state through named selectors.
 *
 * The hooks that write to it (`useSyncedValues`, `useControlledProp` and `useContextCallback`) are
 * separate functions, so a bundle only includes the ones it uses. `ReactStore` has them as methods.
 */
export class SelectorStore<
  State extends object,
  Context = Record<never, never>,
  Selectors extends Record<string, SelectorFunction<State>> = Record<string, never>,
> extends Store<State> {
  /**
   * Creates a new SelectorStore instance.
   *
   * @param state Initial state of the store.
   * @param context Non-reactive context values.
   * @param selectors Optional selectors for use with `useState`.
   */
  constructor(state: State, context: Context = {} as Context, selectors?: Selectors) {
    super(state);
    this.context = context;
    this.selectors = selectors;
  }

  /**
   * Non-reactive values such as refs, callbacks, etc.
   */
  declare readonly context: Context;

  // Loosely typed, so that stores with different states stay assignable to each other.
  declare protected selectors: Record<keyof Selectors, (...args: any[]) => any> | undefined;

  /** Gets the current value from the store using a selector with the provided key.
   * To read a state field directly, use `store.state[key]`.
   *
   * @param key Key of the selector to use.
   */
  select<Key extends keyof Selectors>(
    key: Key,
    ...args: SelectorArgs<Selectors[Key]>
  ): ReturnType<Selectors[Key]>;

  select(key: keyof Selectors, a1?: unknown, a2?: unknown, a3?: unknown) {
    const selector = this.selectors![key];
    return selector(this.state, a1, a2, a3);
  }

  /**
   * Returns a value from the store's state using a selector function.
   * Used to subscribe to specific parts of the state.
   * This methods causes a rerender whenever the selected state changes.
   * To subscribe to a state field directly, use `useField`.
   *
   * @param key Key of the selector to use.
   */
  useState<Key extends keyof Selectors>(
    key: Key,
    ...args: SelectorArgs<Selectors[Key]>
  ): ReturnType<Selectors[Key]>;

  useState(key: keyof Selectors, a1?: unknown, a2?: unknown, a3?: unknown) {
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      React.useDebugValue(key);
    }
    return useStore(this, this.selectors![key], a1, a2, a3);
  }

  /**
   * Returns the value of a state field and rerenders whenever it changes.
   * Fields that have a selector of the same name must be read with `useState`, so adding
   * such a selector later turns every `useField` read of that key into a type error.
   *
   * @param key Key of the state field to read.
   */
  useField<Key extends keyof State>(
    key: Selectors extends Record<string, never> ? Key : Exclude<Key, keyof Selectors>,
  ): State[Key] {
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      React.useDebugValue(key);
    }
    return useStore(this, selectStateField<State, Key>, key);
  }

  /**
   * Returns a stable setter function for a specific key in the store's state.
   * It's commonly used to pass as a ref callback to React elements.
   *
   * @param key Key of the state to set.
   */
  useStateSetter<const Key extends keyof State>(key: Key) {
    const ref = React.useRef<(value: State[Key]) => void>(undefined as any);
    if (ref.current === undefined) {
      ref.current = (value: State[Key]) => {
        this.set(key, value);
      };
    }
    return ref.current;
  }
}

type SelectorFunction<State> = (state: State, ...args: any[]) => any;

type Tail<T extends readonly any[]> = T extends readonly [any, ...infer Rest] ? Rest : [];

type SelectorArgs<Selector> = Selector extends (...params: infer Params) => any
  ? Tail<Params>
  : never;
