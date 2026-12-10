import { describe } from 'vitest';
import * as React from 'react';
import { ContextMenu } from '@base-ui/react/context-menu';
import { createRenderer, positionerConformanceTests } from '#test-utils';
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
});
