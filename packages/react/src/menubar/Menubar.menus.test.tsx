import { describe, beforeEach } from 'vitest';
import {
  createRenderer,
  popupConformanceTests,
  popupDismissConformanceTests,
  popupFocusConformanceTests,
  resetBrowserPointer,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { Menubar } from '@base-ui/react/menubar';
import { Menu } from '@base-ui/react/menu';
import { REASONS } from '../internals/reasons';

describe('<Menubar /> menus', () => {
  const { render } = createRenderer();

  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  // Focus returning to a menubar trigger asks to reopen its menu, so the popup tests keep focus
  // where it is when the menu closes.
  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Menubar>
        <Menu.Root {...props.root}>
          <Menu.Trigger {...props.trigger}>Open menu</Menu.Trigger>
          <Menu.Portal {...props.portal}>
            <Menu.Positioner>
              <Menu.Popup finalFocus={false} {...props.popup}>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menubar>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'menu',
    modal: true,
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
  });

  popupFocusConformanceTests({
    render,
    initialFocus: false,
    triggerRole: 'menuitem',
    restoreFocus: 'tabbable',
    createComponent: ({
      children,
      finalFocus,
      open,
      onOpenChange,
      keepMounted,
      'data-testid': testId,
    }) => (
      <Menubar>
        <Menu.Root
          open={open}
          // Focus returning to a menubar trigger asks to reopen its menu, which the parent ignores.
          onOpenChange={(nextOpen, details) => {
            if (details.reason !== REASONS.triggerFocus) {
              onOpenChange?.(nextOpen);
            }
          }}
        >
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal keepMounted={keepMounted}>
            <Menu.Positioner>
              <Menu.Popup data-testid={testId} finalFocus={finalFocus}>
                {children}
                <Menu.Item>Close</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menubar>
    ),
  });
});
