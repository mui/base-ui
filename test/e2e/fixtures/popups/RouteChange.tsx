import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';

export default function RouteChange() {
  const [route, setRoute] = React.useState(1);
  const navigate = () => setRoute(route + 1);
  return (
    <div key={route} style={{ height: '300vh' }}>
      <h1>Page {route}</h1>
      <Dialog.Root>
        <Dialog.Trigger>Open dialog</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup style={{ position: 'fixed', top: 80, left: 80 }}>
            <Dialog.Title>Dialog</Dialog.Title>
            <button type="button" onClick={navigate}>
              Go from dialog
            </button>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <Menu.Root>
        <Menu.Trigger openOnHover delay={0}>
          Open menu
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner sideOffset={16}>
            <Menu.Popup>
              <Menu.Item closeOnClick={false} onClick={navigate}>
                Go from menu
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}
