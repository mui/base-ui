import * as React from 'react';
import { expect, describe, it } from 'vitest';
import { Select } from '@base-ui/react/select';
import { screen } from '@mui/internal-test-utils';
import { createRenderer, describeConformance } from '#test-utils';

describe('<Select.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Select.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Select.Root open>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>{node}</Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
    },
  }));

  it.each([
    { name: 'select', filterable: false },
    { name: 'filterable select', filterable: true },
  ])('has data-readonly only while the $name is readOnly', async ({ filterable }) => {
    const Wrapper = filterable ? Select.FilterProvider : React.Fragment;

    function App({ readOnly }: { readOnly: boolean }) {
      return (
        <Wrapper>
          <Select.Root open readOnly={readOnly}>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {filterable && <Select.Input aria-label="Filter" />}
                  <Select.List data-testid="list" />
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Wrapper>
      );
    }

    const { setProps } = await render(<App readOnly />);

    const list = screen.getByTestId('list');
    expect(list).toHaveAttribute('data-readonly', '');

    await setProps({ readOnly: false });
    expect(list).not.toHaveAttribute('data-readonly');
  });
});
