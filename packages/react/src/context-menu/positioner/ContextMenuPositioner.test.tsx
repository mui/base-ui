import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { ContextMenu } from '@base-ui/react/context-menu';
import { fireEvent, screen } from '@mui/internal-test-utils';
import {
  createRenderer,
  isJSDOM,
  positionerConformanceTests,
  waitForPositioned,
} from '#test-utils';
import type { PositionerTestComponentProps } from '../../../test/positionerConformanceTests';

// A context menu is anchored to the pointer and aligned to its start by default. The suite measures
// a popup centered on an element, so it's anchored to the trigger and centered.
function AnchoredContextMenu(props: PositionerTestComponentProps) {
  const { root, trigger, positioner, popup } = props;
  const anchorRef = React.useRef<HTMLDivElement>(null);
  return (
    <ContextMenu.Root {...root}>
      <ContextMenu.Trigger ref={anchorRef} {...trigger} />
      <ContextMenu.Portal>
        <ContextMenu.Positioner anchor={anchorRef} align="center" {...positioner}>
          <ContextMenu.Popup {...popup} />
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

describe('<ContextMenu.Positioner />', () => {
  const { render } = createRenderer();

  positionerConformanceTests({
    render,
    // A context menu shifts across the point it opened at instead of flipping away from it.
    flipsSide: false,
    createComponent: (props) => <AnchoredContextMenu {...props} />,
  });

  it.skipIf(isJSDOM)('keeps the first item of a tall menu in view at 200% CSS zoom', async () => {
    const docEl = document.documentElement;
    const previousZoom = docEl.style.zoom;

    try {
      docEl.style.zoom = '2';
      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger style={{ position: 'fixed', inset: 0 }}>Area</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner data-testid="positioner">
              <ContextMenu.Popup
                style={{ maxHeight: 'var(--available-height)', overflowY: 'auto' }}
              >
                <ContextMenu.Item>First</ContextMenu.Item>
                <ContextMenu.Item style={{ height: '200vh' }}>Last</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByText('Area');
      fireEvent.contextMenu(trigger, {
        button: 2,
        clientX: 40,
        clientY: docEl.clientHeight * 0.75,
      });
      await waitForPositioned(await screen.findByTestId('positioner'));
      const first = screen.getByText('First').getBoundingClientRect();
      expect(first.top).toBeGreaterThanOrEqual(0);
      expect(first.bottom).toBeLessThanOrEqual(trigger.getBoundingClientRect().bottom);
    } finally {
      docEl.style.zoom = previousZoom;
    }
  });
});
