import { expect, vi, describe, it } from 'vitest';
import { Combobox } from '@base-ui/react/combobox';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { createRenderer, describeConformance } from '#test-utils';
import { act, screen } from '@mui/internal-test-utils';

describe('<Combobox.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Combobox.Root>{node}</Combobox.Root>);
    },
  }));

  describe('prop: id', () => {
    it('keeps the generated id when undefined', async () => {
      await render(
        <Combobox.Root defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List id={undefined}>
                  <Combobox.Item value="a">a</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const list = screen.getByRole('listbox');
      expect(list.id).not.toBe('');
      expect(screen.getByTestId('input')).toHaveAttribute('aria-controls', list.id);
    });
  });

  it('sets role=listbox and aria-multiselectable in multiple mode', async () => {
    await render(
      <Combobox.Root multiple defaultOpen>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const list = screen.getByRole('listbox');
    expect(list).toHaveAttribute('aria-multiselectable', 'true');
  });

  it('sets aria-readonly on the listbox when the root is readOnly', async () => {
    await render(
      <Combobox.Root readOnly defaultOpen>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    expect(screen.getByRole('listbox')).toHaveAttribute('aria-readonly', 'true');
  });

  it('does not set aria-readonly on the grid when the root is readOnly', async () => {
    await render(
      <Combobox.Root readOnly defaultOpen grid>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Row>
                  <Combobox.Item value="a">a</Combobox.Item>
                </Combobox.Row>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    // `aria-readonly` on a grid describes cell editability, so the combobox carries the state.
    expect(screen.getByRole('grid')).not.toHaveAttribute('aria-readonly');
    expect(screen.getByTestId('input')).toHaveAttribute('aria-readonly', 'true');
  });

  it('does not set aria-readonly on the listbox by default', async () => {
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-readonly');
  });

  it('sets aria-readonly on the Autocomplete listbox when the root is readOnly', async () => {
    await render(
      <Autocomplete.Root readOnly defaultOpen>
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                <Autocomplete.Item value="a">a</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    expect(screen.getByRole('listbox')).toHaveAttribute('aria-readonly', 'true');
  });

  it('does not prevent Enter when no item is highlighted', async () => {
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const list = screen.getByRole('listbox');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => list.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  });

  it('selects the highlighted item with Enter', async () => {
    const onValueChange = vi.fn();
    const { user } = await render(
      <Combobox.Root defaultOpen onValueChange={onValueChange}>
        <Combobox.Input />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{ArrowDown}');

    const list = screen.getByRole('listbox');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => list.dispatchEvent(event));

    expect(onValueChange).toHaveBeenCalledWith('a', expect.anything());
  });

  it.each([{ disabled: true }, { readOnly: true }])(
    'ignores Enter when interaction is disabled: %o',
    async (rootProps) => {
      const onValueChange = vi.fn();
      await render(
        <Combobox.Root defaultOpen onValueChange={onValueChange} {...rootProps}>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="a">a</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const list = screen.getByRole('listbox');
      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });
      await act(async () => list.dispatchEvent(event));

      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  describe('data-empty', () => {
    it.each([
      {
        name: 'Combobox',
        element: (
          <Combobox.Root defaultOpen>
            <Combobox.List data-testid="list">
              <Combobox.Item value="a">a</Combobox.Item>
            </Combobox.List>
          </Combobox.Root>
        ),
      },
      {
        name: 'Autocomplete',
        element: (
          <Autocomplete.Root defaultOpen>
            <Autocomplete.List data-testid="list">
              <Autocomplete.Item value="a">a</Autocomplete.Item>
            </Autocomplete.List>
          </Autocomplete.Root>
        ),
      },
    ])('is not set on a $name list with JSX items and no items prop', async ({ element }) => {
      await render(element);

      expect(screen.getByRole('option')).toBeVisible();
      expect(screen.getByTestId('list')).not.toHaveAttribute('data-empty');
    });

    it('is set when the JSX items are removed', async () => {
      function App({ showItem }: { showItem: boolean }) {
        return (
          <Combobox.Root defaultOpen>
            <Combobox.List data-testid="list">
              {showItem && <Combobox.Item value="a">a</Combobox.Item>}
            </Combobox.List>
          </Combobox.Root>
        );
      }

      const { setProps } = await render(<App showItem />);
      expect(screen.getByTestId('list')).not.toHaveAttribute('data-empty');

      await setProps({ showItem: false });
      expect(screen.queryByRole('option')).toBe(null);
      expect(screen.getByTestId('list')).toHaveAttribute('data-empty');
    });

    it('follows the items prop when it is provided', async () => {
      await render(
        <Combobox.Root defaultOpen items={[]}>
          <Combobox.List data-testid="list">
            <Combobox.Item value="a">a</Combobox.Item>
          </Combobox.List>
        </Combobox.Root>,
      );

      expect(screen.getByTestId('list')).toHaveAttribute('data-empty');
    });
  });
});
