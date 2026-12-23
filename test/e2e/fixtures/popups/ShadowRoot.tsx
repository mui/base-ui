import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';

export default function ShadowRoot() {
  const [root, setRoot] = React.useState<ShadowRoot | null>(null);
  return (
    <React.Fragment>
      <div
        ref={(host) => {
          if (host) {
            setRoot(host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
          }
        }}
      />
      {root &&
        ReactDOM.createPortal(
          <Popover.Root>
            <Popover.Trigger>Details</Popover.Trigger>
            <Popover.Portal container={root}>
              <Popover.Positioner>
                <Popover.Popup>
                  <input aria-label="Note" />
                  <Menu.Root modal={false}>
                    <Menu.Trigger>Actions</Menu.Trigger>
                    <Menu.Portal container={root}>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item>Copy</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>,
          root,
        )}
      <button type="button" style={{ position: 'fixed', top: 300, left: 300 }}>
        Outside
      </button>
    </React.Fragment>
  );
}
