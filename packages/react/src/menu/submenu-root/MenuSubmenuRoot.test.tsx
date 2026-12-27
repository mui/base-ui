import { beforeEach, describe } from 'vitest';
import { Menu } from '@base-ui/react/menu';
import {
  createRenderer,
  popupConformanceTests,
  popupDismissConformanceTests,
  resetBrowserPointer,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';

describe('<Menu.SubmenuRoot />', () => {
  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Menu.Root open>
        {/* The submenu trigger renders in the parent menu, so it shares the submenu's container.
            Without one, the parent still has to render the submenu. */}
        <Menu.Portal container={props.portal?.container ?? undefined}>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot {...props.root}>
                {/* The suite hovers the trigger on its way to pressing it. */}
                <Menu.SubmenuTrigger openOnHover={false} {...props.trigger}>
                  Open menu
                </Menu.SubmenuTrigger>
                <Menu.Portal {...props.portal}>
                  <Menu.Positioner>
                    {/* Focus returning to the submenu trigger highlights it in the parent menu,
                        an update that can land after a test ends. */}
                    <Menu.Popup finalFocus={false} {...props.popup}>
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'menu',
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
    // Each instance opens its own parent menu, which takes focus and so closes the submenu of the
    // other one.
    opensAlongsideOtherInstances: false,
  });
});
