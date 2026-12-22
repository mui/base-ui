import { expect, describe, it, vi } from 'vitest';
import * as React from 'react';
import { createRenderer } from '#test-utils';
import { screen } from '@mui/internal-test-utils';
import { InternalBackdrop } from './InternalBackdrop';

describe('InternalBackdrop', () => {
  const { render } = createRenderer();

  it('does not read the cutout layout during render', async () => {
    const getBoundingClientRectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect');

    // This child renders during the same render pass as InternalBackdrop, after
    // its render function has run, so it observes whether the layout read
    // already happened during render.
    let readsBeforeChildrenRender = -1;
    function RenderProbe() {
      readsBeforeChildrenRender = getBoundingClientRectSpy.mock.calls.length;
      return null;
    }

    function TestCase() {
      const [cutout, setCutout] = React.useState<Element | null>(null);
      return (
        <React.Fragment>
          <div data-testid="cutout" ref={setCutout} />
          {cutout && (
            <InternalBackdrop data-testid="backdrop" cutout={cutout}>
              <RenderProbe />
            </InternalBackdrop>
          )}
        </React.Fragment>
      );
    }

    await render(<TestCase />);

    expect(readsBeforeChildrenRender).toBe(0);
    expect(getBoundingClientRectSpy).toHaveBeenCalled();
    expect(screen.getByTestId('backdrop').getAttribute('style')).toContain('clip-path: polygon(');
  });

  it('applies the cutout after mount and clears it when the cutout becomes null', async () => {
    const { rerender } = await render(<InternalBackdrop data-testid="backdrop" />);

    expect(screen.getByTestId('backdrop').getAttribute('style')).not.toContain('clip-path');

    const cutout = document.createElement('div');
    document.body.appendChild(cutout);

    await rerender(<InternalBackdrop data-testid="backdrop" cutout={cutout} />);
    expect(screen.getByTestId('backdrop').getAttribute('style')).toContain('clip-path: polygon(');

    await rerender(<InternalBackdrop data-testid="backdrop" cutout={null} />);
    expect(screen.getByTestId('backdrop').getAttribute('style')).not.toContain('clip-path');

    cutout.remove();
  });
});
