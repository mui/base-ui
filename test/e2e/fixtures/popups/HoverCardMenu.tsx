import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';

export default function HoverCardMenu() {
  return (
    <div style={{ padding: 60 }}>
      <Popover.Root>
        <Popover.Trigger openOnHover delay={0} closeDelay={100}>
          Profile
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={12}>
            <Popover.Popup style={{ width: 200, height: 80 }}>
              <Popover.Title>Ada</Popover.Title>
              <Menu.Root modal={false}>
                <Menu.Trigger>Options</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner side="right" sideOffset={40}>
                    <Menu.Popup>
                      <Menu.Item>Mute</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
