import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { useImeComposition } from './ime';

describe('useImeComposition', () => {
  const { render } = createRenderer();

  function TestInput(props: { onCommit: (value: string) => void }) {
    const [value, setValue] = React.useState('');

    function commit(nextValue: string) {
      setValue(nextValue);
      props.onCommit(nextValue);
    }

    const composition = useImeComposition(commit);

    return (
      <input
        value={composition.value ?? value}
        onCompositionStart={composition.onCompositionStart}
        onCompositionEnd={composition.onCompositionEnd}
        onChange={composition.onChange}
      />
    );
  }

  it('commits a composition once when it ends, then commits each change again', async () => {
    const onCommit = vi.fn();
    await render(<TestInput onCommit={onCommit} />);
    const input = screen.getByRole('textbox');

    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: 'n' } });
    fireEvent.change(input, { target: { value: 'no' } });
    expect(input).toHaveValue('no');
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.compositionEnd(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenLastCalledWith('no');

    fireEvent.change(input, { target: { value: 'not' } });
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith('not');
    expect(input).toHaveValue('not');
  });
});
