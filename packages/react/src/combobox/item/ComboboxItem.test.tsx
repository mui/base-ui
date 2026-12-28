import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { Combobox } from '@base-ui/react/combobox';
import { fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, hoverItem, isJSDOM } from '#test-utils';
import { useComboboxRootContext } from '../root/ComboboxRootContext';

describe('<Combobox.Item />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.Item />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Combobox.Root>{node}</Combobox.Root>);
    },
  }));

  describe('prop: id', () => {
    it('keeps the generated id when undefined', async () => {
      const { user } = await render(
        <Combobox.Root>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="one" {...{ id: undefined }}>
                    one
                  </Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
      await user.keyboard('{ArrowDown}');

      const option = screen.getByRole('option', { name: 'one' });
      await waitFor(() => expect(option).toHaveAttribute('data-highlighted'));
      expect(option.id).not.toBe('');
      expect(input).toHaveAttribute('aria-activedescendant', option.id);
    });
  });

  it('selects item and closes in single mode', async () => {
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    fireEvent.click(screen.getByRole('option', { name: 'two' }));
    await flushMicrotasks();

    expect(input).toHaveValue('two');
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  describe('prop: onClick', () => {
    it('calls onClick when clicked with a pointer', async () => {
      const handleClick = vi.fn();
      const { user } = await render(
        <Combobox.Root items={['apple', 'banana']} openOnInputClick>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item} onClick={handleClick}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);

      const option = screen.getByRole('option', { name: 'banana' });
      await user.click(option);

      expect(handleClick.mock.calls.length).toBe(1);
    });

    it('calls onClick when selected with Enter key (via root interaction)', async () => {
      const handleClick = vi.fn();
      const { user } = await render(
        <Combobox.Root items={['one', 'two']} openOnInputClick>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item} onClick={handleClick}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));

      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      expect(handleClick.mock.calls.length).toBe(1);
    });

    it('does not select the item when onClick prevents Base UI handler', async () => {
      const handleClick = vi.fn((event) => event.preventBaseUIHandler());
      const { user } = await render(
        <Combobox.Root defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="one" onClick={handleClick}>
                    one
                  </Combobox.Item>
                  <Combobox.Item value="two">two</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const option = screen.getByRole('option', { name: 'one' });
      await user.click(option);
      await flushMicrotasks();

      const input = screen.getByTestId('input');
      expect(handleClick.mock.calls.length).toBe(1);
      expect(input).toHaveValue('');
      expect(screen.queryByRole('listbox')).not.toBe(null);
    });
  });

  it('does not select disabled item', async () => {
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two" disabled>
                  two
                </Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    fireEvent.click(screen.getByRole('option', { name: 'two' }));
    await flushMicrotasks();

    expect(input).toHaveValue('');
  });

  it('inherits the disabled state from the root', async () => {
    const handleClick = vi.fn();

    const { user } = await render(
      <Combobox.Root defaultOpen disabled>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one" onClick={handleClick}>
                  one
                </Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const item = screen.getByRole('option', { name: 'one' });
    expect(item).toHaveAttribute('data-disabled');

    await user.click(item);
    await flushMicrotasks();

    expect(handleClick).not.toHaveBeenCalled();
    expect(screen.getByTestId('input')).toHaveValue('');
  });

  it('Enter selects highlighted item', async () => {
    const { user } = await render(
      <Combobox.Root>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    await user.click(input);
    await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(input).toHaveValue('one'));
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it.skipIf(isJSDOM)('keeps the input focused after selecting an item with touch', async () => {
    const { user } = await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    await user.click(input);
    expect(input).toHaveFocus();

    const option = screen.getByRole('option', { name: 'two' });

    await user.pointer([
      { target: option, keys: '[TouchA>]', pointerName: 'touch' },
      { target: option, keys: '[/TouchA]', pointerName: 'touch' },
    ]);

    await waitFor(() => expect(input).toHaveValue('two'));
    expect(input).toHaveFocus();
  });

  it('prevents default on mousedown so pointer selection does not steal input focus', async () => {
    await render(
      <Combobox.Root defaultOpen>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const option = screen.getByRole('option', { name: 'two' });
    const mouseDown = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    option.dispatchEvent(mouseDown);

    expect(mouseDown.defaultPrevented).toBe(true);
  });

  it('multiple mode toggles selection and stays open', async () => {
    const { user } = await render(
      <Combobox.Root multiple>
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
                <Combobox.Item value="b">b</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    await user.click(input);
    await waitFor(() => {
      expect(screen.getByRole('listbox')).not.toBe(null);
    });

    const a = screen.getByRole('option', { name: 'a' });
    await user.click(a);
    expect(a).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('listbox')).not.toBe(null);

    await user.click(a);
    expect(a).not.toHaveAttribute('aria-selected', 'true');
  });

  it('reflects selected value with aria-selected when reopening', async () => {
    const { user } = await render(
      <Combobox.Root defaultValue="two">
        <Combobox.Input data-testid="input" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="one">one</Combobox.Item>
                <Combobox.Item value="two">two</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    await user.click(input);
    await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'two' })).toHaveAttribute('aria-selected', 'true'),
    );
  });

  describe.skipIf(!isJSDOM)('link handling', () => {
    it('clicking a link inside an item does not select or close (anchor with href)', async () => {
      const { user } = await render(
        <Combobox.Root defaultOpen>
          <Combobox.Input />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item
                    value="one"
                    render={<a href="/somewhere" />}
                    data-testid="link-one"
                  >
                    one
                  </Combobox.Item>
                  <Combobox.Item value="two">two</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      const link = screen.getByTestId('link-one');

      await user.click(link);

      await waitFor(() => expect(input.value).toBe(''));
      expect(screen.queryByRole('listbox')).not.toBe(null);
    });

    it('clicking a hash link inside an item does not select and closes popup (anchor with #hash)', async () => {
      const { user } = await render(
        <Combobox.Root defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="one" render={<a href="#section" />} data-testid="link-hash">
                    one
                  </Combobox.Item>
                  <Combobox.Item value="two">two</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      const link = screen.getByTestId('link-hash');

      await user.click(link);

      await waitFor(() => expect(input.value).toBe(''));
      expect(screen.queryByRole('listbox')).toBe(null);
    });

    it('clicking an anchor without href behaves like normal item (selects and closes)', async () => {
      const { user } = await render(
        <Combobox.Root defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="one" render={<a />} data-testid="anchor-no-href">
                    one
                  </Combobox.Item>
                  <Combobox.Item value="two">two</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(screen.getByTestId('anchor-no-href'));

      await waitFor(() => expect(input.value).toBe('one'));
      expect(screen.queryByRole('listbox')).toBe(null);
    });
  });

  // Virtualized items without an explicit `index` resolve their index from the filtered set
  // (via the dedicated `ComboboxItemVirtualizedIndex` subscriber). Filtering must keep that
  // index fresh, otherwise keyboard highlight/Enter selection targets the wrong filtered item.
  describe('virtualized without explicit index', () => {
    function VirtualizedItems() {
      const items = Combobox.useFilteredItems<string>();
      return items.map((item) => (
        <Combobox.Item key={item} value={item}>
          {item}
        </Combobox.Item>
      ));
    }

    function VirtualizedCombobox() {
      return (
        <Combobox.Root virtualized items={['one', 'two', 'three', 'four', 'five']}>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <VirtualizedItems />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      );
    }

    it('selects the highlighted filtered item with the keyboard after filtering', async () => {
      const { user } = await render(<VirtualizedCombobox />);

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));

      // Narrows the list to items containing "f" ("four", "five"), which sat at full-list
      // indices 3 and 4. The first filtered item is now "four", not "one".
      await user.type(input, 'f');
      await waitFor(() => expect(screen.queryByRole('option', { name: 'one' })).toBe(null));
      expect(screen.getByRole('option', { name: 'four' })).not.toBe(null);

      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      await waitFor(() => expect(input).toHaveValue('four'));
      expect(screen.queryByRole('listbox')).toBe(null);
    });

    it('keeps the ref of an item attached when filtering changes its index', async () => {
      const ref = vi.fn();

      function Items() {
        return Combobox.useFilteredItems<string>().map((item) => (
          <Combobox.Item key={item} value={item} ref={item === 'banana' ? ref : undefined}>
            {item}
          </Combobox.Item>
        ));
      }

      const { user } = await render(
        <Combobox.Root virtualized items={['apple', 'banana']} defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Items />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const banana = screen.getByRole('option', { name: 'banana' });
      expect(banana.id).toMatch(/-1$/);
      ref.mockClear();

      await user.type(screen.getByTestId('input'), 'b');
      await waitFor(() => expect(screen.queryByRole('option', { name: 'apple' })).toBe(null));

      expect(screen.getByRole('option', { name: 'banana' })).toBe(banana);
      expect(banana.id).toMatch(/-0$/);
      expect(ref).not.toHaveBeenCalled();
    });

    it('selects the clicked filtered item after filtering', async () => {
      const { user } = await render(<VirtualizedCombobox />);

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));

      await user.type(input, 'f');
      await waitFor(() => expect(screen.queryByRole('option', { name: 'one' })).toBe(null));

      await user.click(screen.getByRole('option', { name: 'five' }));

      await waitFor(() => expect(input).toHaveValue('five'));
      expect(screen.queryByRole('listbox')).toBe(null);
    });

    it('registers a rendered window at its filtered indexes', async () => {
      function ListRefProbe() {
        const store = useComboboxRootContext();
        const [snapshot, setSnapshot] = React.useState('');

        return (
          <button
            type="button"
            data-testid="refresh-list-ref"
            onClick={() => {
              const list = store.context.listRef.current;
              setSnapshot(
                Array.from(
                  { length: list.length },
                  (_, index) => list[index]?.textContent ?? '',
                ).join('|'),
              );
            }}
          >
            {snapshot}
          </button>
        );
      }

      function WindowedItems() {
        const items = Combobox.useFilteredItems<string>();
        return items.slice(2, 4).map((item) => (
          <Combobox.Item key={item} value={item}>
            {item}
          </Combobox.Item>
        ));
      }

      const { user } = await render(
        <Combobox.Root virtualized items={['one', 'two', 'three', 'four', 'five']}>
          <Combobox.Input data-testid="input" />
          <ListRefProbe />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <WindowedItems />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      await user.click(screen.getByTestId('input'));
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
      fireEvent.click(screen.getByTestId('refresh-list-ref'));

      expect(screen.getByTestId('refresh-list-ref')).toHaveTextContent('||three|four|');
    });

    it('does not register an item missing from the filtered values', async () => {
      const { user } = await render(
        <Combobox.Root virtualized items={['one']} defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item>missing value</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByTestId('input');
      const item = screen.getByRole('option', { name: 'missing value' });

      await user.hover(item);

      expect(input).not.toHaveAttribute('aria-activedescendant');
      expect(item).not.toHaveAttribute('data-highlighted');
      expect(item).not.toHaveAttribute('id');
    });
  });

  describe('virtualized with explicit index', () => {
    function VirtualizedItems() {
      const items = Combobox.useFilteredItems<string>();
      return items.map((item, index) => (
        <Combobox.Item key={item} value={item} index={index}>
          {item}
        </Combobox.Item>
      ));
    }

    it('selects the highlighted filtered item with the keyboard after filtering', async () => {
      const { user } = await render(
        <Combobox.Root virtualized items={['one', 'two', 'three']}>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <VirtualizedItems />
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));

      await user.type(input, 't');
      await waitFor(() => expect(screen.queryByRole('option', { name: 'one' })).toBe(null));

      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      await waitFor(() => expect(input).toHaveValue('two'));
      expect(screen.queryByRole('listbox')).toBe(null);
    });
  });

  describe('changing how items are indexed at runtime', () => {
    const fruits = ['apple', 'banana', 'cherry'];

    function Fruits(props: { virtualized: boolean; indexed: boolean }) {
      return (
        <Combobox.Root virtualized={props.virtualized} items={fruits} defaultValue="banana">
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {fruits.map((fruit, index) => (
                    <Combobox.Item
                      key={fruit}
                      value={fruit}
                      index={props.indexed ? index : undefined}
                    >
                      {fruit}
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      );
    }

    it.each([
      {
        name: 'virtualized turns on without an index',
        from: { virtualized: false, indexed: false },
        to: { virtualized: true, indexed: false },
      },
      {
        name: 'virtualized turns off without an index',
        from: { virtualized: true, indexed: false },
        to: { virtualized: false, indexed: false },
      },
      {
        name: 'virtualized turns on with an index',
        from: { virtualized: false, indexed: true },
        to: { virtualized: true, indexed: true },
      },
      {
        name: 'virtualized turns off with an index',
        from: { virtualized: true, indexed: true },
        to: { virtualized: false, indexed: true },
      },
      {
        name: 'a virtualized item gains an index',
        from: { virtualized: true, indexed: false },
        to: { virtualized: true, indexed: true },
      },
      {
        name: 'a virtualized item loses its index',
        from: { virtualized: true, indexed: true },
        to: { virtualized: true, indexed: false },
      },
      {
        name: 'a non-virtualized item gains an index',
        from: { virtualized: false, indexed: false },
        to: { virtualized: false, indexed: true },
      },
      {
        name: 'a non-virtualized item loses its index',
        from: { virtualized: false, indexed: true },
        to: { virtualized: false, indexed: false },
      },
    ])('keeps selection and highlight working when $name', async ({ from, to }) => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const { user, setProps } = await render(<Fruits {...from} />);

      const input = screen.getByTestId('input');
      await user.click(input);
      await waitFor(() =>
        expect(screen.getByRole('option', { name: 'banana' })).toHaveAttribute(
          'aria-selected',
          'true',
        ),
      );

      await setProps(to);
      await flushMicrotasks();

      expect(consoleError).not.toHaveBeenCalled();
      expect(screen.getByRole('option', { name: 'banana' })).toHaveAttribute(
        'aria-selected',
        'true',
      );

      const cherry = screen.getByRole('option', { name: 'cherry' });
      await hoverItem(user, cherry);
      await waitFor(() => expect(cherry).toHaveAttribute('data-highlighted'));
      expect(input).toHaveAttribute('aria-activedescendant', cherry.id);

      await user.keyboard('{ArrowUp}');
      await waitFor(() =>
        expect(screen.getByRole('option', { name: 'banana' })).toHaveAttribute('data-highlighted'),
      );
      expect(cherry).not.toHaveAttribute('data-highlighted');

      await user.keyboard('{ArrowUp}{Enter}');
      await waitFor(() => expect(input).toHaveValue('apple'));
      expect(consoleError).not.toHaveBeenCalled();
    });
  });

  // A keystroke that doesn't change which items match must not re-render the items that stay
  // mounted. Items used to re-render on every keystroke because they subscribed to the
  // derived-items context, whose identity changes per keystroke. This guards the split that keeps
  // the common (non-virtualized) path off that context so `React.memo` on `<Combobox.Item>` can
  // bail.
  describe('item re-renders on keystroke', () => {
    it('does not re-render still-mounted items when filtering keeps the same membership', async () => {
      const items = ['apple', 'apricot', 'avocado'];
      const renderSpy = vi.fn();

      const LoggingItem = React.forwardRef(function LoggingItem(
        props: any,
        ref: React.ForwardedRef<HTMLDivElement>,
      ) {
        const { state, ...other } = props;
        renderSpy();
        return <div {...other} ref={ref} />;
      });

      // Stable `render` element per item so `React.memo` can bail: a fresh element each render
      // would change the `render` prop identity and force a re-render regardless of the
      // optimization under test (`value` and the string children are already stable).
      const renderByItem = new Map(items.map((item) => [item, <LoggingItem />] as const));

      await render(
        <Combobox.Root items={items} defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item} render={renderByItem.get(item)}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
      expect(screen.getAllByRole('option')).toHaveLength(3);

      renderSpy.mockClear();

      // "a" matches all three items, so the filtered set is unchanged and every item stays mounted.
      fireEvent.change(screen.getByTestId('input'), { target: { value: 'a' } });

      await waitFor(() => expect(screen.getByTestId('input')).toHaveValue('a'));
      expect(screen.getAllByRole('option')).toHaveLength(3);

      expect(renderSpy).not.toHaveBeenCalled();
    });

    it('does not re-render virtualized items that provide an index', async () => {
      const items = ['apple', 'apricot', 'avocado'];
      const renderSpy = vi.fn();

      const LoggingItem = React.forwardRef(function LoggingItem(
        props: any,
        ref: React.ForwardedRef<HTMLDivElement>,
      ) {
        const { state, ...other } = props;
        renderSpy();
        return <div {...other} ref={ref} />;
      });

      const loggingItem = <LoggingItem />;

      await render(
        <Combobox.Root virtualized items={items} defaultOpen>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {items.map((item, index) => (
                    <Combobox.Item key={item} value={item} index={index} render={loggingItem}>
                      {item}
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
      renderSpy.mockClear();

      fireEvent.change(screen.getByTestId('input'), { target: { value: 'a' } });

      await waitFor(() => expect(screen.getByTestId('input')).toHaveValue('a'));
      expect(renderSpy).not.toHaveBeenCalled();
    });
  });

  describe('prop: index', () => {
    // Regression test for https://github.com/mui/base-ui/issues/4657 — explicitly
    // indexed items in a non-virtualized list previously skipped CompositeList
    // registration, so hover could not resolve the item in `listRef` and
    // `data-highlighted` stayed on the previous item.
    it('updates the highlight on hover in a non-virtualized list', async () => {
      const items = ['apple', 'banana', 'cherry'];
      const { user } = await render(
        <Combobox.Root items={items} defaultOpen autoHighlight>
          <Combobox.Input data-testid="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {items.map((item, index) => (
                    <Combobox.Item key={item} value={item} index={index}>
                      {item}
                    </Combobox.Item>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );

      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));

      const banana = screen.getByRole('option', { name: 'banana' });
      await hoverItem(user, banana);
      await waitFor(() => {
        expect(banana).toHaveAttribute('data-highlighted');
      });

      const cherry = screen.getByRole('option', { name: 'cherry' });
      await hoverItem(user, cherry);
      await waitFor(() => {
        expect(cherry).toHaveAttribute('data-highlighted');
      });
      expect(banana).not.toHaveAttribute('data-highlighted');
    });

    it('does not assign an id to an explicitly unregistered item', async () => {
      await render(
        <Combobox.Root defaultOpen>
          <Combobox.List>
            <Combobox.Item value="orphan" index={-1}>
              orphan
            </Combobox.Item>
          </Combobox.List>
        </Combobox.Root>,
      );

      expect(screen.getByRole('option', { name: 'orphan' })).not.toHaveAttribute('id');
    });
  });
});
