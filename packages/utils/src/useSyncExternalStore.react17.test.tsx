import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useSyncExternalStore } from '@base-ui/utils/useSyncExternalStore';

vi.mock('@base-ui/utils/safeReact', async (importOriginal) => {
  const original = await importOriginal<typeof import('@base-ui/utils/safeReact')>();

  return {
    SafeReact: {
      ...original.SafeReact,
      useSyncExternalStore: undefined,
    },
  };
});

function createStore<Value>(initialValue: Value) {
  let value = initialValue;
  const listeners = new Set<() => void>();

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

type TestStore = ReturnType<typeof createStore<number>>;

describe('useSyncExternalStore with the React 17 fallback', () => {
  const { render, renderToString } = createRenderer();
  const { render: renderNonStrict } = createRenderer({ strict: false });

  function Reader({ store, onRender }: { store: TestStore; onRender?: () => void }) {
    const value = useSyncExternalStore(store.subscribe, store.get, store.get);
    onRender?.();
    return <span data-testid="value">{value}</span>;
  }

  it('does not use the React implementation', () => {
    expect(useSyncExternalStore).not.toBe(React.useSyncExternalStore);
  });

  it('rerenders when the store changes', () => {
    const store = createStore(1);
    render(<Reader store={store} />);

    expect(screen.getByTestId('value')).toHaveTextContent('1');

    act(() => store.set(2));

    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  // Strict Mode's double render would obscure the render count.
  it('does not rerender when the store notifies without changing the snapshot', () => {
    const store = createStore(1);
    const onRender = vi.fn();
    renderNonStrict(<Reader store={store} onRender={onRender} />);

    expect(store.listeners.size).toBe(1);
    onRender.mockClear();

    act(() => store.set(1));

    expect(onRender).not.toHaveBeenCalled();
  });

  it('picks up a change made in a layout effect, before it has subscribed', () => {
    const store = createStore(1);
    const sizesAtChange: number[] = [];

    function Writer() {
      useIsoLayoutEffect(() => {
        sizesAtChange.push(store.listeners.size);
        store.set(2);
      }, []);
      return null;
    }

    renderNonStrict(
      <React.Fragment>
        <Reader store={store} />
        <Writer />
      </React.Fragment>,
    );

    expect(sizesAtChange).toEqual([0]);
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  it('reads from the latest getSnapshot when the store changes', () => {
    const store = createStore(1);

    function ScaledReader({ factor }: { factor: number }) {
      const value = useSyncExternalStore(store.subscribe, () => store.get() * factor);
      return <span data-testid="value">{value}</span>;
    }

    const { setProps } = render(<ScaledReader factor={1} />);

    expect(screen.getByTestId('value')).toHaveTextContent('1');

    setProps({ factor: 10 });

    expect(screen.getByTestId('value')).toHaveTextContent('10');

    act(() => store.set(10));

    expect(screen.getByTestId('value')).toHaveTextContent('100');
  });

  it('moves its subscription when the store is replaced', () => {
    const first = createStore(1);
    const second = createStore(10);
    const { setProps } = render(<Reader store={first} />);

    expect(first.listeners.size).toBe(1);

    setProps({ store: second });

    expect(first.listeners.size).toBe(0);
    expect(second.listeners.size).toBe(1);
    expect(screen.getByTestId('value')).toHaveTextContent('10');

    act(() => second.set(11));

    expect(screen.getByTestId('value')).toHaveTextContent('11');
  });

  it('unsubscribes when unmounted', () => {
    const store = createStore(1);
    const { unmount } = render(<Reader store={store} />);

    expect(store.listeners.size).toBe(1);

    unmount();

    expect(store.listeners.size).toBe(0);
  });

  it('rerenders when getSnapshot throws, so the error surfaces during render', () => {
    const store = createStore(1);
    let shouldThrow = false;

    class ErrorBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
      static getDerivedStateFromError() {
        return { failed: true };
      }

      state = { failed: false };

      render() {
        return this.state.failed ? <span data-testid="failed" /> : this.props.children;
      }
    }

    function ThrowingReader() {
      const value = useSyncExternalStore(store.subscribe, () => {
        if (shouldThrow) {
          throw new Error('test error');
        }
        return store.get();
      });
      return <span data-testid="value">{value}</span>;
    }

    renderNonStrict(
      <ErrorBoundary>
        <ThrowingReader />
      </ErrorBoundary>,
    );

    expect(screen.queryByTestId('failed')).toBe(null);

    shouldThrow = true;
    expect(() => {
      act(() => store.set(2));
    }).toErrorDev(['The above error occurred in the <ThrowingReader> component']);

    expect(screen.getByTestId('failed')).not.toBe(null);
  });

  it('renders and hydrates with getSnapshot, ignoring getServerSnapshot', () => {
    const store = createStore(1);

    function HydratingReader() {
      const value = useSyncExternalStore(store.subscribe, store.get, () => -1);
      return <span data-testid="value">{value}</span>;
    }

    const { hydrate } = renderToString(<HydratingReader />);

    expect(screen.getByTestId('value')).toHaveTextContent('1');
    expect(store.listeners.size).toBe(0);

    hydrate();

    expect(store.listeners.size).toBe(1);
    expect(screen.getByTestId('value')).toHaveTextContent('1');

    act(() => store.set(2));

    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });
});
