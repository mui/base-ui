import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';

export default function OutsideField() {
  const target = React.useRef<HTMLButtonElement>(null);
  const finalFocus = new URLSearchParams(window.location.search).has('final') ? target : undefined;
  return (
    <div style={{ display: 'flex', gap: 40 }}>
      <Popover.Root>
        <Popover.Trigger>Popover</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup data-testid="popup" finalFocus={finalFocus}>
              <input aria-label="Name" />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Menu.Root modal={false}>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="popup" finalFocus={finalFocus}>
              <Menu.Item>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Select.Root modal={false} items={{ low: 'Low' }} defaultValue="low">
        <Select.Trigger>Select</Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup data-testid="popup" finalFocus={finalFocus}>
              <Select.Item value="low">Low</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      <input aria-label="Outside" />
      <button type="button" ref={target}>
        Final
      </button>
    </div>
  );
}
