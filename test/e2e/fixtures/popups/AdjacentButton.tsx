import * as React from 'react';
import { Menu } from '@base-ui/react/menu';

export default function AdjacentButton() {
  const [count, setCount] = React.useState(0);
  const size = { width: 36, height: 36 };
  return (
    <div style={{ display: 'flex', gap: 8, padding: 160 }}>
      <Menu.Root modal={false}>
        <Menu.Trigger openOnHover delay={0} closeDelay={0} style={size}>
          File
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={8}>
            <Menu.Popup style={{ width: 140 }}>
              <Menu.Item>Print</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <button type="button" style={size} onClick={() => setCount((value) => value + 1)}>
        {count}
      </button>
    </div>
  );
}
