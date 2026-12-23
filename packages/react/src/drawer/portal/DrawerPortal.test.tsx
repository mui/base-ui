import { describe } from 'vitest';
import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { createRenderer } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Drawer.Portal />', () => {
  const { render } = createRenderer();

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Drawer.Root open>
        <Drawer.Portal {...props.portal}>
          <Drawer.Viewport>
            <Drawer.Popup data-testid="popup">{props.children}</Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    ),
  });
});
