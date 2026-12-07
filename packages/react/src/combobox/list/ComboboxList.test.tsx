import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { createRenderer, describeConformance } from '#test-utils';
import { act, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';

describe('<Combobox.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Combobox.Root>{node}</Combobox.Root>);
    },
  }));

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

  describe('settling with the query', () => {
    it.each([
      { name: 'single, stale list without the selection', multiple: false, query: 'co' },
      { name: 'single, stale list with the selection', multiple: false, query: 'd' },
      { name: 'multiple, stale list without the selection', multiple: true, query: 'co' },
      { name: 'multiple, stale list with the selection', multiple: true, query: 'd' },
    ])(
      'restores the selected item when a memoized child renders the items ($name)',
      async ({ multiple, query }) => {
        const fruits = ['apple', 'banana', 'cherry', 'coconut', 'date'];
        const onItemHighlighted = vi.fn();
        const QueryContext = React.createContext('');

        const Results = React.memo(function Results() {
          const currentQuery = React.useContext(QueryContext);
          return fruits
            .filter((fruit) => fruit.includes(currentQuery))
            .map((fruit) => (
              <Combobox.Item key={fruit} value={fruit}>
                {fruit}
              </Combobox.Item>
            ));
        });

        const list = (
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Input data-testid="input" />
                <Combobox.List>
                  <Results />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        );

        function MemoizedResultsCombobox() {
          const [inputValue, setInputValue] = React.useState('');
          return (
            <QueryContext.Provider value={inputValue}>
              <Combobox.Root
                multiple={multiple}
                defaultValue={multiple ? ['date'] : 'date'}
                inputValue={inputValue}
                onInputValueChange={setInputValue}
                onItemHighlighted={onItemHighlighted}
              >
                <Combobox.Trigger data-testid="trigger" />
                {list}
              </Combobox.Root>
            </QueryContext.Provider>
          );
        }

        const { user } = await render(<MemoizedResultsCombobox />);
        await user.click(screen.getByTestId('trigger'));
        await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
        const input = screen.getByTestId('input');
        await user.type(input, query);
        expect(screen.queryByRole('option', { name: 'apple' })).toBe(null);
        onItemHighlighted.mockClear();

        await user.clear(input);
        await flushMicrotasks();

        expect(
          onItemHighlighted.mock.calls.map(([value, details]) => [value, details.index]),
        ).toEqual([['date', 4]]);
      },
    );
  });
});
