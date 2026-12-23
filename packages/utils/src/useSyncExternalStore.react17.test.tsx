import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useSyncExternalStore } from '@base-ui/utils/useSyncExternalStore';

vi.mock('@base-ui/utils/safeReact', async (importOriginal) => {
  const original = await importOriginal<typeof import('@base-ui/utils/safeReact')>();

  return {
    SafeReact: { ...original.SafeReact, useSyncExternalStore: undefined },
  };
});

function createStore<Value>(initialValue: Value) {
  const listeners = new Set<() => void>();
  let value = initialValue;
  return {
    listeners,
    get: () => value,
    set(nextValue: Value) {
      value = nextValue;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

type TestStore<Value> = ReturnType<typeof createStore<Value>>;

function Value({ store }: { store: TestStore<number> }) {
  return <output data-testid="value">{useSyncExternalStore(store.subscribe, store.get)}</output>;
}

describe('useSyncExternalStore with the React 17 fallback', () => {
  const { render, renderToString } = createRenderer();

  it('does not use the native hook', () => {
    expect(useSyncExternalStore).not.toBe(React.useSyncExternalStore);
  });

  it('rerenders when the snapshot changes and only then', () => {
    const store = createStore({ a: 1, b: 1 });
    const onRender = vi.fn();
    function Test() {
      const a = useSyncExternalStore(store.subscribe, () => store.get().a);
      onRender();
      return <output data-testid="value">{a}</output>;
    }

    render(<Test />);
    expect(screen.getByTestId('value')).toHaveTextContent('1');
    onRender.mockClear();

    act(() => store.set({ a: 1, b: 2 }));
    expect(onRender).not.toHaveBeenCalled();

    act(() => store.set({ a: 2, b: 2 }));
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  it('picks up a change made between the first render and the subscription', () => {
    const store = createStore(1);
    function Parent() {
      useIsoLayoutEffect(() => {
        store.set(2);
      }, []);
      return <Value store={store} />;
    }

    // Strict Mode runs the effects again, which hides a missed change.
    render(<Parent />, { strict: false });
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  it('picks up a change back to the previous value made before the render is committed', () => {
    const store = createStore(0);
    // The listener compares with the last committed value, so it can't tell that this changes the
    // value being committed.
    function Reset({ value }: { value: number }) {
      useIsoLayoutEffect(() => {
        if (value === 1) {
          store.set(0);
        }
      }, [value]);
      return <output data-testid="value">{value}</output>;
    }
    const renderedValues: number[] = [];
    function Test() {
      const value = useSyncExternalStore(store.subscribe, store.get);
      renderedValues.push(value);
      return <Reset value={value} />;
    }

    render(<Test />, { strict: false });
    act(() => store.set(1));
    expect(renderedValues).toEqual([0, 1, 0]);
    expect(screen.getByTestId('value')).toHaveTextContent('0');
  });

  it('reads the latest snapshot getter when notified', () => {
    const store = createStore<Record<string, number>>({ a: 1, b: 10 });
    function Test({ name }: { name: string }) {
      const value = useSyncExternalStore(store.subscribe, () => store.get()[name]);
      return <output data-testid="value">{value}</output>;
    }

    const { setProps } = render(<Test name="a" />);
    setProps({ name: 'b' });
    expect(screen.getByTestId('value')).toHaveTextContent('10');

    act(() => store.set({ a: 1, b: 20 }));
    expect(screen.getByTestId('value')).toHaveTextContent('20');
  });

  it('moves the subscription when the store changes', () => {
    const first = createStore(1);
    const second = createStore(2);

    const { setProps, unmount } = render(<Value store={first} />);
    expect(first.listeners.size).toBe(1);

    setProps({ store: second });
    expect(screen.getByTestId('value')).toHaveTextContent('2');
    expect(first.listeners.size).toBe(0);

    act(() => second.set(3));
    expect(screen.getByTestId('value')).toHaveTextContent('3');

    unmount();
    expect(second.listeners.size).toBe(0);
  });

  it('rerenders when reading the snapshot throws, so an error boundary catches the error', () => {
    const store = createStore(1);
    class Boundary extends React.Component<{ children: React.ReactNode }> {
      static getDerivedStateFromError() {
        return { failed: true };
      }

      state = { failed: false };

      render() {
        return this.state.failed ? <output data-testid="error" /> : this.props.children;
      }
    }
    function Test() {
      const value = useSyncExternalStore(store.subscribe, () => {
        if (store.get() === 2) {
          throw new Error('Broken snapshot');
        }
        return store.get();
      });
      return <output data-testid="value">{value}</output>;
    }

    render(
      <Boundary>
        <Test />
      </Boundary>,
    );
    expect(screen.getByTestId('value')).toHaveTextContent('1');

    // React reports the caught error.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => store.set(2));
    expect(screen.getByTestId('error')).toBeVisible();
  });

  it('picks up a change that an ancestor makes in a layout effect', () => {
    const store = createStore(1);
    function Test() {
      return (
        <output data-testid="value">{useSyncExternalStore(store.subscribe, store.get)}</output>
      );
    }
    function Parent() {
      useIsoLayoutEffect(() => {
        store.set(2);
      }, []);
      return <Test />;
    }

    // Strict Mode runs the layout effects again, which hides a missed change.
    render(<Parent />, { strict: false });
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  it('unsubscribes when unmounting', () => {
    const store = createStore(1);
    function Test() {
      return <span>{useSyncExternalStore(store.subscribe, store.get)}</span>;
    }

    const { unmount } = render(<Test />);
    expect(store.listeners.size).toBe(1);
    unmount();
    expect(store.listeners.size).toBe(0);
  });

  it('renders the snapshot on the server', () => {
    renderToString(<Value store={createStore(1)} />);
    expect(screen.getByTestId('value')).toHaveTextContent('1');
  });
});
