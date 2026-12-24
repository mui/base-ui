import { expect, it } from 'vitest';
import { screen, waitFor } from '@mui/internal-test-utils';
import type { Tooltip } from '@base-ui/react/tooltip';
import type { Popover } from '@base-ui/react/popover';
import type { PreviewCard } from '@base-ui/react/preview-card';
import { createRenderer, isJSDOM } from '#test-utils';

export function arrowConformanceTests(Parts: typeof Tooltip | typeof Popover | typeof PreviewCard) {
  const { render } = createRenderer();

  function TestArrow({
    arrowPadding,
    triggerWidth = 20,
    atBottom = false,
    align,
  }: {
    arrowPadding?: number;
    triggerWidth?: number;
    atBottom?: boolean;
    align?: 'start' | 'end';
  }) {
    return (
      <div style={{ position: 'fixed', [atBottom ? 'bottom' : 'top']: 0, left: align ? 200 : 0 }}>
        <Parts.Root open>
          <Parts.Trigger style={{ display: 'inline-block', width: triggerWidth, height: 40 }}>
            ?
          </Parts.Trigger>
          <Parts.Portal>
            <Parts.Positioner side="bottom" align={align} arrowPadding={arrowPadding}>
              <Parts.Popup style={{ width: 200, height: 40 }}>
                <Parts.Arrow data-testid="arrow" style={{ width: 10, height: 10 }} />
              </Parts.Popup>
            </Parts.Positioner>
          </Parts.Portal>
        </Parts.Root>
      </div>
    );
  }

  it('is hidden from assistive technology and exposes the open state and side', async () => {
    await render(<TestArrow />);

    const arrow = screen.getByTestId('arrow');

    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow).toHaveAttribute('data-side', 'bottom');
    expect(arrow).toHaveAttribute('data-open');
  });

  it.skipIf(isJSDOM)(
    'mirrors the resolved side when the popup flips above the trigger',
    async () => {
      await render(<TestArrow atBottom />);

      const arrow = screen.getByTestId('arrow');
      await waitFor(() => expect(arrow).toHaveAttribute('data-side', 'top'));
    },
  );

  it.skipIf(isJSDOM)('is marked uncentered when it cannot point at the anchor', async () => {
    await render(<TestArrow arrowPadding={40} />);

    expect(screen.getByTestId('arrow')).toHaveAttribute('data-uncentered');
  });

  it.skipIf(isJSDOM).each([{ align: 'start' as const }, { align: 'end' as const }])(
    'moves a popup aligned to the $align of a narrow anchor so that it points at the center',
    async ({ align }) => {
      await render(<TestArrow align={align} arrowPadding={20} />);

      const anchor = screen.getByText('?').getBoundingClientRect();
      const arrow = screen.getByTestId('arrow');
      await waitFor(() => {
        const { left, width } = arrow.getBoundingClientRect();
        expect(left + width / 2).toBeCloseTo(anchor.left + anchor.width / 2, 0);
      });
      expect(arrow).not.toHaveAttribute('data-uncentered');
      // Aligned to the edge, the popup would keep the arrow away from the center.
      const popup = arrow.parentElement!.getBoundingClientRect();
      const offset = align === 'start' ? anchor.left - popup.left : popup.right - anchor.right;
      expect(offset).toBeCloseTo(15, 0);
    },
  );

  it.skipIf(isJSDOM)('is not marked uncentered when it can point at the anchor', async () => {
    await render(<TestArrow arrowPadding={0} triggerWidth={200} />);

    expect(screen.getByTestId('arrow')).not.toHaveAttribute('data-uncentered');
  });
}
