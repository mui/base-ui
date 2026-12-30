import * as React from 'react';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';

const itemStyle = { width: 120, height: 30 };

export default function AppMenubar() {
  const direction = new URLSearchParams(window.location.search).has('rtl') ? 'rtl' : 'ltr';
  const [printCount, setPrintCount] = React.useState(0);
  return (
    <DirectionProvider direction={direction}>
      <div dir={direction} style={{ padding: '20px 300px', height: 500 }}>
        <Menubar>
          <Menu.Root>
            <Menu.Trigger>File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup dir={direction}>
                  <Menu.Item style={itemStyle}>New</Menu.Item>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger style={itemStyle}>Export</Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner sideOffset={12}>
                        <Menu.Popup dir={direction}>
                          <Menu.Item style={itemStyle}>PDF</Menu.Item>
                          <Menu.Item style={itemStyle}>CSV</Menu.Item>
                          <Menu.Item style={itemStyle}>HTML</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                  <Menu.Item style={itemStyle} onClick={() => setPrintCount((count) => count + 1)}>
                    Print
                  </Menu.Item>
                  <Menu.Item style={itemStyle}>Share</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger>Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item style={itemStyle}>Undo</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>
        <output>Printed {printCount}</output>
      </div>
    </DirectionProvider>
  );
}
