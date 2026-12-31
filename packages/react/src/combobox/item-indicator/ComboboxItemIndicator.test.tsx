import { describe, it, expect } from 'vitest';
import { Combobox } from '@base-ui/react/combobox';
import { createRenderer, describeConformance } from '#test-utils';
import { screen, waitFor } from '@mui/internal-test-utils';

describe('<Combobox.ItemIndicator />', () => {
  const { render } = createRenderer();

  function TestComponent({ value, keepMounted }: { value: string; keepMounted?: boolean }) {
    return (
      <Combobox.Root value={value} open>
        <Combobox.Input />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">
                  a
                  <Combobox.ItemIndicator keepMounted={keepMounted} data-testid="indicator" />
                </Combobox.Item>
                <Combobox.Item value="b">b</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    );
  }

  describeConformance(<Combobox.ItemIndicator keepMounted />, () => ({
    refInstanceof: window.HTMLSpanElement,
    render(node) {
      return render(
        <Combobox.Root>
          <Combobox.Item>{node}</Combobox.Item>
        </Combobox.Root>,
      );
    },
  }));

  it('hides the indicator when the item comparator returns undefined', async () => {
    await render(
      <Combobox.Root
        value="apple"
        // @ts-expect-error JavaScript comparators can return undefined for a non-match.
        isItemEqualToValue={(item, value) => (item === value ? true : undefined)}
      >
        <Combobox.List>
          <Combobox.Item value="apple">
            Apple
            <Combobox.ItemIndicator data-testid="selected" />
          </Combobox.Item>
          <Combobox.Item value="banana">
            Banana
            <Combobox.ItemIndicator data-testid="unselected" />
          </Combobox.Item>
        </Combobox.List>
      </Combobox.Root>,
    );

    expect(screen.getByTestId('selected')).toHaveAttribute('data-selected');
    expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.queryByTestId('unselected')).toBe(null);
  });

  it('updates a mounted indicator when its item becomes unselected', async () => {
    const { user } = await render(
      <Combobox.Root defaultOpen defaultValue="apple">
        <Combobox.Input />
        <Combobox.Portal keepMounted>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">
                  apple
                  <Combobox.ItemIndicator keepMounted data-testid="apple-indicator" />
                </Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    expect(screen.getByTestId('apple-indicator')).toHaveAttribute('data-selected');

    await user.click(screen.getByRole('option', { name: 'banana' }));

    expect(screen.getByTestId('apple-indicator')).not.toHaveAttribute('data-selected');
  });

  it('mounts only while selected when keepMounted is false', async () => {
    const { setProps } = await render(<TestComponent value="b" />);

    expect(screen.queryByTestId('indicator')).toBe(null);

    await setProps({ value: 'a' });

    const indicator = screen.getByTestId('indicator');
    expect(indicator).toHaveAttribute('data-selected');
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(indicator).not.toHaveAttribute('selected');

    await setProps({ value: 'b' });

    expect(screen.queryByTestId('indicator')).toBe(null);

    await setProps({ value: 'a' });

    expect(screen.getByTestId('indicator')).toHaveAttribute('data-selected');
  });

  it('preserves the kept-mounted element across selection changes', async () => {
    const { setProps } = await render(<TestComponent value="b" keepMounted />);
    const indicator = screen.getByTestId('indicator');

    expect(indicator).not.toHaveAttribute('data-selected');
    // Styles hide it instead, so they can animate it.
    expect(indicator).not.toHaveAttribute('hidden');

    await setProps({ value: 'a' });

    expect(screen.getByTestId('indicator')).toBe(indicator);
    expect(indicator).toHaveAttribute('data-selected');

    await setProps({ value: 'b' });

    expect(screen.getByTestId('indicator')).toBe(indicator);
    expect(indicator).not.toHaveAttribute('data-selected');
    await waitFor(() => {
      expect(indicator).not.toHaveAttribute('data-ending-style');
    });
    expect(indicator).not.toHaveAttribute('hidden');

    await setProps({ value: 'a' });

    expect(screen.getByTestId('indicator')).toBe(indicator);
    expect(indicator).toHaveAttribute('data-selected');
  });
});
