import { expect, describe, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { createRenderer, describeConformance } from '#test-utils';

describe('<Menu.RadioGroup />', () => {
  const { render } = createRenderer();

  describeConformance(<Menu.RadioGroup />, () => ({
    render: (node) => render(<Menu.Root open>{node}</Menu.Root>),
    refInstanceof: window.HTMLDivElement,
  }));

  it('renders a div with the `group` role', async () => {
    await render(
      <Menu.Root open>
        <Menu.RadioGroup />
      </Menu.Root>,
    );
    expect(screen.getByRole('group')).toBeVisible();
  });
});
