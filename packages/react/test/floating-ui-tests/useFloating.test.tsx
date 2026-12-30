import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { useFloating } from './useFloating';

describe('useFloating', () => {
  const { render } = createRenderer();

  it('keeps `elements.reference` when `refs.setFloating` attaches in the same commit', async () => {
    let elements!: ReturnType<typeof useFloating>['elements'];

    function Test() {
      const [reference, setReference] = React.useState<Element | null>(null);
      const floating = useFloating({ open: true, elements: { reference } });
      elements = floating.elements;

      return (
        <React.Fragment>
          <button data-testid="reference" ref={setReference} />
          <div data-testid="floating" ref={floating.refs.setFloating} />
        </React.Fragment>
      );
    }

    await render(<Test />);

    expect(elements.floating).toBe(screen.getByTestId('floating'));
    expect(elements.domReference).toBe(screen.getByTestId('reference'));
  });
});
