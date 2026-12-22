import * as React from 'react';
import { expect, vi, it } from 'vitest';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { isJSDOM } from '../testUtils';
import { Store } from './Store';
import { useStore } from './useStore';

vi.mock('../reactVersion', () => ({ isReactVersionAtLeast: () => false }));

const { render } = createRenderer();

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
