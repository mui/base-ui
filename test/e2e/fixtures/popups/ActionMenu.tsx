import * as React from 'react';
import { Menu } from '@base-ui/react/menu';

export default function ActionMenu() {
  const [chosen, setChosen] = React.useState('nothing');
  return (
    <React.Fragment>
      <Menu.Root>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              {['Copy', 'Move', 'Rename'].map((action) => (
                <Menu.Item key={action} onClick={() => setChosen(action)}>
                  {action}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <output>Chose {chosen}</output>
    </React.Fragment>
  );
}
