import { expect, vi, describe, it } from 'vitest';
import type { MockInstance } from 'vitest';
import * as React from 'react';
import { act, createRenderer, reactMajor, screen } from '@mui/internal-test-utils';
import { ReactStore } from './ReactStore';
import { useRefWithInit } from '../useRefWithInit';
import { fastComponent } from '../fastHooks';
import { createSelector } from './createSelector';
import { useStore } from './useStore';
import type { ReadonlyStore } from './Store';

type TestState = { value: number; label: string };

function useStableStore<State extends object>(initial: State) {
  return useRefWithInit(() => new ReactStore<State>(initial)).current;
}

describe('ReactStore', () => {
  const { render } = createRenderer();

  it('useField subscribes to a field and switches fields on rerender', async () => {
    const store = new ReactStore({ first: 'one', second: 'two' });
    function Value({ field }: { field: 'first' | 'second' }) {
      return <span data-testid="value">{store.useField(field)}</span>;
    }
    const { rerender } = await render(<Value field="first" />);
    expect(screen.getByTestId('value')).toHaveTextContent('one');
    await rerender(<Value field="second" />);
    expect(screen.getByTestId('value')).toHaveTextContent('two');
    await act(async () => store.set('second', 'updated'));
    expect(screen.getByTestId('value')).toHaveTextContent('updated');
  });

  it('create() constructs a fully wired ReactStore instance', () => {
    const store = ReactStore.create({ value: 1, label: 'a' });

    expect(store).toBeInstanceOf(ReactStore);
    expect(store.state.value).toBe(1);
    // The static type degrades to `Store` on the generic class (see Store.create).
    expect((store as ReactStore<TestState>).context).toEqual({});
  });

  it('syncs internal state from controlled prop', () => {
    let store!: ReactStore<TestState>;

    function Test({ controlled }: { controlled: number | undefined }) {
      store = useStableStore<TestState>({ value: 0, label: '' });
      store.useControlledProp('value', controlled);
      return null;
    }

    const { setProps } = render(<Test controlled={1} />);
    expect(store.state.value).toBe(1);

    act(() => {
      store.update({ label: 'y' });
    });
    // Non-controlled keys still update
    expect(store.state.label).toBe('y');

    // Changing the controlled prop updates internal state
    act(() => {
      setProps({ controlled: 7 });
    });
    expect(store.state.value).toBe(7);
  });

  it('syncs internal state from controlled prop when the store changes', () => {
    const firstStore = new ReactStore<TestState>({ value: 0, label: '' });
    const secondStore = new ReactStore<TestState>({ value: 0, label: '' });

    function Test({ store }: { store: ReactStore<TestState> }) {
      store.useControlledProp('value', 1);
      return null;
    }

    const { setProps } = render(<Test store={firstStore} />);
    expect(firstStore.state.value).toBe(1);
    expect(secondStore.state.value).toBe(0);

    act(() => setProps({ store: secondStore }));
    expect(secondStore.state.value).toBe(1);
  });

  it('warns on switching from uncontrolled to controlled', () => {
    function Test({ controlled }: { controlled?: number }) {
      const store = useStableStore<TestState>({ value: 0, label: '' });
      store.useControlledProp('value', controlled);
      return null;
    }

    const { setProps } = render(<Test />);

    expect(() => {
      act(() => setProps({ controlled: 1 }));
    }).toErrorDev([
      'A component is changing the uncontrolled state of value to be controlled. Elements should not switch from uncontrolled to controlled (or vice versa).',
      'A component is changing the uncontrolled state of value to be controlled. Elements should not switch from uncontrolled to controlled (or vice versa).',
    ]);
  });

  it('warns on switching from controlled to uncontrolled', () => {
    function Test({ controlled }: { controlled?: number }) {
      const store = useStableStore<TestState>({ value: 0, label: '' });
      store.useControlledProp('value', controlled);
      return null;
    }

    const { setProps } = render(<Test controlled={1} />);

    expect(() => {
      act(() => setProps({ controlled: undefined }));
    }).toErrorDev([
      'A component is changing the controlled state of value to be uncontrolled. Elements should not switch from uncontrolled to controlled (or vice versa).',
      'A component is changing the controlled state of value to be uncontrolled. Elements should not switch from uncontrolled to controlled (or vice versa).',
    ]);
  });

  it('useProp updates a single key when the passed value changes', () => {
    let store!: ReactStore<TestState>;

    function Test({ value }: { value: number }) {
      store = useStableStore<TestState>({ value: 0, label: '' });
      store.useSyncedValue('value', value);
      return null;
    }

    const { setProps } = render(<Test value={1} />);
    expect(store.state.value).toBe(1);

    act(() => setProps({ value: 2 }));
    expect(store.state.value).toBe(2);
  });

  it('useProp syncs the same value when the store changes', () => {
    const firstStore = new ReactStore<TestState>({ value: 0, label: '' });
    const secondStore = new ReactStore<TestState>({ value: 0, label: '' });

    function Test({ store }: { store: ReactStore<TestState> }) {
      store.useSyncedValue('value', 1);
      return null;
    }

    const { setProps } = render(<Test store={firstStore} />);
    expect(firstStore.state.value).toBe(1);
    expect(secondStore.state.value).toBe(0);

    act(() => setProps({ store: secondStore }));
    expect(secondStore.state.value).toBe(1);
  });

  it('useProps applies multiple keys from a props object', () => {
    let store!: ReactStore<TestState>;

    function Test({ props }: { props: TestState }) {
      store = useStableStore<TestState>({ value: 0, label: '' });
      store.useSyncedValues(props);
      return null;
    }

    const { setProps } = render(<Test props={{ value: 5, label: 'a' }} />);
    expect(store.state.value).toBe(5);
    expect(store.state.label).toBe('a');

    act(() => setProps({ props: { value: 6, label: 'b' } }));
    expect(store.state.value).toBe(6);
    expect(store.state.label).toBe('b');
  });

  it('useSyncedValues depends on entries instead of object identity', () => {
    let store!: ReactStore<TestState>;
    let updateSpy!: MockInstance;

    function Test({ props }: { props: TestState }) {
      store = useStableStore<TestState>({ value: 0, label: '' });

      if (!updateSpy) {
        updateSpy = vi.spyOn(store, 'update');
      }

      store.useSyncedValues(props);
      return null;
    }

    const { setProps } = render(<Test props={{ value: 5, label: 'a' }} />, { strict: false });

    expect(updateSpy.mock.calls.length).toBe(1);

    act(() => {
      setProps({ props: { value: 5, label: 'a' } });
    });

    expect(updateSpy.mock.calls.length).toBe(1);

    act(() => {
      setProps({ props: { value: 6, label: 'a' } });
    });

    expect(updateSpy.mock.calls.length).toBe(2);
    expect(store.state.value).toBe(6);
  });

  it('warns if useSyncedValues keys change between renders', () => {
    function Test({ props }: { props: Partial<TestState> }) {
      const store = useStableStore<TestState>({ value: 0, label: '' });
      // This intentionally violates the stable-key contract to verify the development warning.
      // @ts-expect-error A broad partial can explicitly contain undefined state values.
      store.useSyncedValues(props);
      return null;
    }

    const { setProps } = render(<Test props={{ value: 1 }} />);

    expect(() => {
      act(() => {
        setProps({ props: { label: 'x' } });
      });
    }).toErrorDev([
      'ReactStore.useSyncedValues expects the same prop keys on every render. Keys should be stable.',
      'ReactStore.useSyncedValues expects the same prop keys on every render. Keys should be stable.',
    ]);
  });

  it('useSyncedValueWithCleanup synchronizes value and resets on cleanup', () => {
    type CleanupState = { node: HTMLDivElement | undefined };
    let store!: ReactStore<CleanupState>;

    const firstNode = document.createElement('div');
    const secondNode = document.createElement('div');

    function Test({ node }: { node: HTMLDivElement | undefined }) {
      store = useStableStore<CleanupState>({ node: undefined });
      store.useSyncedValueWithCleanup('node', node);
      return null;
    }

    const { setProps, unmount } = render(<Test node={firstNode} />);
    expect(store.state.node).toBe(firstNode);

    act(() => {
      setProps({ node: secondNode });
    });
    expect(store.state.node).toBe(secondNode);

    act(() => {
      unmount();
    });
    expect(store.state.node).toBe(undefined);
  });

  it('useContextCallback keeps one reference that calls the latest function', () => {
    const store = new ReactStore<{ value: number }, { onChange?: () => string }>({ value: 1 });
    function Test({ onChange }: { onChange?: () => string }) {
      store.useContextCallback('onChange', onChange);
      return null;
    }

    const { setProps } = render(<Test onChange={() => 'first'} />);
    const { onChange } = store.context;
    expect(onChange?.()).toBe('first');

    setProps({ onChange: () => 'second' });
    expect(store.context.onChange).toBe(onChange);
    expect(onChange?.()).toBe('second');

    setProps({ onChange: undefined });
    expect(onChange?.()).toBe(undefined);
  });

  it('useStateSetter returns a stable callback that updates the store state', () => {
    type ElementState = { element: HTMLDivElement | null };
    let store!: ReactStore<ElementState>;
    let forceUpdate!: React.Dispatch<React.SetStateAction<number>>;
    let lastSetter!: (element: HTMLDivElement | null) => void;

    const element = document.createElement('div');

    function Test() {
      store = useStableStore<ElementState>({ element: null });
      const setter = store.useStateSetter('element');
      lastSetter = setter;
      const [, setTick] = React.useState(0);
      forceUpdate = setTick;

      React.useEffect(() => {
        setter(element);
      }, [setter]);

      return null;
    }

    render(<Test />);
    const firstSetter = lastSetter;
    expect(store.state.element).toBe(element);

    act(() => {
      forceUpdate((value) => value + 1);
    });

    expect(lastSetter).toBe(firstSetter);

    act(() => {
      lastSetter(null);
    });

    expect(store.state.element).toBe(null);
  });

  it('supports nested stores as state values', async () => {
    type ParentState = { count: number };
    const parentSelectors = { count: (state: ParentState) => state.count };
    type ParentStore = ReactStore<ParentState, Record<string, never>, typeof parentSelectors>;
    type ChildState = { count: number; parent?: ParentStore };

    const childSelectors = {
      count: (state: ChildState) => state.parent?.state.count ?? state.count,
      parent: (state: ChildState) => state.parent,
    };

    const localCountSelector = createSelector((state: ChildState) => state.count);

    const parentStore = new ReactStore<ParentState, Record<string, never>, typeof parentSelectors>(
      { count: 0 },
      undefined,
      parentSelectors,
    );

    const childStore = new ReactStore<ChildState, Record<string, never>, typeof childSelectors>(
      { count: 10 },
      undefined,
      childSelectors,
    );

    let unsubscribeParentHandler: () => void;
    const onParentUpdated = (
      newParent: ParentStore | undefined,
      _: ParentStore | undefined,
      store: ReactStore<ChildState, any, any>,
    ) => {
      if (!newParent) {
        unsubscribeParentHandler?.();
        return;
      }

      unsubscribeParentHandler = newParent.subscribe(() => {
        store.notifyAll();
      });
    };

    const onCountUpdated = (
      newCount: number,
      _: number,
      store: ReactStore<ChildState, any, any>,
    ) => {
      store.state.parent?.set('count', newCount);
    };

    childStore.observe('parent', onParentUpdated);
    childStore.observe(localCountSelector, onCountUpdated);

    function Test() {
      const count = childStore.useState('count');
      return <output data-testid="output">{count}</output>;
    }

    render(<Test />);
    const output = screen.getByTestId('output');

    await act(async () => {
      childStore.set('count', 5);
    });
    expect(childStore.state.count).toBe(5);
    expect(output.textContent).toBe('5');

    await act(async () => {
      childStore.set('parent', parentStore);
    });
    expect(childStore.state.count).toBe(5);
    expect(childStore.select('count')).toBe(0);
    expect(output.textContent).toBe('0');

    await act(async () => {
      childStore.set('count', 20);
    });
    expect(childStore.state.count).toBe(20);
    expect(parentStore.state.count).toBe(20);
    expect(childStore.select('count')).toBe(20);
    expect(output.textContent).toBe('20');

    await act(async () => {
      parentStore.set('count', 15);
    });
    expect(parentStore.state.count).toBe(15);
    expect(childStore.state.count).toBe(20);
    expect(childStore.select('count')).toBe(15);
    expect(output.textContent).toBe('15');
  });

  it('updates useState result when selector arguments change in a fast component', () => {
    type State = { values: Record<string, string> };
    const selectors = {
      valueByKey: (state: State, valueKey: string) => state.values[valueKey],
    };
    const store = new ReactStore<State, {}, typeof selectors>(
      { values: { first: 'one', second: 'two', third: 'three' } },
      undefined,
      selectors,
    );

    function TestComponent({ valueKey }: { valueKey: string }) {
      const value = store.useState('valueByKey', valueKey);
      return <output data-testid="output">{value}</output>;
    }

    const Test = fastComponent(TestComponent);
    const { setProps } = render(<Test valueKey="first" />, { strict: false });
    const output = screen.getByTestId('output');

    expect(output.textContent).toBe('one');

    act(() => {
      setProps({ valueKey: 'second' });
    });

    expect(output.textContent).toBe('two');
  });

  it('keeps the committed selector arguments until a suspended render resumes', async () => {
    const store = new ReactStore({ first: 'one', second: 'two' });
    const select = (state: typeof store.state, key: keyof typeof state) => state[key];
    const suspended = vi.fn();
    let ready = false;
    let resume!: () => void;
    const pending = new Promise<void>((resolve) => {
      resume = resolve;
    });

    const Value = fastComponent(function Value({ name }: { name: keyof typeof store.state }) {
      const value = store.use(select, name);
      if (name === 'second' && !ready) {
        suspended();
        throw pending;
      }
      return <output>{value}</output>;
    });

    const { setProps } = render(<Value name="first" />);
    const output = screen.getByRole('status');
    expect(output.textContent).toBe('one');

    await act(async () => React.startTransition(() => setProps({ name: 'second' })));
    expect(suspended).toHaveBeenCalled();
    act(() => store.set('first', 'updated'));
    expect(output.textContent).toBe('updated');

    await act(async () => {
      ready = true;
      resume();
    });
    expect(output.textContent).toBe('two');
    act(() => store.set('second', 'next'));
    expect(output.textContent).toBe('next');
  });

  it.skipIf(!React.Activity)(
    'shows store updates made while a fast component was hidden',
    async () => {
      const store = new ReactStore({ value: 'before' });
      const selectValue = (state: typeof store.state) => state.value;
      const Value = fastComponent(function Value() {
        return <output>{store.use(selectValue)}</output>;
      });

      function App({ mode }: { mode: 'hidden' | 'visible' }) {
        return (
          <React.Activity mode={mode}>
            <Value />
          </React.Activity>
        );
      }

      // A second render in Strict Mode can hide a stale first read on reveal.
      const { setProps } = render(<App mode="visible" />, { strict: false });
      expect(screen.getByRole('status').textContent).toBe('before');

      await act(async () => setProps({ mode: 'hidden' }));
      expect(screen.queryByRole('status')).toBe(null);
      act(() => store.set('value', 'while hidden'));
      await act(async () => setProps({ mode: 'visible' }));
      expect(screen.getByRole('status').textContent).toBe('while hidden');
    },
  );

  // Older React versions subscribe without the receiver.
  it.skipIf(reactMajor < 19)(
    'subscribes to a custom store that needs its receiver in a fast component',
    () => {
      class CustomStore implements ReadonlyStore<number> {
        state = 1;

        listeners = new Set<(state: number) => void>();

        getSnapshot = () => this.state;

        subscribe(listener: (state: number) => void) {
          this.listeners.add(listener);
          return () => {
            this.listeners.delete(listener);
          };
        }

        set(state: number) {
          this.state = state;
          this.listeners.forEach((listener) => listener(state));
        }
      }

      const store = new CustomStore();
      const subscribe = vi.spyOn(store, 'subscribe');
      const multiply = (state: number, factor: number) => state * factor;
      const Value = fastComponent(function Value({ factor }: { factor: number }) {
        return <output>{useStore(store, multiply, factor)}</output>;
      });

      const { setProps, unmount } = render(<Value factor={2} />, { strict: false });
      const output = screen.getByRole('status');
      expect(output.textContent).toBe('2');
      act(() => store.set(2));
      expect(output.textContent).toBe('4');

      setProps({ factor: 3 });
      expect(output.textContent).toBe('6');
      act(() => store.set(3));
      expect(output.textContent).toBe('9');
      expect(subscribe).toHaveBeenCalledTimes(1);

      unmount();
      expect(store.listeners.size).toBe(0);
    },
  );

  it('moves between one and multiple stores in a fast component', () => {
    const first = new ReactStore({ value: 1 });
    const second = new ReactStore({ value: 2 });
    const selectValue = (state: { value: number }) => state.value;
    const subscribe = second.subscribe;
    const unsubscribe = vi.fn();
    second.subscribe = (listener) => {
      const cleanup = subscribe(listener);
      return () => {
        unsubscribe();
        cleanup();
      };
    };

    const Test = fastComponent(function Test({ other }: { other: typeof first }) {
      const left = first.use(selectValue);
      const right = other.use(selectValue);
      return (
        <output>
          {left}/{right}
        </output>
      );
    });

    const { setProps } = render(<Test other={first} />, { strict: false });
    const output = screen.getByRole('status');
    expect(output.textContent).toBe('1/1');
    act(() => first.set('value', 3));
    expect(output.textContent).toBe('3/3');

    setProps({ other: second });
    expect(output.textContent).toBe('3/2');
    act(() => second.set('value', 4));
    expect(output.textContent).toBe('3/4');
    expect(unsubscribe).not.toHaveBeenCalled();

    setProps({ other: first });
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(output.textContent).toBe('3/3');
    act(() => first.set('value', 5));
    expect(output.textContent).toBe('5/5');
  });

  describe('observeSelector', () => {
    type CounterState = { count: number; multiplier: number };
    const selectors = {
      count: (state: CounterState) => state.count,
      doubled: (state: CounterState) => state.count * 2,
      multiplied: (state: CounterState) => state.count * state.multiplier,
    };

    it('accepts selector functions', () => {
      const store = new ReactStore<CounterState>({ count: 0, multiplier: 1 });
      const calls: Array<{ newValue: boolean; oldValue: boolean }> = [];

      const unsubscribe = store.observe(
        (state) => state.count > 1,
        (newValue, oldValue) => {
          calls.push({ newValue, oldValue });
        },
      );

      expect(calls).toHaveLength(1);
      expect(calls[0]).toEqual({ newValue: false, oldValue: false });

      store.set('count', 2);
      expect(calls).toHaveLength(2);
      expect(calls[1]).toEqual({ newValue: true, oldValue: false });

      store.set('count', 1);
      expect(calls).toHaveLength(3);
      expect(calls[2]).toEqual({ newValue: false, oldValue: true });

      unsubscribe();

      store.set('count', 3);
      expect(calls).toHaveLength(3);
    });

    it('calls listener immediately with current selector result on subscription', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls: Array<{ newValue: number; oldValue: number }> = [];

      store.observe('doubled', (newValue: number, oldValue: number) => {
        calls.push({ newValue, oldValue });
      });

      expect(calls).toHaveLength(1);
      expect(calls[0]).toEqual({ newValue: 10, oldValue: 10 });
    });

    it('calls listener when selector result changes', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls: Array<{ newValue: number; oldValue: number }> = [];

      store.observe('doubled', (newValue: number, oldValue: number) => {
        calls.push({ newValue, oldValue });
      });

      store.set('count', 10);
      store.set('count', 7);

      expect(calls).toHaveLength(3);
      expect(calls[1]).toEqual({ newValue: 20, oldValue: 10 });
      expect(calls[2]).toEqual({ newValue: 14, oldValue: 20 });
    });

    it('does not call listener when selector result is unchanged', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls: Array<{ newValue: number; oldValue: number }> = [];

      store.observe('doubled', (newValue: number, oldValue: number) => {
        calls.push({ newValue, oldValue });
      });

      store.set('multiplier', 5);

      expect(calls).toHaveLength(1); // Only initial call
    });

    it('calls listener when any dependency of the selector changes', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls: Array<{ newValue: number; oldValue: number }> = [];

      store.observe('multiplied', (newValue: number, oldValue: number) => {
        calls.push({ newValue, oldValue });
      });

      store.set('count', 10);
      store.set('multiplier', 2);

      expect(calls).toHaveLength(3);
      expect(calls[0]).toEqual({ newValue: 15, oldValue: 15 });
      expect(calls[1]).toEqual({ newValue: 30, oldValue: 15 });
      expect(calls[2]).toEqual({ newValue: 20, oldValue: 30 });
    });

    it('provides the store instance to the listener', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      let receivedStore!: ReactStore<CounterState, Record<string, never>, typeof selectors>;

      store.observe('doubled', (_: number, __: number, storeArg) => {
        receivedStore = storeArg;
      });

      expect(receivedStore).toBe(store);
    });

    it('returns an unsubscribe function that stops observing', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls: Array<{ newValue: number; oldValue: number }> = [];

      const unsubscribe = store.observe('doubled', (newValue: number, oldValue: number) => {
        calls.push({ newValue, oldValue });
      });

      store.set('count', 10);
      expect(calls).toHaveLength(2);

      unsubscribe();

      store.set('count', 15);
      expect(calls).toHaveLength(2); // No new calls after unsubscribe
    });

    it('calls the named selector with only the state', () => {
      type SelectionState = { ids: ReadonlySet<string> };
      const selectionSelectors = {
        selected: (state: SelectionState, ...ids: string[]) =>
          ids.length > 0 ? ids.some((id) => state.ids.has(id)) : state.ids.size > 0,
      };
      const store = new ReactStore<
        SelectionState,
        Record<string, never>,
        typeof selectionSelectors
      >({ ids: new Set() }, undefined, selectionSelectors);
      const calls: boolean[] = [];

      store.observe('selected', (newValue: boolean) => {
        calls.push(newValue);
      });
      expect(calls).toEqual([false]);

      store.set('ids', new Set(['a']));

      expect(calls).toEqual([false, true]);
    });

    it('supports multiple observers on the same selector', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const calls1: number[] = [];
      const calls2: number[] = [];

      store.observe('doubled', (newValue: number) => {
        calls1.push(newValue);
      });

      store.observe('doubled', (newValue: number) => {
        calls2.push(newValue);
      });

      store.set('count', 10);

      expect(calls1).toEqual([10, 20]);
      expect(calls2).toEqual([10, 20]);
    });

    it('supports observers on different selectors', () => {
      const store = new ReactStore<CounterState, Record<string, never>, typeof selectors>(
        { count: 5, multiplier: 3 },
        undefined,
        selectors,
      );
      const doubledCalls: number[] = [];
      const multipliedCalls: number[] = [];

      store.observe('doubled', (newValue: number) => {
        doubledCalls.push(newValue);
      });

      store.observe('multiplied', (newValue: number) => {
        multipliedCalls.push(newValue);
      });

      store.set('count', 10);
      store.set('multiplier', 2);

      expect(doubledCalls).toEqual([10, 20]);
      expect(multipliedCalls).toEqual([15, 30, 20]);
    });
  });
});
