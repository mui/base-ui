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

  it('inherits disabled state from ancestor menus and updates when toggled', async () => {
    const onItemClick = vi.fn();
    const onNestedItemClick = vi.fn();

    function App({ disabled }: { disabled: boolean }) {
      return (
        <Menu.Root open disabled={disabled}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot open>
                  <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item data-testid="item" onClick={onItemClick}>
                          Item
                        </Menu.Item>
                        <Menu.CheckboxItem data-testid="checkbox-item">
                          Checkbox item
                        </Menu.CheckboxItem>
                        <Menu.RadioGroup data-testid="radio-group">
                          <Menu.RadioItem data-testid="radio-item" value="a">
                            Radio item
                          </Menu.RadioItem>
                        </Menu.RadioGroup>
                        <Menu.SubmenuRoot open>
                          <Menu.SubmenuTrigger data-testid="nested-submenu-trigger">
                            Even more
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup>
                                <Menu.Item data-testid="nested-item" onClick={onNestedItemClick}>
                                  Nested item
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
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

    const { setProps, user } = await render(<App disabled />);

    const submenuTrigger = screen.getByTestId('submenu-trigger');
    const item = screen.getByTestId('item');
    const checkboxItem = screen.getByTestId('checkbox-item');
    const radioGroup = screen.getByTestId('radio-group');
    const radioItem = screen.getByTestId('radio-item');
    const nestedSubmenuTrigger = screen.getByTestId('nested-submenu-trigger');
    const nestedItem = screen.getByTestId('nested-item');

    expect(submenuTrigger).toHaveAttribute('data-disabled');
    expect(item).toHaveAttribute('data-disabled');
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(checkboxItem).toHaveAttribute('data-disabled');
    expect(radioGroup).toHaveAttribute('data-disabled');
    expect(radioGroup).toHaveAttribute('aria-disabled', 'true');
    expect(radioItem).toHaveAttribute('data-disabled');
    expect(nestedSubmenuTrigger).toHaveAttribute('data-disabled');
    expect(nestedItem).toHaveAttribute('data-disabled');

    await user.click(item);
    await user.click(nestedItem);
    expect(onItemClick).not.toHaveBeenCalled();
    expect(onNestedItemClick).not.toHaveBeenCalled();

    await setProps({ disabled: false });

    expect(submenuTrigger).not.toHaveAttribute('data-disabled');
    expect(item).not.toHaveAttribute('data-disabled');
    expect(checkboxItem).not.toHaveAttribute('data-disabled');
    expect(radioGroup).not.toHaveAttribute('data-disabled');
    expect(radioItem).not.toHaveAttribute('data-disabled');
    expect(nestedSubmenuTrigger).not.toHaveAttribute('data-disabled');
    expect(nestedItem).not.toHaveAttribute('data-disabled');

    await user.click(item);
    await user.click(nestedItem);
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onNestedItemClick).toHaveBeenCalledTimes(1);

    await setProps({ disabled: true });

    expect(item).toHaveAttribute('data-disabled');
    expect(nestedSubmenuTrigger).toHaveAttribute('data-disabled');
    expect(nestedItem).toHaveAttribute('data-disabled');
  });

  describe('prop: disabled', () => {
    it('disables its own items and nested submenu items without disabling parent items', async () => {
      const onParentClick = vi.fn();
      const onSubmenuClick = vi.fn();
      const onNestedClick = vi.fn();

      const { user } = await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item data-testid="parent-item" onClick={onParentClick}>
                  Parent item
                </Menu.Item>
                <Menu.SubmenuRoot open disabled>
                  <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item data-testid="submenu-item" onClick={onSubmenuClick}>
                          Submenu item
                        </Menu.Item>
                        <Menu.SubmenuRoot open>
                          <Menu.SubmenuTrigger data-testid="nested-trigger">
                            Even more
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup>
                                <Menu.Item data-testid="nested-item" onClick={onNestedClick}>
                                  Nested item
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const parentItem = screen.getByTestId('parent-item');
      const submenuItem = screen.getByTestId('submenu-item');
      const nestedTrigger = screen.getByTestId('nested-trigger');
      const nestedItem = screen.getByTestId('nested-item');

      expect(parentItem).not.toHaveAttribute('data-disabled');
      expect(submenuItem).toHaveAttribute('data-disabled');
      expect(nestedTrigger).toHaveAttribute('data-disabled');
      expect(nestedItem).toHaveAttribute('data-disabled');

      await user.click(submenuItem);
      await user.click(nestedItem);
      expect(onSubmenuClick).not.toHaveBeenCalled();
      expect(onNestedClick).not.toHaveBeenCalled();

      await user.click(parentItem);
      expect(onParentClick).toHaveBeenCalledTimes(1);
    });
  });
});
