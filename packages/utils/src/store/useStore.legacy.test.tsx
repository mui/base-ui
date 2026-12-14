import { expect, vi, describe, it } from 'vitest';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { Store } from './Store';
import { useStore } from './useStore';

// Force the React 17 and 18 path, which test runs on React 19 would skip.
vi.mock('../reactVersion', () => ({ isReactVersionAtLeast: () => false }));

interface State {
  count: number;
  label: string;
}

describe('useStore on React 17 and 18', () => {
  const { render } = createRenderer();
  const { render: renderNonStrict } = createRenderer({ strict: false });

  it('rerenders when the selected value changes', () => {
    const store = new Store<State>({ count: 1, label: 'a' });

    function Reader() {
      const count = useStore(store, (state) => state.count);
      return <span data-testid="value">{count}</span>;
    }

    render(<Reader />);

    expect(screen.getByTestId('value')).toHaveTextContent('1');

    act(() => store.set('count', 2));

    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  // Strict Mode's double render would obscure the render count.
  it('does not rerender when another part of the state changes', () => {
    const store = new Store<State>({ count: 1, label: 'a' });
    const onRender = vi.fn();

    function Reader() {
      const count = useStore(store, (state) => state.count);
      onRender();
      return <span data-testid="value">{count}</span>;
    }

    renderNonStrict(<Reader />);
    onRender.mockClear();

    act(() => store.set('label', 'b'));

    expect(onRender).not.toHaveBeenCalled();

    act(() => store.set('count', 2));

    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('uses new selector arguments without a store change', () => {
    const store = new Store<State>({ count: 2, label: 'a' });
    const selectScaled = (state: State, factor: number) => state.count * factor;

    function Reader({ factor }: { factor: number }) {
      return <span data-testid="value">{useStore(store, selectScaled, factor)}</span>;
    }

    const { setProps } = render(<Reader factor={1} />);

    expect(screen.getByTestId('value')).toHaveTextContent('2');

    setProps({ factor: 10 });

    expect(screen.getByTestId('value')).toHaveTextContent('20');
  });

  // Without a cached selection, the snapshot differs on every read and React loops.
  it('supports selectors that return a new object on every call', () => {
    const store = new Store<State>({ count: 1, label: 'a' });

    function Reader() {
      const { doubled } = useStore(store, (state) => ({ doubled: state.count * 2 }));
      return <span data-testid="value">{doubled}</span>;
    }

    render(<Reader />);

    expect(screen.getByTestId('value')).toHaveTextContent('2');

    act(() => store.set('count', 2));

    expect(screen.getByTestId('value')).toHaveTextContent('4');
  });
});
