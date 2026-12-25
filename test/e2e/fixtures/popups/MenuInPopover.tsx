import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';

export default function MenuInPopover() {
  const host = React.useRef<HTMLDialogElement>(null);
  const native = new URLSearchParams(window.location.search).has('native');
  const container = native ? host : undefined;
  const controls = (
    <React.Fragment>
      <Popover.Root>
        <Popover.Trigger>Details</Popover.Trigger>
        <Popover.Portal container={container}>
          <Popover.Positioner>
            <Popover.Popup initialFocus={false}>
              <Menu.Root modal={false}>
                <Menu.Trigger>Actions</Menu.Trigger>
                <Menu.Portal container={container}>
                  <Menu.Positioner side="right">
                    <Menu.Popup>
                      <Menu.Item>Duplicate</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <button type="button">Save</button>
    </React.Fragment>
  );

  if (!native) {
    return controls;
  }

  return (
    <React.Fragment>
      <button type="button" onClick={() => host.current?.showModal()}>
        Open host
      </button>
      <dialog ref={host} style={{ margin: 'auto', overflow: 'visible' }}>
        {controls}
      </dialog>
    </React.Fragment>
  );
}
