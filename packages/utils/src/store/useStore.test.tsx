import * as React from 'react';
import { expect, vi, it } from 'vitest';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { isJSDOM } from '../testUtils';
import { Store } from './Store';
import { useStore } from './useStore';

vi.mock('../reactVersion', () => ({ isReactVersionAtLeast: () => false }));

const { render } = createRenderer();
const { render: renderNonStrict } = createRenderer({ strict: false });

// Force the React 17/18 path. The browser runner doesn't apply this module mock.
it.skipIf(!isJSDOM)(
  'caches object selections per render for legacy React, including an undefined snapshot',
  () => {
    const store = new Store<string | undefined>(undefined);

    function Test({ suffix }: { suffix: string }) {
      const selection = useStore(
        store,
        (value, end) => ({ text: (value ?? 'empty') + end }),
        suffix,
      );
      return <output data-testid="selection">{selection.text}</output>;
    }

    const { setProps } = render(<Test suffix="!" />);
    const output = screen.getByTestId('selection');
    expect(output).toHaveTextContent('empty!');

    setProps({ suffix: '?' });
    expect(output).toHaveTextContent('empty?');

    act(() => store.setState('updated'));
    expect(output).toHaveTextContent('updated?');
  },
);

it('rerenders only when the selected value changes', () => {
  const store = new Store({ count: 1, label: 'a' });
  const onRender = vi.fn();

  function Reader() {
    const count = useStore(store, (state) => state.count);
    onRender();
    return <output data-testid="count">{count}</output>;
  }

  renderNonStrict(<Reader />);
  const output = screen.getByTestId('count');
  expect(output).toHaveTextContent('1');
  onRender.mockClear();

  act(() => store.set('label', 'b'));
  expect(onRender).not.toHaveBeenCalled();

  act(() => store.set('count', 2));
  expect(onRender).toHaveBeenCalledTimes(1);
  expect(output).toHaveTextContent('2');
});
