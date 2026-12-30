import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { Menu } from '@base-ui/react/menu';

export default function FrameMenu() {
  const [body, setBody] = React.useState<HTMLElement | null>(null);
  return (
    <React.Fragment>
      <iframe
        title="Menu host"
        srcDoc="<!doctype html><body></body>"
        style={{ width: 400, height: 280 }}
        onLoad={(event) => setBody(event.currentTarget.contentDocument?.body ?? null)}
      />
      {body &&
        ReactDOM.createPortal(
          <Menu.Root modal={false}>
            <Menu.Trigger openOnHover delay={0}>
              Actions
            </Menu.Trigger>
            <Menu.Portal container={body}>
              <Menu.Positioner sideOffset={16}>
                <Menu.Popup>
                  <Menu.Item>Duplicate</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
          body,
        )}
    </React.Fragment>
  );
}
