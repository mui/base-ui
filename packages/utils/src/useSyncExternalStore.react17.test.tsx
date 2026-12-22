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

describe('useSyncExternalStore with the React 17 fallback', () => {
  const { render } = createRenderer();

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

  it('picks up a change made between the render and the subscription', () => {
    const store = createStore(1);
    function Writer() {
      useIsoLayoutEffect(() => {
        store.set(2);
      }, []);
      return null;
    }
    function Test() {
      const value = useSyncExternalStore(store.subscribe, store.get);
      return (
        <React.Fragment>
          <output data-testid="value">{value}</output>
          <Writer />
        </React.Fragment>
      );
    }

    render(<Test />);
    expect(screen.getByTestId('value')).toHaveTextContent('2');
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
});
