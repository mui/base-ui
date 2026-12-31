import { describe } from 'vitest';
import * as React from 'react';
import { Select } from '@base-ui/react/select';
import { createRenderer, describeConformance } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Select.Portal />', () => {
  const { render } = createRenderer();

  describeConformance(<Select.Portal />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Select.Root open>{node}</Select.Root>);
    },
  }));

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Select.Root open>
        <Select.Portal {...props.portal}>
          <Select.Positioner>
            <Select.Popup data-testid="popup">{props.children}</Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ),
  });
});
