import { describe } from 'vitest';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import { createRenderer, describeConformance } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Popover.Portal />', () => {
  const { render } = createRenderer();

  describeConformance(<Popover.Portal />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Popover.Root open>{node}</Popover.Root>);
    },
  }));

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Popover.Root open>
        <Popover.Portal {...props.portal}>
          <Popover.Positioner>
            <Popover.Popup data-testid="popup">{props.children}</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
  });
});
