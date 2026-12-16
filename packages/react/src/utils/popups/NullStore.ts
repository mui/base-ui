'use client';
import { ReactStore } from '@base-ui/utils/store';

type SelectorFunction<State> = (state: State, ...args: any[]) => any;

/**
 * An inert popup `ReactStore` whose state and context are frozen and whose mutators (including
 * `setOpen`) are no-ops.
 *
 * Used as a fallback store while detached from the component root; context values may still hold
 * mutable refs or maps.
 */
export class NullStore<
  State extends object,
  Context = Record<string, never>,
  Selectors extends Record<string, SelectorFunction<State>> = Record<string, never>,
> extends ReactStore<State, Context, Selectors> {
  constructor(state: State, context: Context, selectors?: Selectors) {
    super(Object.freeze(state), Object.freeze(context), selectors);
  }

  setOpen() {}

  // `update`/`set`/`notifyAll` funnel through `setState` in the base `Store`, so overriding
  // `setState` alone would neutralize them today. They are overridden explicitly so the store stays
  // inert even if a future base-class change stops routing a mutator through `setState`.
  setState(_newState: State) {}

  update<const Key extends keyof State>(_changes: Pick<State, Key>) {}

  set<Key extends keyof State>(_key: Key, _value: State[Key]) {}

  notifyAll() {}
}
