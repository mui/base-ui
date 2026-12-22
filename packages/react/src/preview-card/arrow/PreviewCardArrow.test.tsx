import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { PreviewCard } from '@base-ui/react/preview-card';
import { arrowConformanceTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';

describe('<PreviewCard.Arrow />', () => {
  const { render } = createRenderer();

  arrowConformanceTests(PreviewCard);

  it.skipIf(isJSDOM)('points to the hovered line of a multiline inline trigger', async () => {
    await render(
      <PreviewCard.Root>
        <PreviewCard.Trigger
          data-testid="trigger"
          delay={0}
          style={{ display: 'inline', lineHeight: '20px', pointerEvents: 'none' }}
        >
          Overview
          <br />
          All available options
        </PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner side="bottom">
            <PreviewCard.Popup style={{ width: 200, height: 40 }}>
              <PreviewCard.Arrow data-testid="arrow" style={{ width: 10, height: 10 }} />
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const lines = trigger.getClientRects();
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0].width).toBeLessThan(trigger.getBoundingClientRect().width);

    const clientX = lines[0].left + lines[0].width / 2;
    const clientY = lines[0].top + lines[0].height / 2;
    fireEvent.mouseEnter(trigger, { clientX, clientY });
    fireEvent.mouseMove(trigger, { clientX, clientY });

    const arrow = await screen.findByTestId('arrow');
    await waitFor(() => {
      const rect = arrow.getBoundingClientRect();
      expect(Math.abs(rect.left + rect.width / 2 - clientX)).toBeLessThanOrEqual(2);
    });
  });

  describeConformance(<PreviewCard.Arrow />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <PreviewCard.Root open>
          <PreviewCard.Portal>
            <PreviewCard.Positioner>
              <PreviewCard.Popup>{node}</PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>,
      );
    },
  }));
});
