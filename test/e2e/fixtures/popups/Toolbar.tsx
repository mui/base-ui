import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { Tooltip } from '@base-ui/react/tooltip';

function Hint(props: { label: string; children: React.ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={props.children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={4}>
          <Tooltip.Popup>{props.label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export default function Toolbar() {
  return (
    <Tooltip.Provider delay={50} closeDelay={0}>
      <div style={{ display: 'flex', gap: 24, padding: 120 }}>
        <Hint label="Make bold">
          <button type="button">B</button>
        </Hint>
        <Popover.Root>
          <Hint label="Pick a color">
            <Popover.Trigger>Color</Popover.Trigger>
          </Hint>
          <Popover.Portal>
            <Popover.Positioner sideOffset={8}>
              <Popover.Popup>
                <input aria-label="Hex" />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </Tooltip.Provider>
  );
}
