import { describe, beforeEach, vi } from 'vitest';
import { Menu } from '@base-ui/react/menu';
import {
  createRenderer,
  popupConformanceTests,
  resetBrowserPointer,
  popupDismissConformanceTests,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { popupListConformanceTests } from '../../../test/popupListConformanceTests';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

describe('<Menu.Root />', () => {
  beforeEach(resetBrowserPointer);

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Menu.Root {...props.root}>
        <Menu.Trigger {...props.trigger}>Open menu</Menu.Trigger>
        <Menu.Portal {...props.portal}>
          <Menu.Positioner>
            <Menu.Popup {...props.popup}>
              <Menu.Item>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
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

  describe('prop: openOnHover', () => {
    const hoverConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Menu.Root {...props.root}>
          <Menu.Trigger openOnHover {...props.trigger}>
            Open menu
          </Menu.Trigger>
          <Menu.Portal {...props.portal}>
            <Menu.Positioner>
              <Menu.Popup {...props.popup}>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      ),
      triggerMouseAction: 'hover',
      modal: false,
    };

    popupConformanceTests(hoverConfig);

    popupDismissConformanceTests({
      ...hoverConfig,
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
  });

  popupListConformanceTests({
    createComponent: ({ root, items, disabledItems, scrollerStyle, itemStyle, onItemClick }) => (
      <Menu.Root {...root}>
        <Menu.Trigger data-testid="trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="popup">
              <Menu.List data-testid="scroller" style={scrollerStyle}>
                {items.map((item) => (
                  <Menu.Item
                    key={item}
                    disabled={disabledItems.includes(item)}
                    style={itemStyle}
                    onClick={onItemClick}
                  >
                    <span>{item}</span>
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    render,
    itemRole: 'menuitem',
    listEnd: 'wrap',
    platformMocked: true,
  });
});
