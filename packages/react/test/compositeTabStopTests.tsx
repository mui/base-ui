import * as React from 'react';
import { expect, it } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import type { createRenderer } from './createRenderer';

interface CompositeTabStopTestConfig {
  render: ReturnType<typeof createRenderer>['render'];
  focusableWhenDisabled?: boolean;
  group: (items: React.ReactNode) => React.ReactElement;
  item: (props: { key: string; children: string; disabled: boolean }) => React.ReactElement;
}

export function compositeTabStopTests({
  render,
  group,
  item,
  focusableWhenDisabled = false,
}: CompositeTabStopTestConfig) {
  function App({ disabled }: { disabled: boolean }) {
    return (
      <React.Fragment>
        {group(
          ['A', 'B', 'C'].map((name) =>
            item({ key: name, children: name, disabled: name === 'B' && disabled }),
          ),
        )}
        <button>After</button>
      </React.Fragment>
    );
  }

  const title = focusableWhenDisabled
    ? 'keeps the tab stop on the focused item when it remains focusable while disabled'
    : 'moves the tab stop to the first enabled item when the focused item becomes disabled';

  it(title, async () => {
    const { setProps, user } = await render(<App disabled={false} />);
    const b = screen.getByText('B');
    await act(async () => b.focus());
    expect(b).toHaveFocus();
    expect(b.tabIndex).toBe(0);

    await setProps({ disabled: true });
    expect(b).toHaveAttribute('data-disabled');
    expect(b.tabIndex).toBe(focusableWhenDisabled ? 0 : -1);
    await act(async () => screen.getByText('After').focus());
    expect(screen.getByText('After')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText(focusableWhenDisabled ? 'B' : 'A')).toHaveFocus();
  });
}
