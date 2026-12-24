import { describe } from 'vitest';
import * as React from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { createRenderer, describeConformance } from '#test-utils';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Combobox.Portal />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.Portal />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Combobox.Root open>{node}</Combobox.Root>);
    },
  }));

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Combobox.Root open>
        <Combobox.Portal {...props.portal}>
          <Combobox.Positioner>
            <Combobox.Popup data-testid="popup">{props.children}</Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    ),
  });
});
