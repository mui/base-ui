import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Select } from '@base-ui/react/select';

export default function DrawerSettings() {
  const [log, setLog] = React.useState<string[]>([]);
  return (
    <div style={{ height: '300vh' }}>
      <style>
        {`.drawer { transition: transform 200ms; position: fixed; inset: 0 0 0 auto; width: 320px; }
        .drawer[data-starting-style], .drawer[data-ending-style] { transform: translateX(100%); }`}
      </style>
      <Drawer.Root
        swipeDirection="right"
        onOpenChangeComplete={(open) => {
          const { transform } = getComputedStyle(
            document.querySelector('.drawer') ?? document.body,
          );
          const settled = open ? transform === 'none' || transform.endsWith(' 0, 0)') : true;
          setLog((prev) => [...prev, `${open ? 'opened' : 'closed'}${settled ? '' : ' early'}`]);
        }}
      >
        <Drawer.Trigger>Settings</Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup className="drawer">
              <Drawer.Content>
                <Drawer.Title>Trip settings</Drawer.Title>
                <Select.Root items={{ low: 'Low', high: 'High' }} defaultValue="low">
                  <Select.Trigger aria-label="Priority">
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner alignItemWithTrigger={false}>
                      <Select.Popup>
                        <Select.Item value="low">Low</Select.Item>
                        <Select.Item value="high">High</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
                <Menu.Root>
                  <Menu.Trigger>More</Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>Archive</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
                <Popover.Root>
                  <Popover.Trigger>Notes</Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup>
                        <Popover.Title>Add a note</Popover.Title>
                        <input aria-label="Note" />
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
      <output>{log.join(', ')}</output>
    </div>
  );
}
