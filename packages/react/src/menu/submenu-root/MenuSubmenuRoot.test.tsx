import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Menu } from '@base-ui/react/menu';
import { act, screen, waitFor } from '@mui/internal-test-utils';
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

  it('ends the parent search when entering a submenu inside the parent popup', async () => {
    const onClick = vi.fn();

    function App() {
      const parentPopupRef = React.useRef<HTMLDivElement>(null);

      return (
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup ref={parentPopupRef}>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Add to playlist</Menu.SubmenuTrigger>
                  <Menu.Portal container={parentPopupRef}>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item onClick={onClick}>Favorites</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { user } = await render(<App />);
    const submenuTrigger = screen.getByRole('menuitem', { name: 'Add to playlist' });
    await act(async () => submenuTrigger.focus());

    await user.keyboard('add');
    await user.keyboard('[ArrowRight]');

    const item = await screen.findByRole('menuitem', { name: 'Favorites' });
    await waitFor(() => {
      expect(item).toHaveFocus();
    });
    expect(onClick).not.toHaveBeenCalled();

    await user.keyboard('[ArrowLeft]');
    await waitFor(() => expect(submenuTrigger).toHaveFocus());
    expect(screen.queryByRole('menuitem', { name: 'Favorites' })).toBe(null);

    // The parent would otherwise consume Space as part of "Add to playlist".
    await user.keyboard('[Space]');
    const reopenedItem = await screen.findByRole('menuitem', { name: 'Favorites' });
    await waitFor(() => expect(reopenedItem).toHaveFocus());
    await user.keyboard('[Space]');
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
