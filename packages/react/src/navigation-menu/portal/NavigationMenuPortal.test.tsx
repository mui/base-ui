import { describe } from 'vitest';
import * as React from 'react';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { createRenderer, describeConformance } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<NavigationMenu.Portal />', () => {
  const { render } = createRenderer();

  describeConformance(<NavigationMenu.Portal />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<NavigationMenu.Root value="item">{node}</NavigationMenu.Root>);
    },
  }));

  portalConformanceTests({
    render,
    childrenBubbleToPortal: false,
    createComponent: (props) => (
      <NavigationMenu.Root value="item">
        <NavigationMenu.List>
          <NavigationMenu.Item value="item">
            <NavigationMenu.Trigger>Item</NavigationMenu.Trigger>
            {/* Nested menus must be rendered in the content, which renders inside the popup. */}
            <NavigationMenu.Content>{props.children}</NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal {...props.portal}>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup data-testid="popup">
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    ),
  });
});
