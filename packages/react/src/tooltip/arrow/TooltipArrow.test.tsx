import { describe } from 'vitest';
import { Tooltip } from '@base-ui/react/tooltip';
import { arrowConformanceTests, createRenderer, describeConformance } from '#test-utils';

describe('<Tooltip.Arrow />', () => {
  const { render } = createRenderer();

  arrowConformanceTests(Tooltip);

  describeConformance(<Tooltip.Arrow />, () => ({
    refInstanceof: window.Element,
    render(node) {
      return render(
        <Tooltip.Root open>
          <Tooltip.Portal>
            <Tooltip.Positioner>
              <Tooltip.Popup>{node}</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>,
      );
    },
  }));
});
