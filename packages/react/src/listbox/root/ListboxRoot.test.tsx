import { beforeAll, expect, vi, describe, it, onTestFinished } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { act, fireEvent, flushMicrotasks, screen, within } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, resetBrowserPointer } from '#test-utils';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { ListboxStore } from '../store';
import type { BaseUIEvent } from '../../internals/types';
import type { ListboxItems } from '../items/createItems';

// The shortcuts differ on macOS, which `ListboxItem.mac.test.tsx` covers.
vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return { platform: { ...actual.platform, os: { ...actual.platform.os, mac: false } } };
});

describe('<Listbox.Root />', () => {
  beforeAll(resetBrowserPointer);

  const { render } = createRenderer();
  const multipleModes = [
    { name: 'multiple', multiple: true },
    { name: 'opt-in', multiple: 'opt-in' },
  ] as const;
  const selectionModes = [{ name: 'single', multiple: false }, ...multipleModes] as const;

  it('stores a function item value without invoking it on selection', async () => {
    const value = vi.fn();
    const { user } = await render(
      <Listbox.Root>
        <Listbox.List>
          <Listbox.Item value={value}>Apple</Listbox.Item>
        </Listbox.List>
      </Listbox.Root>,
    );
    const item = screen.getByRole('option');
    expect(item).not.toHaveAttribute('data-selected');
    await user.click(item);
    expect(value).not.toHaveBeenCalled();
    expect(item).toHaveAttribute('data-selected');
  });

  it('keeps a function value when switching to single selection', async () => {
    const value = vi.fn();
    function App({ multiple }: { multiple: boolean }) {
      return (
        <Listbox.Root multiple={multiple} defaultValue={[value]}>
          <Listbox.List>
            <Listbox.Item value={value}>Apple</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>
      );
    }
    const { setProps } = await render(<App multiple />);
    expect(screen.getByRole('option')).toHaveAttribute('data-selected');
    await setProps({ multiple: false });
    expect(value).not.toHaveBeenCalled();
    expect(screen.getByRole('option')).toHaveAttribute('data-selected');
  });

  it('recomputes the tab stop once for a batch of disabled changes and skips label changes', async () => {
    function App({ disabled, label }: { disabled: boolean; label: string }) {
      return (
        <Listbox.Root>
          <Listbox.List>
            {['a', 'b', 'c'].map((value) => (
              <Listbox.Item
                key={value}
                value={value}
                label={label + value}
                disabled={disabled && value !== 'c'}
              >
                {value}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }
    const { setProps, user } = await render(<App disabled={false} label="fruit" />);
    const [first, second, last] = screen.getAllByRole('option');
    expect(first.tabIndex).toBe(0);
    const getTabStop = vi.spyOn(ListboxStore.prototype, 'getTabStopIndex');
    await setProps({ disabled: true });
    expect(last.tabIndex).toBe(0);
    expect(getTabStop).toHaveBeenCalledTimes(1);
    getTabStop.mockClear();
    await setProps({ disabled: true, label: 'new' });
    expect(getTabStop).not.toHaveBeenCalled();
    await act(async () => last.focus());
    await user.keyboard('newb');
    expect(second).toHaveFocus();
  });

  describe('prop: defaultValue', () => {
    it('should select the item by default', async () => {
      await render(
        <Listbox.Root defaultValue="b">
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'a' })).not.toHaveAttribute('data-selected');
    });
  });

  describe('prop: value (controlled)', () => {
    it('updates the selection when the value changes externally', async () => {
      function TestComponent() {
        const [value, setValue] = React.useState<string | null>('a');
        return (
          <div>
            <button type="button" onClick={() => setValue('b')}>
              switch
            </button>
            <Listbox.Root value={value} onValueChange={(v) => setValue(v)}>
              <Listbox.List>
                <Listbox.Item value="a">a</Listbox.Item>
                <Listbox.Item value="b">b</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          </div>
        );
      }

      const { user } = await render(<TestComponent />);

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-selected');

      await user.click(screen.getByRole('button', { name: 'switch' }));

      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'a' })).not.toHaveAttribute('data-selected');
    });

    it('keeps the selection when the value is not updated', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root value="a" onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange).toHaveBeenCalledWith('b', expect.anything());
      expect(
        screen.getAllByRole('option', { selected: true }).map((option) => option.textContent),
      ).toEqual(['a']);
    });

    it('selects only the clicked item in single selection, even with Shift or Ctrl held', async () => {
      function TestComponent() {
        const [value, setValue] = React.useState<string | null>('a');
        return (
          <Listbox.Root value={value} onValueChange={(v) => setValue(v)}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { user } = await render(<TestComponent />);
      const selected = () =>
        screen.getAllByRole('option', { selected: true }).map((option) => option.textContent);

      expect(selected()).toEqual(['a']);

      await user.click(screen.getByRole('option', { name: 'b' }));
      expect(selected()).toEqual(['b']);

      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'c' }));
      await user.keyboard('{/Shift}');
      expect(selected()).toEqual(['c']);

      await user.keyboard('{Control>}');
      await user.click(screen.getByRole('option', { name: 'a' }));
      await user.keyboard('{/Control}');
      expect(selected()).toEqual(['a']);
    });
  });

  describe('prop: onValueChange', () => {
    it('is not called when the selected item is pressed again in single selection', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root defaultValue="a" onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'b' }));
      expect(handleValueChange).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });

    it('is called with the clicked value and the item-press reason', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe('b');
      expect(handleValueChange.mock.calls[0][1].reason).toBe('item-press');
    });

    it.each([
      { outcome: 'keeps', condition: 'canceled', cancel: true, selected: 'a' },
      { outcome: 'moves', condition: 'not canceled', cancel: false, selected: 'b' },
    ])('$outcome the selection when the change is $condition', async ({ cancel, selected }) => {
      const { user } = await render(
        <Listbox.Root
          defaultValue="a"
          onValueChange={(_, eventDetails) => {
            if (cancel) {
              eventDetails.cancel();
            }
          }}
        >
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(
        screen.getAllByRole('option', { selected: true }).map((option) => option.textContent),
      ).toEqual([selected]);
    });

    it.each([
      {
        name: 'an arrow key with activateOnFocus',
        multiple: 'opt-in' as const,
        focus: 'a',
        key: { key: 'ArrowDown' },
      },
      {
        name: 'Shift+ArrowDown',
        multiple: true as const,
        focus: 'c',
        key: { key: 'ArrowDown', shiftKey: true },
      },
      {
        name: 'Ctrl+Shift+End',
        multiple: true as const,
        focus: 'd',
        key: { key: 'End', ctrlKey: true, shiftKey: true },
      },
    ])(
      'keeps the range anchor where it was when the change from $name is canceled',
      async ({ multiple, focus, key }) => {
        const handleValueChange = vi.fn(
          (_value: string[], eventDetails: Listbox.Root.ChangeEventDetails) => {
            if (eventDetails.reason !== 'item-press') {
              eventDetails.cancel();
            }
          },
        );
        const { user } = await render(
          <Listbox.Root activateOnFocus multiple={multiple} onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
              <Listbox.Item value="e">e</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const option = (name: string) => screen.getByRole('option', { name });
        const selected = () =>
          screen.getAllByRole('option', { selected: true }).map((item) => item.textContent);

        await user.click(option('a'));
        await act(async () => option(focus).focus());
        fireEvent.keyDown(option(focus), key);
        await flushMicrotasks();

        expect(handleValueChange).toHaveBeenCalledTimes(2);
        expect(selected()).toEqual(['a']);

        await user.keyboard('{Shift>}');
        await user.click(option('b'));
        await user.keyboard('{/Shift}');

        expect(selected()).toEqual(['a', 'b']);
      },
    );

    it('is not called when Ctrl+A selects a fully selected list held in a different order', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple defaultValue={['b', 'a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

      expect(handleValueChange).not.toHaveBeenCalled();
    });

    it('Shift+Click extends from the last applied press after a canceled one', async () => {
      const handleValueChange = vi.fn(
        (value: string[], eventDetails: Listbox.Root.ChangeEventDetails) => {
          if (value.includes('e')) {
            eventDetails.cancel();
          }
        },
      );

      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      fireEvent.click(option('b'));
      fireEvent.click(option('e'));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'e']);
      expect(option('e')).toHaveAttribute('aria-selected', 'false');

      fireEvent.click(option('c'), { shiftKey: true });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'c']);
    });
  });

  describe('prop: onItemHighlighted', () => {
    it('is called when the highlighted position gets another item', async () => {
      const handleItemHighlighted = vi.fn();
      const before = ['a', 'b'];
      const after = ['x', 'b'];
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              {props.names.map((name, index) => (
                <Listbox.Item key={index} value={name}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps } = await render(<App names={before} />);
      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      expect(handleItemHighlighted.mock.lastCall?.[0]).toBe('a');
      handleItemHighlighted.mockClear();

      await setProps({ names: after });

      expect(handleItemHighlighted.mock.calls.map((call) => [call[0], call[1].index])).toEqual([
        ['x', 0],
      ]);
    });

    function renderList(onItemHighlighted: Listbox.Root.Props<string>['onItemHighlighted']) {
      return render(
        <Listbox.Root onItemHighlighted={onItemHighlighted}>
          <Listbox.List>
            <Listbox.Item value="apple">Apple</Listbox.Item>
            <Listbox.Item value="banana">Banana</Listbox.Item>
            <Listbox.Item value="cherry">Cherry</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('reports keyboard navigation with the keyboard reason', async () => {
      const handleItemHighlighted = vi.fn();
      await renderList(handleItemHighlighted);

      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      handleItemHighlighted.mockClear();

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'Cherry' })).toHaveAttribute('data-highlighted');
      expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
      const [itemValue, eventDetails] = handleItemHighlighted.mock.calls[0];
      expect(itemValue).toBe('cherry');
      expect(eventDetails.reason).toBe('keyboard');
      expect(eventDetails.index).toBe(2);
      expect(eventDetails.event.type).toBe('keydown');
    });

    it('reports focus leaving the list as an unhighlight', async () => {
      const handleItemHighlighted = vi.fn();
      await render(
        <div>
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
          <button>Outside</button>
        </div>,
      );

      await act(async () => screen.getByRole('option', { name: 'Banana' }).focus());
      handleItemHighlighted.mockClear();

      await act(async () => screen.getByRole('button', { name: 'Outside' }).focus());

      expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
      const [itemValue, eventDetails] = handleItemHighlighted.mock.calls[0];
      expect(itemValue).toBe(undefined);
      expect(eventDetails.reason).toBe('none');
      expect(eventDetails.index).toBe(-1);
    });

    it('reports focus without navigation with the none reason', async () => {
      const handleItemHighlighted = vi.fn();
      await renderList(handleItemHighlighted);

      await act(async () => screen.getByRole('option', { name: 'Cherry' }).focus());

      expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
      expect(handleItemHighlighted.mock.calls[0][0]).toBe('cherry');
      expect(handleItemHighlighted.mock.calls[0][1].reason).toBe('none');
    });

    it('reports an item that a layout effect focuses on mount', async () => {
      const handleItemHighlighted = vi.fn();
      function App() {
        const itemRef = React.useRef<HTMLDivElement>(null);
        React.useLayoutEffect(() => {
          itemRef.current?.focus();
        }, []);
        return (
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              <Listbox.Item ref={itemRef} value="apple">
                Apple
              </Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      await render(<App />);

      expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      expect(handleItemHighlighted.mock.calls.map((call) => [call[0], call[1].index])).toEqual([
        ['apple', 0],
      ]);
    });

    it('reports the item that takes the place of a removed highlighted item', async () => {
      const handleItemHighlighted = vi.fn();
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              {props.names.map((name) => (
                <Listbox.Item key={name} value={name}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps } = await render(<App names={['a', 'b', 'c']} />);
      await act(async () => screen.getByRole('option', { name: 'b' }).focus());
      expect(handleItemHighlighted.mock.lastCall?.[0]).toBe('b');
      handleItemHighlighted.mockClear();

      await setProps({ names: ['a', 'c'] });

      expect(handleItemHighlighted.mock.calls.map((call) => [call[0], call[1].index])).toEqual([
        ['c', 1],
      ]);
    });

    it('does not report the highlighted item again when the callback is added later', async () => {
      const handleItemHighlighted = vi.fn();
      function App(props: { onItemHighlighted?: typeof handleItemHighlighted }) {
        return (
          <Listbox.Root onItemHighlighted={props.onItemHighlighted}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps } = await render(<App />);
      await act(async () => screen.getByRole('option', { name: 'a' }).focus());

      await setProps({ onItemHighlighted: handleItemHighlighted });
      expect(handleItemHighlighted).not.toHaveBeenCalled();

      fireEvent.keyDown(screen.getByRole('option', { name: 'a' }), { key: 'ArrowDown' });
      expect(handleItemHighlighted.mock.calls.map((call) => call[0])).toEqual(['b']);
    });

    it('reports the new value when the value of the highlighted item changes', async () => {
      const handleItemHighlighted = vi.fn();
      function App(props: { second: string }) {
        return (
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value={props.second}>second</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App second="b" />);
      await act(async () => screen.getByRole('option', { name: 'second' }).focus());
      expect(handleItemHighlighted.mock.lastCall?.[0]).toBe('b');

      await setProps({ second: 'c' });

      expect(handleItemHighlighted.mock.lastCall?.[0]).toBe('c');
    });

    it.each([
      { name: 'reordering JSX items', withItems: false, next: ['c', 'a', 'b'] },
      { name: 'prepending to the items prop', withItems: true, next: ['x', 'a', 'b', 'c'] },
    ])('reports only the new highlighted position after $name', async ({ withItems, next }) => {
      const handleItemHighlighted = vi.fn();
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root
            items={withItems ? props.names : undefined}
            onItemHighlighted={handleItemHighlighted}
          >
            <Listbox.List>
              {props.names.map((name) => (
                <Listbox.Item key={name} value={name}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps } = await render(<App names={['a', 'b', 'c']} />);
      await act(async () => screen.getByRole('option', { name: 'b' }).focus());
      expect(handleItemHighlighted.mock.lastCall).toEqual([
        'b',
        expect.objectContaining({ index: 1 }),
      ]);
      handleItemHighlighted.mockClear();

      await setProps({ names: next });

      expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      expect(handleItemHighlighted.mock.calls.map((call) => [call[0], call[1].index])).toEqual([
        ['b', 2],
      ]);
    });

    it.each([
      { name: 'first', focused: 'a', index: 0 },
      { name: 'last', focused: 'b', index: 1 },
    ])(
      'reports an unhighlight once when every item is removed with focus on the $name one',
      async ({ focused, index }) => {
        const handleItemHighlighted = vi.fn();
        function App(props: { names: string[] }) {
          return (
            <Listbox.Root onItemHighlighted={handleItemHighlighted}>
              <Listbox.List>
                {props.names.map((name) => (
                  <Listbox.Item key={name} value={name}>
                    {name}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }

        const { setProps } = await render(<App names={['a', 'b']} />);
        await act(async () => screen.getByRole('option', { name: focused }).focus());
        expect(handleItemHighlighted.mock.lastCall?.[1].index).toBe(index);
        handleItemHighlighted.mockClear();

        await setProps({ names: [] });

        expect(handleItemHighlighted.mock.calls.map((call) => [call[0], call[1].index])).toEqual([
          [undefined, -1],
        ]);
      },
    );
  });

  function renderListWithOutsideButton(
    rootProps: Listbox.Root.Props<string, boolean | 'opt-in'> = {},
  ) {
    return render(
      <div>
        <Listbox.Root {...rootProps}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>
        <button>Outside</button>
      </div>,
    );
  }

  describe('highlight', () => {
    it.each([
      { name: 'keeps the highlight', disabled: false, highlighted: true },
      { name: 'removes the highlight in a disabled list', disabled: true, highlighted: false },
    ])(
      '$name when a press between items moves focus to the list',
      async ({ disabled, highlighted }) => {
        const handleItemHighlighted = vi.fn();
        const handleItemBlur = vi.fn();
        function App(props: { disabled: boolean }) {
          return (
            <Listbox.Root disabled={props.disabled} onItemHighlighted={handleItemHighlighted}>
              <Listbox.List>
                <Listbox.Item value="a" onBlur={handleItemBlur}>
                  a
                </Listbox.Item>
                <div data-testid="gap" />
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps, user } = await render(<App disabled={false} />);
        const item = screen.getByRole('option', { name: 'a' });
        await user.click(item);
        expect(item).toHaveAttribute('data-highlighted');
        await setProps({ disabled });
        handleItemHighlighted.mockClear();

        await user.click(screen.getByTestId('gap'));

        expect(handleItemBlur).toHaveBeenCalledTimes(1);
        expect(item.hasAttribute('data-highlighted')).toBe(highlighted);
        expect(handleItemHighlighted).not.toHaveBeenCalled();
        await setProps({ disabled: false });
        expect(item.hasAttribute('data-highlighted')).toBe(highlighted);
      },
    );

    it('reports the highlighted item once when the focused item takes the value of the next one', async () => {
      const handleItemHighlighted = vi.fn();
      function IndexKeyedList(props: { names: string[] }) {
        return (
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              {props.names.map((name, index) => (
                <Listbox.Item key={index} value={name} data-testid={`item-${index}`}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<IndexKeyedList names={['a', 'b', 'c']} />);
      const second = screen.getByTestId('item-1');
      await act(async () => second.focus());
      expect(second).toHaveAttribute('data-highlighted');
      handleItemHighlighted.mockClear();

      await setProps({ names: ['b', 'c'] });

      expect(second).toHaveAttribute('data-highlighted');
      expect(
        handleItemHighlighted.mock.calls.map(([itemValue, eventDetails]) => [
          itemValue,
          eventDetails.index,
        ]),
      ).toEqual([['c', 1]]);
    });

    it('does not highlight an item on hover while focus is outside the list', async () => {
      const handleItemHighlighted = vi.fn();
      await renderListWithOutsideButton({ onItemHighlighted: handleItemHighlighted });
      const outside = screen.getByRole('button');
      const item = screen.getByRole('option', { name: 'b' });
      await act(async () => outside.focus());

      fireEvent.mouseMove(item, { movementX: 1 });

      expect(outside).toHaveFocus();
      expect(item).not.toHaveAttribute('data-highlighted');
      expect(handleItemHighlighted).not.toHaveBeenCalled();
    });

    it.each(selectionModes)(
      'continues keyboard navigation from the focused item after hover in $name mode',
      async ({ multiple }) => {
        const handleItemHighlighted = vi.fn();
        const { user } = await renderListWithOutsideButton({
          multiple,
          activateOnFocus: true,
          onItemHighlighted: handleItemHighlighted,
        });
        const [itemA, itemB, itemC] = screen.getAllByRole('option');
        await user.click(itemA);
        expect(itemA).toHaveFocus();
        expect(itemA).toHaveAttribute('data-highlighted');
        expect(itemA).toHaveAttribute('data-selected');
        handleItemHighlighted.mockClear();

        fireEvent.mouseMove(itemC, { movementX: 1 });
        expect(itemA).toHaveFocus();
        expect(itemA).toHaveAttribute('data-highlighted');
        expect(itemC).not.toHaveAttribute('data-highlighted');

        fireEvent.mouseLeave(screen.getByRole('listbox'));
        expect(itemA).toHaveAttribute('data-highlighted');
        expect(handleItemHighlighted).not.toHaveBeenCalled();

        await user.keyboard('{ArrowDown}');
        expect(itemB).toHaveFocus();
        expect(screen.getAllByRole('option', { selected: true })).toEqual([itemB]);
      },
    );

    it('extends the selection from the focused item while another item is hovered', async () => {
      const { user } = await renderListWithOutsideButton({ multiple: true });
      const [itemA, itemB, itemC] = screen.getAllByRole('option');
      await user.click(itemA);
      expect(screen.getAllByRole('option', { selected: true })).toEqual([itemA]);

      fireEvent.mouseMove(itemC, { movementX: 1 });
      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');

      expect(itemB).toHaveFocus();
      expect(screen.getAllByRole('option', { selected: true })).toEqual([itemA, itemB]);
    });

    it.skipIf(isJSDOM)(
      'highlights the item that receives focus when pressing a group label',
      async () => {
        const { userEvent } = await import('vitest/browser');
        onTestFinished(resetBrowserPointer);
        const handleItemHighlighted = vi.fn();
        await render(
          <Listbox.Root onItemHighlighted={handleItemHighlighted}>
            <Listbox.List>
              <Listbox.Group>
                <Listbox.GroupLabel>Fruits</Listbox.GroupLabel>
                <Listbox.Item value="apple">Apple</Listbox.Item>
                <Listbox.Item value="banana">Banana</Listbox.Item>
              </Listbox.Group>
            </Listbox.List>
          </Listbox.Root>,
        );
        const apple = screen.getByRole('option', { name: 'Apple' });
        expect(apple).not.toHaveFocus();
        // Browser clicks run outside Testing Library's act.
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => userEvent.click(screen.getByText('Fruits')));
        expect(apple).toHaveFocus();
        expect(apple).toHaveAttribute('data-highlighted');
        expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(apple, { key: 'ArrowDown' });
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute('data-highlighted');
      },
    );

    it('removes the highlight when focus leaves the list and restores it when focus returns', async () => {
      const { user } = await renderListWithOutsideButton({ defaultValue: 'b' });
      const itemB = screen.getByRole('option', { name: 'b' });

      await act(async () => itemB.focus());
      expect(itemB).toHaveAttribute('data-highlighted');

      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();
      expect(itemB).not.toHaveAttribute('data-highlighted');
      expect(itemB).toHaveAttribute('tabindex', '0');

      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(itemB).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it('keeps the highlight on the focused item when the items are reordered', async () => {
      function App({ items }: { items: string[] }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              {items.map((item) => (
                <Listbox.Item key={item} value={item}>
                  {item}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps, user } = await render(<App items={['a', 'b', 'c']} />);
      const itemA = screen.getByRole('option', { name: 'a' });

      await act(async () => itemA.focus());
      expect(itemA).toHaveAttribute('data-highlighted');

      await setProps({ items: ['b', 'a', 'c'] });

      expect(itemA).toHaveFocus();
      expect(itemA).toHaveAttribute('data-highlighted');
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-highlighted');

      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
    });
  });

  describe('tab stop', () => {
    function renderList(rootProps: Listbox.Root.Props<string> = {}) {
      return render(
        <div>
          <button>Before</button>
          <Listbox.Root {...rootProps}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        </div>,
      );
    }

    it.each([
      { name: 'the selected item', rootProps: { defaultValue: 'c' }, expected: 'c' },
      { name: 'the first item when nothing is selected', rootProps: {}, expected: 'a' },
    ])('focuses $name when tabbing into the list', async ({ rootProps, expected }) => {
      const { user } = await renderList(rootProps);
      await act(async () => screen.getByRole('button', { name: 'Before' }).focus());

      await user.keyboard('{Tab}');

      expect(screen.getByRole('option', { name: expected })).toHaveFocus();
    });

    it('leaves the list with Shift+Tab from an item', async () => {
      const { user } = await renderList();
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());

      await user.keyboard('{Shift>}{Tab}{/Shift}');

      expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
    });

    it('moves the tab stop to the selected item when the items load', async () => {
      function App({ items }: { items: string[] }) {
        return (
          <Listbox.Root defaultValue="c">
            <Listbox.List>
              {items.map((item) => (
                <Listbox.Item key={item} value={item}>
                  {item}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App items={[]} />);

      await setProps({ items: ['a', 'b', 'c'] });

      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('tabindex', '0');
    });

    it('keeps the tab stop on the selected item when an item is added before it', async () => {
      function App({ items }: { items: string[] }) {
        return (
          <Listbox.Root defaultValue="c">
            <Listbox.List>
              {items.map((item) => (
                <Listbox.Item key={item} value={item}>
                  {item}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App items={['b', 'c']} />);
      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('tabindex', '0');

      await setProps({ items: ['a', 'b', 'c'] });

      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('tabindex', '-1');
    });

    it('moves the tab stop to a newly selected item while the list does not have focus', async () => {
      const { setProps } = await render(
        <Listbox.Root value="a">
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '0');

      await setProps({ value: 'b' });

      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '-1');
    });

    it.each([
      { name: 'the selected item', rootProps: { defaultValue: 'a' }, expected: 'a' },
      { name: 'the first item when nothing is selected', rootProps: {}, expected: 'a' },
      {
        name: 'the first selected item with multiple selection',
        rootProps: { multiple: true, defaultValue: ['d', 'b'] },
        expected: 'b',
      },
    ])('returns focus to $name when tabbing back in', async ({ rootProps, expected }) => {
      const { user } = await render(
        <div>
          <Listbox.Root {...(rootProps as Listbox.Root.Props<string, boolean>)}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
          <button>Outside</button>
        </div>,
      );
      const itemC = screen.getByRole('option', { name: 'c' });

      await act(async () => itemC.focus());
      expect(itemC).toHaveAttribute('tabindex', '0');

      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();

      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(screen.getByRole('option', { name: expected })).toHaveFocus();
    });

    it('moves to the first item when the value of the selected item changes', async () => {
      function App(props: { second: string }) {
        return (
          <div>
            <button>Before</button>
            <Listbox.Root defaultValue="b">
              <Listbox.List>
                <Listbox.Item value="a">a</Listbox.Item>
                <Listbox.Item value={props.second}>{props.second}</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          </div>
        );
      }
      const { user, setProps } = await render(<App second="b" />);
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('tabindex', '0');

      await setProps({ second: 'c' });
      await act(async () => screen.getByRole('button', { name: 'Before' }).focus());
      await user.keyboard('{Tab}');

      expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
    });

    describe('disabled items', () => {
      const data = [
        { value: 'a', disabled: true },
        { value: 'b', disabled: true },
        { value: 'c', disabled: false },
        { value: 'd', disabled: false },
      ];

      const dataItems = Listbox.createItems(data, {
        getValue: (item) => item.value,
        getLabel: (item) => item.value,
        isDisabled: (item) => item.disabled,
      });

      function renderList(rootProps: Listbox.Root.Props<string> = {}, withItems = false) {
        return render(
          <div>
            <button>Before</button>
            <Listbox.Root {...rootProps} items={withItems ? dataItems : undefined}>
              <Listbox.List>
                {data.map((item) => (
                  <Listbox.Item
                    key={item.value}
                    value={item.value}
                    disabled={withItems ? undefined : item.disabled}
                  >
                    {item.value}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          </div>,
        );
      }

      const disabledSources = [
        { name: 'the items set `disabled`', withItems: false },
        { name: '`items` marks them as disabled', withItems: true },
      ];

      it.each(disabledSources)(
        'focuses the first item that is not disabled when nothing is selected and $name',
        async ({ withItems }) => {
          const { user } = await renderList({}, withItems);
          await act(async () => screen.getByRole('button', { name: 'Before' }).focus());

          await user.keyboard('{Tab}');

          expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
        },
      );

      it.each(disabledSources)(
        'focuses a selected item that is disabled when $name',
        async ({ withItems }) => {
          const { user } = await renderList({ defaultValue: 'b' }, withItems);
          await act(async () => screen.getByRole('button', { name: 'Before' }).focus());

          await user.keyboard('{Tab}');

          expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
        },
      );

      it('returns focus to the first item that is not disabled when tabbing back in', async () => {
        const { user } = await renderList();
        const itemD = screen.getByRole('option', { name: 'd' });
        await act(async () => itemD.focus());
        expect(itemD).toHaveAttribute('tabindex', '0');

        await user.keyboard('{Shift>}{Tab}{/Shift}');
        expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();

        await user.keyboard('{Tab}');
        expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
      });

      it('moves the tab stop when the item holding it becomes disabled', async () => {
        function App(props: { disabled: boolean }) {
          return (
            <Listbox.Root>
              <Listbox.List>
                <Listbox.Item value="a" disabled={props.disabled}>
                  a
                </Listbox.Item>
                <Listbox.Item value="b">b</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps } = await render(<App disabled={false} />);
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '0');

        await setProps({ disabled: true });

        expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('tabindex', '0');
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '-1');

        await setProps({ disabled: false });

        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '0');
      });

      it('moves the tab stop to the first item that stops being disabled when all were', async () => {
        function App(props: { disabled: boolean }) {
          return (
            <Listbox.Root>
              <Listbox.List>
                <Listbox.Item value="a" disabled>
                  a
                </Listbox.Item>
                <Listbox.Item value="b" disabled={props.disabled}>
                  b
                </Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps } = await render(<App disabled />);
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('tabindex', '0');

        await setProps({ disabled: false });

        expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('tabindex', '0');
      });
    });
  });

  describe('multiple selection', () => {
    it.each([
      {
        name: 'replaces the selection in opt-in mode',
        multiple: 'opt-in' as const,
        expected: [['c']],
      },
      {
        name: 'toggles the item in multiple mode',
        multiple: true as const,
        expected: [
          ['a', 'b', 'c'],
          ['a', 'b'],
        ],
      },
    ])('tapping an item twice $name', async ({ multiple, expected }) => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root
          multiple={multiple}
          defaultValue={['a', 'b']}
          onValueChange={handleValueChange}
        >
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const [a, b, c] = screen.getAllByRole('option');
      const selected = () => screen.getAllByRole('option', { selected: true });
      expect(selected()).toEqual([a, b]);

      await user.pointer({ target: c, keys: '[TouchA]' });
      expect(selected()).toEqual(multiple === true ? [a, b, c] : [c]);

      await user.pointer({ target: c, keys: '[TouchA]' });
      expect(selected()).toEqual(multiple === true ? [a, b] : [c]);
      expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual(expected);
    });

    it('should toggle items on click', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');

      // Add item b
      fireEvent.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      const firstCallValue = handleValueChange.mock.calls[0][0];
      expect(firstCallValue).toEqual(['a', 'b']);

      // Toggle item a off
      fireEvent.click(screen.getByRole('option', { name: 'a' }));

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      const secondCallValue = handleValueChange.mock.calls[1][0];
      expect(secondCallValue).toEqual(['b']);
    });

    it.each(multipleModes)(
      'Shift+Click keeps the range on a repeat and resizes it from the original anchor in $name mode',
      async ({ multiple }) => {
        const { user } = await render(
          <Listbox.Root multiple={multiple} defaultValue={['a', 'd']}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
              <Listbox.Item value="e">e</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const [outside, anchor, near, preselected, far] = screen.getAllByRole('option');
        const selected = () => screen.getAllByRole('option', { selected: true });
        expect(selected()).toEqual([outside, preselected]);
        if (multiple === 'opt-in') {
          await user.keyboard('{Meta>}');
        }
        await user.click(anchor);
        if (multiple === 'opt-in') {
          await user.keyboard('{/Meta}');
        }
        expect(selected()).toEqual([outside, anchor, preselected]);
        await user.keyboard('{Shift>}');
        await user.click(far);
        expect(selected()).toEqual([outside, anchor, near, preselected, far]);
        await user.click(far);
        expect(selected()).toEqual([outside, anchor, near, preselected, far]);
        await user.click(near);
        expect(selected()).toEqual([outside, anchor, near]);
        await user.click(preselected);
        await user.keyboard('{/Shift}');
        expect(selected()).toEqual([outside, anchor, near, preselected]);
      },
    );

    it.each(multipleModes)(
      'Shift+Click does nothing when the initial range is fully selected in $name mode',
      async ({ multiple }) => {
        const handleValueChange = vi.fn();
        const { user } = await render(
          <Listbox.Root
            multiple={multiple}
            defaultValue={['a', 'b', 'c']}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const [a, b, c] = screen.getAllByRole('option');
        expect(screen.getAllByRole('option', { selected: true })).toEqual([a, b, c]);
        await user.keyboard('{Shift>}');
        await user.click(c);
        // The first click didn't start a range that the second could shrink.
        await user.click(b);
        await user.keyboard('{/Shift}');

        expect(handleValueChange).not.toHaveBeenCalled();
        expect(screen.getAllByRole('option', { selected: true })).toEqual([a, b, c]);
      },
    );

    it('Shift+Click reverses a range without changing unrelated selections', async () => {
      const handleValueChange = vi.fn();

      const { user } = await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      await user.click(option('a'));
      await user.click(option('e'));
      // The plain press on c sets the range anchor.
      await user.click(option('c'));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'e', 'c']);

      await user.keyboard('{Shift>}');
      await user.click(option('d'));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'e', 'c', 'd']);

      // The range flips to the other side of the anchor.
      await user.click(option('a'));
      await user.keyboard('{/Shift}');
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'e', 'c', 'b']);
    });

    it('Ctrl+Shift+Click only adds to the selection, even on a fully selected range', async () => {
      const { user } = await render(
        <Listbox.Root multiple defaultValue={['a']}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const [a, b, c] = screen.getAllByRole('option');
      await user.click(b);
      expect(c).toHaveAttribute('aria-selected', 'false');
      await user.keyboard('{Control>}{Shift>}');
      await user.click(c);
      expect(screen.getAllByRole('option', { selected: true })).toEqual([a, b, c]);
      await user.click(c);
      await user.keyboard('{/Shift}{/Control}');
      expect(screen.getAllByRole('option', { selected: true })).toEqual([a, b, c]);
    });
  });

  describe('prop: multiple', () => {
    describe('when it changes with an uncontrolled value', () => {
      function TestListbox(props: {
        multiple: boolean;
        defaultValue?: string | string[];
        onValueChange: (value: any) => void;
      }) {
        return (
          <Listbox.Root<string, boolean> {...props}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('keeps the selected item selected when set to true', async () => {
        const handleValueChange = vi.fn();
        const { setProps, user } = await render(
          <TestListbox multiple={false} defaultValue="a" onValueChange={handleValueChange} />,
        );
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('aria-selected', 'true');

        await setProps({ multiple: true });

        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('aria-selected', 'true');

        await user.click(screen.getByRole('option', { name: 'b' }));

        expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'b']);
      });

      it('keeps the selection empty without logging an error when set to true', async () => {
        const handleValueChange = vi.fn();
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { setProps, user } = await render(
          <TestListbox multiple={false} onValueChange={handleValueChange} />,
        );

        await setProps({ multiple: true });
        const errors = consoleErrorSpy.mock.calls.length;
        consoleErrorSpy.mockRestore();

        expect(errors).toBe(0);

        await user.click(screen.getByRole('option', { name: 'b' }));

        expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b']);
      });

      it('keeps the first selected item selected when set to false', async () => {
        const handleValueChange = vi.fn();
        const { setProps, user } = await render(
          <TestListbox multiple defaultValue={['b', 'c']} onValueChange={handleValueChange} />,
        );
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('aria-selected', 'true');

        await setProps({ multiple: false });

        expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('aria-selected', 'false');

        await user.click(screen.getByRole('option', { name: 'a' }));

        expect(handleValueChange.mock.lastCall?.[0]).toBe('a');
      });
    });
  });

  describe('prop: multiple="opt-in"', () => {
    it('should replace the selection on plain click', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a', 'b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      fireEvent.click(screen.getByRole('option', { name: 'c' }));

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['c']);
    });

    it('should toggle items on Ctrl/Cmd+Click', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a', 'b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemC = screen.getByRole('option', { name: 'c' });

      fireEvent.click(itemC, { ctrlKey: true });
      fireEvent.click(itemC, { metaKey: true });

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b', 'c']);
      expect(handleValueChange.mock.calls[1][0]).toEqual(['a', 'b']);
    });

    function renderOptIn(
      props: Partial<Listbox.Root.Props<string, 'opt-in'>> = {},
      onValueChange = vi.fn(),
    ) {
      return render(
        <Listbox.Root multiple="opt-in" activateOnFocus onValueChange={onValueChange} {...props}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('moves the selection and the range anchor with focus on plain arrow keys', async () => {
      const handleValueChange = vi.fn();
      const { user } = await renderOptIn({ defaultValue: ['a', 'b'] }, handleValueChange);

      const itemB = screen.getByRole('option', { name: 'b' });
      await user.click(itemB);
      expect(itemB).toHaveAttribute('data-highlighted');

      fireEvent.keyDown(itemB, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['b'], ['c']]);

      // The range starts at c. Shrink it back to the anchor.
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'a' }));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['c', 'a', 'b']);
      await user.click(screen.getByRole('option', { name: 'c' }));
      await user.keyboard('{/Shift}');

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['c']);
    });

    it.each([
      { name: 'Ctrl', modifier: { ctrlKey: true } },
      { name: 'Cmd', modifier: { metaKey: true } },
    ])('moves focus without changing the selection on $name+arrow keys', async ({ modifier }) => {
      const handleValueChange = vi.fn();
      await renderOptIn({ defaultValue: ['a'] }, handleValueChange);

      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      expect(itemA).toHaveAttribute('data-highlighted');

      fireEvent.keyDown(itemA, { key: 'ArrowDown', ...modifier });
      await flushMicrotasks();

      const itemB = screen.getByRole('option', { name: 'b' });
      expect(itemB).toHaveAttribute('data-highlighted');
      expect(handleValueChange).not.toHaveBeenCalled();

      fireEvent.keyDown(itemB, { key: ' ', ctrlKey: true });
      fireEvent.keyUp(itemB, { key: ' ', ctrlKey: true });
      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b']);
    });

    it('uses the disabled item that cleared the selection as the next range anchor', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root
          multiple="opt-in"
          activateOnFocus
          defaultValue={['e']}
          onValueChange={handleValueChange}
        >
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      await act(async () => option('a').focus());
      expect(option('e')).toHaveAttribute('aria-selected', 'true');
      fireEvent.keyDown(option('a'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(option('b')).toHaveFocus();
      expect(screen.queryAllByRole('option', { selected: true })).toEqual([]);

      fireEvent.click(option('d'), { shiftKey: true });
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([[], ['c', 'd']]);

      await act(async () => option('b').focus());
      fireEvent.keyDown(option('b'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['c']);
    });

    it('keeps a selected disabled item selected when the selection moves with focus', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root
          multiple="opt-in"
          activateOnFocus
          defaultValue={['a', 'b', 'c']}
          onValueChange={handleValueChange}
        >
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      fireEvent.keyDown(screen.getByRole('option', { name: 'a' }), { key: 'End' });
      await flushMicrotasks();

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['c', 'b']]);
    });

    it('Ctrl+Shift+Click adds a range without moving its anchor in opt-in mode', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
            <Listbox.Item value="f">f</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      fireEvent.click(screen.getByRole('option', { name: 'c' }), { ctrlKey: true });
      fireEvent.click(screen.getByRole('option', { name: 'e' }), {
        ctrlKey: true,
        shiftKey: true,
      });

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'c']);
      expect(handleValueChange.mock.calls[1][0]).toEqual(['a', 'c', 'd', 'e']);

      fireEvent.click(screen.getByRole('option', { name: 'f' }), { shiftKey: true });
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'c', 'd', 'e', 'f']);
      fireEvent.click(screen.getByRole('option', { name: 'd' }), { shiftKey: true });
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'c', 'd']);
    });

    it('moves focus without the selection when the change is canceled during opt-in navigation', async () => {
      const handleValueChange = vi.fn(
        (_value: string[], eventDetails: Listbox.Root.ChangeEventDetails) => {
          eventDetails.cancel();
        },
      );

      await render(
        <Listbox.Root
          multiple="opt-in"
          activateOnFocus
          defaultValue={['a']}
          onValueChange={handleValueChange}
        >
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      await act(async () => option('a').focus());
      fireEvent.keyDown(option('a'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(option('b')).toHaveFocus();
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['b']]);
      expect(option('a')).toHaveAttribute('aria-selected', 'true');
      expect(option('b')).toHaveAttribute('aria-selected', 'false');
    });
  });

  describe('prop: activateOnFocus', () => {
    it.each(selectionModes)(
      'clears the $name selection once when navigating across disabled items',
      async ({ multiple }) => {
        const handleValueChange = vi.fn();
        const { user } = await render(
          <Listbox.Root<string, boolean | 'opt-in'>
            multiple={multiple}
            activateOnFocus
            defaultValue={multiple ? ['a', 'd'] : 'a'}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="a">Apple</Listbox.Item>
              <Listbox.Item value="b" disabled>
                Banana
              </Listbox.Item>
              <Listbox.Item value="c" disabled>
                Cherry
              </Listbox.Item>
              <Listbox.Item value="d">Date</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const [apple, banana, cherry, date] = screen.getAllByRole('option');
        const selected = () => screen.queryAllByRole('option', { selected: true });
        await act(async () => apple.focus());
        expect(selected()).toEqual(multiple ? [apple, date] : [apple]);

        await user.keyboard('b');
        expect(banana).toHaveFocus();
        expect(selected()).toEqual([]);
        expect(handleValueChange).toHaveBeenCalledWith(
          multiple ? [] : null,
          expect.objectContaining({ reason: 'list-navigation' }),
        );

        await user.keyboard('{ArrowDown}');
        expect(cherry).toHaveFocus();
        expect(selected()).toEqual([]);
        expect(handleValueChange).toHaveBeenCalledTimes(1);

        await user.keyboard('{ArrowDown}');
        expect(date).toHaveFocus();
        expect(selected()).toEqual([date]);
      },
    );

    it('updates keyboard navigation without resetting the selection', async () => {
      const { user, setProps } = await render(
        <Listbox.Root multiple defaultValue={['a', 'c']} activateOnFocus={false}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const [a, b, c] = screen.getAllByRole('option');
      const selected = () => screen.getAllByRole('option', { selected: true });
      await act(async () => a.focus());
      await user.keyboard('{ArrowDown}');
      expect(b).toHaveFocus();
      expect(selected()).toEqual([a, c]);

      await setProps({ activateOnFocus: true });
      expect(selected()).toEqual([a, c]);
      await user.keyboard('{Control>}{ArrowUp}{/Control}');
      expect(a).toHaveFocus();
      expect(selected()).toEqual([a, c]);
      await user.keyboard('{ArrowDown}');
      expect(b).toHaveFocus();
      expect(selected()).toEqual([b]);

      await setProps({ activateOnFocus: false });
      await user.keyboard('{ArrowDown}');
      expect(c).toHaveFocus();
      expect(selected()).toEqual([b]);
    });
  });

  describe('keyboard navigation', () => {
    describe.each(selectionModes)('$name selection', ({ multiple }) => {
      function renderList(
        onValueChange: Listbox.Root.Props<string, boolean | 'opt-in'>['onValueChange'],
        activateOnFocus?: boolean,
      ) {
        return render(
          <Listbox.Root<string, boolean | 'opt-in'>
            multiple={multiple}
            activateOnFocus={activateOnFocus}
            defaultValue={multiple ? ['a'] : 'a'}
            onValueChange={onValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="a">Apple</Listbox.Item>
              <Listbox.Item value="b">Banana</Listbox.Item>
              <Listbox.Item value="c">Cherry</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
      }

      it.each([
        { name: 'only moves focus by default', activateOnFocus: undefined },
        { name: 'selects the focused item with activateOnFocus', activateOnFocus: true },
      ])('$name on arrows, Home, End and typeahead', async ({ activateOnFocus }) => {
        const handleValueChange = vi.fn();
        const { user } = await renderList(handleValueChange, activateOnFocus);
        const [apple, banana, cherry] = screen.getAllByRole('option');
        await act(async () => apple.focus());
        expect(screen.getAllByRole('option', { selected: true })).toEqual([apple]);

        await user.keyboard('{ArrowDown}');
        expect(banana).toHaveFocus();
        await user.keyboard('{End}');
        expect(cherry).toHaveFocus();
        await user.keyboard('{Home}');
        expect(apple).toHaveFocus();
        await user.keyboard('b');
        expect(banana).toHaveFocus();
        expect(banana).toHaveAttribute('data-highlighted');
        expect(screen.getAllByRole('option', { selected: true })).toEqual([
          activateOnFocus ? banana : apple,
        ]);
        const values = activateOnFocus ? ['b', 'c', 'a', 'b'] : [];
        expect(
          handleValueChange.mock.calls.map(([value, details]) => [value, details.reason]),
        ).toEqual(values.map((value) => [multiple ? [value] : value, 'list-navigation']));
      });

      it.each([
        { name: 'Space', key: ' ' },
        { name: 'Enter', key: '{Enter}' },
      ])('applies click selection on $name after navigation', async ({ key }) => {
        const handleValueChange = vi.fn();
        const { user } = await renderList(handleValueChange);
        const [apple, banana] = screen.getAllByRole('option');
        await act(async () => apple.focus());
        await user.keyboard('{ArrowDown}');
        expect(banana).toHaveFocus();
        expect(banana).toHaveAttribute('aria-selected', 'false');

        await user.keyboard(key);
        expect(screen.getAllByRole('option', { selected: true })).toEqual(
          multiple === true ? [apple, banana] : [banana],
        );
        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][1].reason).toBe('item-press');
      });
    });

    it.each([
      { name: 'ArrowDown', init: { key: 'ArrowDown' }, prevented: true },
      { name: 'Shift+ArrowDown', init: { key: 'ArrowDown', shiftKey: true }, prevented: true },
      { name: 'ArrowRight', init: { key: 'ArrowRight' }, prevented: false },
    ])(
      'prevents the default action of $name on the last item: $prevented',
      async ({ init, prevented }) => {
        await render(
          <Listbox.Root multiple>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        const itemB = screen.getByRole('option', { name: 'b' });
        await act(async () => itemB.focus());

        const notPrevented = fireEvent.keyDown(itemB, init);

        expect(notPrevented).toBe(!prevented);
        expect(itemB).toHaveFocus();
        expect(itemB).toHaveAttribute('data-highlighted');
      },
    );

    it.each([
      { name: 'ArrowDown', key: '{ArrowDown}', expected: 'd' },
      { name: 'ArrowUp', key: '{ArrowUp}', expected: 'b' },
      { name: 'Home', key: '{Home}', expected: 'a' },
      { name: 'End', key: '{End}', expected: 'e' },
    ])('moves focus and the highlight to item $expected with $name', async ({ key, expected }) => {
      const { user } = await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const itemC = screen.getByRole('option', { name: 'c' });
      await act(async () => itemC.focus());
      expect(itemC).toHaveAttribute('data-highlighted');

      await user.keyboard(key);

      const target = screen.getByRole('option', { name: expected });
      expect(target).toHaveFocus();
      expect(target).toHaveAttribute('data-highlighted');
      expect(itemC).not.toHaveAttribute('data-highlighted');
    });

    describe('page keys', () => {
      const numbers = Array.from({ length: 25 }, (_, index) => `${index}`);

      it.each([
        { name: 'only moves focus by default', activateOnFocus: undefined },
        { name: 'selects the focused item with activateOnFocus', activateOnFocus: true },
      ])('$name on PageDown and PageUp', async ({ activateOnFocus }) => {
        const handleValueChange = vi.fn();
        const { user } = await render(
          <Listbox.Root
            defaultValue="3"
            activateOnFocus={activateOnFocus}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              {numbers.map((number) => (
                <Listbox.Item key={number} value={number}>
                  {number}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>,
        );
        const options = screen.getAllByRole('option');
        await act(async () => options[3].focus());
        expect(options[3]).toHaveFocus();

        await user.keyboard('{PageDown}');
        expect(options[13]).toHaveFocus();
        expect(options[13]).toHaveAttribute('data-highlighted');
        await user.keyboard('{PageDown}{PageDown}');
        expect(options[24]).toHaveFocus();
        await user.keyboard('{PageUp}');
        expect(options[14]).toHaveFocus();

        expect(screen.getAllByRole('option', { selected: true })).toEqual([
          options[activateOnFocus ? 14 : 3],
        ]);
        expect(
          handleValueChange.mock.calls.map(([value, details]) => [value, details.reason]),
        ).toEqual(
          activateOnFocus
            ? ['13', '23', '24', '14'].map((value) => [value, 'list-navigation'])
            : [],
        );
      });

      it('moves focus to a disabled item', async () => {
        const { user } = await render(
          <Listbox.Root>
            <Listbox.List>
              {numbers.map((number) => (
                <Listbox.Item key={number} value={number} disabled={number === '10'}>
                  {number}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>,
        );
        const options = screen.getAllByRole('option');
        await act(async () => options[0].focus());
        expect(options[0]).toHaveFocus();

        await user.keyboard('{PageDown}');

        expect(options[10]).toHaveAttribute('aria-disabled', 'true');
        expect(options[10]).toHaveFocus();
      });

      it('moves focus to an item that is not rendered yet', async () => {
        function App() {
          const [start, setStart] = React.useState(0);
          return (
            <Listbox.Root
              items={numbers}
              onItemHighlighted={(_, details) => {
                if (details.index >= 0) {
                  setStart(Math.max(details.index - 2, 0));
                }
              }}
            >
              <Listbox.List>
                {numbers.slice(start, start + 5).map((number) => (
                  <Listbox.Item key={number} value={number}>
                    {number}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { user } = await render(<App />);
        await act(async () => screen.getByRole('option', { name: '0' }).focus());
        expect(screen.queryByRole('option', { name: '10' })).toBe(null);

        await user.keyboard('{PageDown}');

        expect(screen.getByRole('option', { name: '10' })).toHaveFocus();
      });
    });

    it.each([
      { name: 'Enter', key: '{Enter}' },
      { name: 'Space', key: '[Space]' },
    ])('selects the focused item with $name', async ({ key }) => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      await act(async () => screen.getByRole('option', { name: 'b' }).focus());
      expect(handleValueChange).not.toHaveBeenCalled();

      await user.keyboard(key);

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe('b');
    });

    it.each([
      { name: 'does not move focus', prevent: true, focused: 'b' },
      { name: 'moves focus', prevent: false, focused: 'c' },
    ])(
      '$name with ArrowDown when an item handler calls preventBaseUIHandler: $prevent',
      async ({ prevent, focused }) => {
        const { user } = await render(
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item
                value="b"
                onKeyDown={(event) => {
                  if (prevent) {
                    event.preventBaseUIHandler();
                  }
                }}
              >
                b
              </Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'b' }).focus());
        expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();

        await user.keyboard('{ArrowDown}');

        expect(screen.getByRole('option', { name: focused })).toHaveFocus();
      },
    );
  });

  describe('Shift+press before any other press', () => {
    it('extends the range from the first selected item, and keeps extending from it', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple defaultValue={['b', 'c']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      fireEvent.click(screen.getByRole('option', { name: 'e' }), { shiftKey: true });
      expect(handleValueChange.mock.calls[0][0]).toEqual(['b', 'c', 'd', 'e']);

      // The next Shift+press extends from the same item.
      fireEvent.click(screen.getByRole('option', { name: 'd' }), { shiftKey: true });
      expect(handleValueChange.mock.calls[1][0]).toEqual(['b', 'c', 'd']);
    });
  });

  describe('multi-select keyboard navigation', () => {
    it('Space toggles the focused option on consecutive presses', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      // Navigate to item a
      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });

      await flushMicrotasks();

      const itemB = screen.getByRole('option', { name: 'b' });

      // First Space selects b
      fireEvent.keyDown(itemB, { key: ' ' });

      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['b']);

      // Second Space deselects b (should not be blocked by typeahead)
      fireEvent.keyDown(itemB, { key: ' ' });

      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      expect(handleValueChange.mock.calls[1][0]).toEqual([]);
    });

    it.each(multipleModes)(
      'Shift+Space selects up to the focused item and ignores a repeat in $name mode',
      async ({ multiple }) => {
        const handleValueChange = vi.fn();

        const { user } = await render(
          <Listbox.Root multiple={multiple} defaultValue={['a']} onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        if (multiple === 'opt-in') {
          await user.keyboard('{Control>}');
        }
        await user.click(screen.getByRole('option', { name: 'b' }));
        expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b']);

        await user.keyboard('{ArrowDown}{ArrowDown}');
        if (multiple === 'opt-in') {
          await user.keyboard('{/Control}');
        }
        expect(screen.getByRole('option', { name: 'd' })).toHaveFocus();
        expect(handleValueChange).toHaveBeenCalledTimes(1);

        await user.keyboard('{Shift>} {/Shift}');

        expect(handleValueChange).toHaveBeenCalledTimes(2);
        expect(handleValueChange.mock.calls[1][0]).toEqual(['a', 'b', 'c', 'd']);

        await user.keyboard('{Shift>} {/Shift}');
        expect(handleValueChange).toHaveBeenCalledTimes(2);
      },
    );

    it('Ctrl+A selects all options', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b', 'c']);
    });

    it.each<{ name: string; rootProps: Listbox.Root.Props<string, boolean | 'opt-in'> }>([
      { name: 'multiple', rootProps: { multiple: true, defaultValue: ['a', 'b'] } },
      { name: 'opt-in', rootProps: { multiple: 'opt-in', defaultValue: ['a', 'b'] } },
      { name: 'single', rootProps: { defaultValue: 'a' } },
    ])('Escape keeps the $name selection and its default action', async ({ rootProps }) => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root {...rootProps} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      const notPrevented = fireEvent.keyDown(itemA, { key: 'Escape' });

      expect(notPrevented).toBe(true);
      expect(handleValueChange).not.toHaveBeenCalled();
      expect(itemA).toHaveAttribute('aria-selected', 'true');
    });

    it('Ctrl+Shift+Home ignores disabled options in the selected range', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });

      await flushMicrotasks();

      fireEvent.keyDown(screen.getByRole('option', { name: 'b' }), { key: 'ArrowDown' });

      await flushMicrotasks();

      const itemC = screen.getByRole('option', { name: 'c' });
      fireEvent.keyDown(itemC, { key: 'Home', ctrlKey: true, shiftKey: true });

      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'c']);
    });

    it.each(multipleModes)(
      'Shift+Arrow deselects preselected items that leave the range in $name mode',
      async ({ multiple }) => {
        const handleValueChange = vi.fn();

        await render(
          <Listbox.Root
            multiple={multiple}
            defaultValue={['b', 'd']}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const option = (name: string) => screen.getByRole('option', { name });
        await act(async () => option('b').focus());

        fireEvent.keyDown(option('b'), { key: 'ArrowDown', shiftKey: true });
        await flushMicrotasks();
        fireEvent.keyDown(option('c'), { key: 'ArrowDown', shiftKey: true });
        await flushMicrotasks();
        expect(option('d')).toHaveFocus();
        expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'd', 'c']);
        fireEvent.keyDown(option('d'), { key: 'ArrowUp', shiftKey: true });
        await flushMicrotasks();
        expect(option('d')).toHaveAttribute('aria-selected', 'false');
        fireEvent.keyDown(option('c'), { key: 'ArrowUp', shiftKey: true });
        await flushMicrotasks();
        fireEvent.keyDown(option('b'), { key: 'ArrowUp', shiftKey: true });
        await flushMicrotasks();

        expect(option('a')).toHaveAttribute('data-highlighted');
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([
          ['b', 'd', 'c'],
          ['b', 'c'],
          ['b'],
          ['b', 'a'],
        ]);
      },
    );

    it.each([
      { name: 'moves away', keys: '{ArrowDown}', focused: 'c', selection: ['a', 'b', 'c'] },
      {
        name: 'moves away and returns',
        keys: '{ArrowDown}{ArrowUp}',
        focused: 'b',
        selection: ['a', 'b'],
      },
    ])(
      'Shift+Arrow starts a new range after focus $name without Shift',
      async ({ keys, focused, selection }) => {
        const { user } = await render(
          <Listbox.Root multiple defaultValue={['a']}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const option = (name: string) => screen.getByRole('option', { name });
        await act(async () => option('a').focus());

        await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
        expect(option('b')).toHaveFocus();
        expect(option('b')).toHaveAttribute('aria-selected', 'true');
        await user.keyboard(keys);
        expect(option(focused)).toHaveFocus();
        await user.keyboard('{Shift>}{ArrowUp}{/Shift}');

        expect(
          screen.getAllByRole('option', { selected: true }).map((item) => item.textContent),
        ).toEqual(selection);
      },
    );

    it('Shift+Arrow starts from the item the selection moved to by typing, in opt-in mode', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" activateOnFocus onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="Apple">Apple</Listbox.Item>
            <Listbox.Item value="Banana">Banana</Listbox.Item>
            <Listbox.Item value="Cherry">Cherry</Listbox.Item>
            <Listbox.Item value="Date">Date</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      fireEvent.click(option('Apple'));
      await act(async () => option('Apple').focus());
      fireEvent.click(option('Banana'), { shiftKey: true });
      await act(async () => option('Banana').focus());
      fireEvent.keyDown(option('Banana'), { key: 'C', shiftKey: true });
      await flushMicrotasks();
      expect(option('Cherry')).toHaveFocus();
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Cherry']);

      fireEvent.keyDown(option('Cherry'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Cherry', 'Date']);
    });

    it.each(multipleModes)(
      'Shift+Arrow shrinks a Shift+click range and keeps unrelated selections in $name mode',
      async ({ multiple }) => {
        const { user } = await render(
          <Listbox.Root multiple={multiple} defaultValue={['a', 'd']}>
            <Listbox.List>
              {['a', 'b', 'c', 'd', 'e'].map((value) => (
                <Listbox.Item key={value} value={value}>
                  {value}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>,
        );
        const [outside, anchor, near, preselected, far] = screen.getAllByRole('option');
        const selected = () => screen.getAllByRole('option', { selected: true });

        expect(selected()).toEqual([outside, preselected]);
        await user.keyboard('{Control>}');
        await user.click(anchor);
        await user.keyboard('{/Control}{Shift>}');
        await user.click(far);
        expect(selected()).toEqual([outside, anchor, near, preselected, far]);

        await user.keyboard('{ArrowUp}{ArrowUp}{/Shift}');
        expect(near).toHaveFocus();
        expect(selected()).toEqual([outside, anchor, near]);
      },
    );

    it('Shift+Arrow continues a range made with Shift+Click', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      fireEvent.click(option('a'));
      await act(async () => option('c').focus());
      fireEvent.click(option('c'), { shiftKey: true });
      await flushMicrotasks();
      fireEvent.keyDown(option('c'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();
      fireEvent.keyDown(option('d'), { key: 'ArrowUp', shiftKey: true });
      await flushMicrotasks();
      fireEvent.keyDown(option('c'), { key: 'ArrowUp', shiftKey: true });
      await flushMicrotasks();

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([
        ['a'],
        ['a', 'b', 'c'],
        ['a', 'b', 'c', 'd'],
        ['a', 'b', 'c'],
        ['a', 'b'],
      ]);
    });

    it('Shift+Click extends from the anchor of a range made with Shift+Arrow', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
            <Listbox.Item value="e">e</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      fireEvent.click(option('a'));
      await act(async () => option('d').focus());
      fireEvent.keyDown(option('d'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();
      fireEvent.click(option('c'), { shiftKey: true });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([
        ['a'],
        ['a', 'd', 'e'],
        ['a', 'd', 'c'],
      ]);
    });

    it('Shift+Arrow starts a new range from the focused item after typing moved focus', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="Apple">Apple</Listbox.Item>
            <Listbox.Item value="Cherry">Cherry</Listbox.Item>
            <Listbox.Item value="Banana">Banana</Listbox.Item>
            <Listbox.Item value="Fig">Fig</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      await act(async () => option('Apple').focus());

      fireEvent.keyDown(option('Apple'), { key: 'B', shiftKey: true });
      await flushMicrotasks();
      expect(option('Banana')).toHaveFocus();

      fireEvent.keyDown(option('Banana'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Banana', 'Fig']);
    });

    it('keeps the selection when a Shift+Arrow range contains only disabled items', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['c']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a" disabled>
              a
            </Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      await act(async () => option('a').focus());
      expect(option('c')).toHaveAttribute('aria-selected', 'true');
      fireEvent.keyDown(option('a'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();

      expect(option('b')).toHaveFocus();
      expect(option('c')).toHaveAttribute('aria-selected', 'true');
      expect(handleValueChange).not.toHaveBeenCalled();
    });

    it('Shift+ArrowDown focuses disabled options without selecting them', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      await act(() => itemA.focus());
      fireEvent.keyDown(itemA, { key: 'ArrowDown', shiftKey: true });

      await flushMicrotasks();

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
    });

    it.each([
      {
        name: 'Ctrl+Shift+Home',
        key: 'Home',
        outside: 'd',
        focused: 'b',
        rangeEnd: 'a',
        range: ['d', 'a', 'b'],
        shiftClicked: 'c',
        extended: ['d', 'a', 'b', 'c'],
      },
      {
        name: 'Ctrl+Shift+End',
        key: 'End',
        outside: 'a',
        focused: 'c',
        rangeEnd: 'd',
        range: ['a', 'c', 'd'],
        shiftClicked: 'b',
        extended: ['a', 'c', 'd', 'b'],
      },
    ])(
      '$name selects up to the end of the list, preserving selections outside the range, and moves focus and the range anchor there',
      async ({ key, outside, focused, rangeEnd, range, shiftClicked, extended }) => {
        const handleValueChange = vi.fn();

        await render(
          <Listbox.Root multiple defaultValue={[]} onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
              <Listbox.Item value="d">d</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const option = (name: string) => screen.getByRole('option', { name });
        fireEvent.click(option(outside));
        await act(async () => option(focused).focus());
        expect(option(focused)).toHaveFocus();

        fireEvent.keyDown(option(focused), { key, ctrlKey: true, shiftKey: true });
        await flushMicrotasks();

        expect(handleValueChange.mock.calls[1][0]).toEqual(range);
        expect(option(rangeEnd)).toHaveFocus();

        // The next Shift+Click extends from the end of the list, where focus moved.
        fireEvent.click(option(shiftClicked), { shiftKey: true });

        expect(handleValueChange.mock.calls[2][0]).toEqual(extended);
        fireEvent.click(option(rangeEnd), { shiftKey: true });
        expect(handleValueChange.mock.calls[3][0]).toEqual([outside, rangeEnd]);
      },
    );

    describe('horizontal orientation', () => {
      it.each([
        {
          name: 'Shift+ArrowRight extends the selection to the next option',
          key: 'ArrowRight',
          expected: [['b', 'c']],
        },
        { name: 'Shift+ArrowDown does not select', key: 'ArrowDown', expected: [] },
      ])('$name', async ({ key, expected }) => {
        const handleValueChange = vi.fn();

        await render(
          <Listbox.Root
            multiple
            orientation="horizontal"
            defaultValue={[]}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const list = screen.getByRole('listbox');
        await act(async () => list.focus());
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowRight' });

        await flushMicrotasks();

        const itemB = screen.getByRole('option', { name: 'b' });
        expect(itemB).toHaveFocus();

        fireEvent.keyDown(itemB, { key, shiftKey: true });

        await flushMicrotasks();

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(expected);
      });
    });

    describe('horizontal RTL orientation', () => {
      it('Shift+ArrowLeft extends the selection to the next option in RTL', async () => {
        const handleValueChange = vi.fn();

        await render(
          <DirectionProvider direction="rtl">
            <Listbox.Root
              multiple
              orientation="horizontal"
              defaultValue={[]}
              onValueChange={handleValueChange}
            >
              <Listbox.List>
                <Listbox.Item value="a">a</Listbox.Item>
                <Listbox.Item value="b">b</Listbox.Item>
                <Listbox.Item value="c">c</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          </DirectionProvider>,
        );

        const list = screen.getByRole('listbox');
        await act(async () => list.focus());
        // In RTL, ArrowLeft moves forward (next)
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowLeft' });

        await flushMicrotasks();

        // Item b is now focused; Shift+ArrowLeft extends the selection to c (next in RTL)
        fireEvent.keyDown(screen.getByRole('option', { name: 'b' }), {
          key: 'ArrowLeft',
          shiftKey: true,
        });

        await flushMicrotasks();

        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toEqual(['b', 'c']);
      });
    });
  });

  describe('disabled', () => {
    it('preserves selected items outside the Shift+Click range in opt-in mode', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a', 'b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.keyboard('{Control>}');
      await user.click(screen.getByRole('option', { name: 'c' }));
      await user.keyboard('{/Control}');
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'b', 'c']);
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'd' }));
      await user.keyboard('{/Shift}');

      expect(handleValueChange).toHaveBeenLastCalledWith(['a', 'b', 'c', 'd'], expect.anything());
    });

    it('moves a single selection off a selected disabled item when another item is clicked', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root defaultValue="c" onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c" disabled>
              c
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('aria-selected', 'true');

      await user.click(screen.getByRole('option', { name: 'a' }));

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['a']);
    });

    it('keeps a selected disabled item selected when Ctrl+A selects all', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple defaultValue={['b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c" disabled>
              c
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b']);
    });

    it.each([
      { name: 'Enter', key: 'Enter' },
      { name: 'Space', key: ' ' },
      { name: 'click', key: null },
    ])('does not select a focused disabled item on $name', async ({ key }) => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());
      expect(itemB).toHaveAttribute('data-highlighted');

      if (key === null) {
        await user.click(itemB);
      } else {
        fireEvent.keyDown(itemB, { key });
        fireEvent.keyUp(itemB, { key });
      }
      await flushMicrotasks();

      expect(handleValueChange).not.toHaveBeenCalled();
    });

    it('ignores a press on a disabled item, so a range still extends from the earlier press', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a" disabled>
              a
            </Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const option = (name: string) => screen.getByRole('option', { name });
      fireEvent.click(option('c'));
      fireEvent.click(option('a'));
      fireEvent.click(option('d'), { shiftKey: true });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['c', 'd']);
    });

    it('ignores disabled items when selecting and shrinking a range', async () => {
      const handleValueChange = vi.fn();

      const { user } = await render(
        <Listbox.Root multiple defaultValue={['b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled>
              b
            </Listbox.Item>
            <Listbox.Item value="c" disabled>
              c
            </Listbox.Item>
            <Listbox.Item value="d">d</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'a' }));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'a']);
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'd' }));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'a', 'd']);
      await user.click(screen.getByRole('option', { name: 'a' }));
      await user.keyboard('{/Shift}');
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'a']);
    });
  });

  describe('prop: disabled', () => {
    it.each([
      { name: 'stays on an item', start: 1 },
      { name: 'moves between items', start: 0 },
    ])('restores the highlight and tab stop when focus $name while disabled', async ({ start }) => {
      function App(props: { disabled: boolean; value: string }) {
        return (
          <Listbox.Root {...props}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps, user } = await render(<App disabled={false} value="a" />);
      const items = screen.getAllByRole('option');
      const [, b, c] = items;
      await act(async () => items[start].focus());
      expect(items[start]).toHaveAttribute('data-highlighted');
      await setProps({ disabled: true });
      expect(items[start]).not.toHaveAttribute('data-highlighted');
      await act(async () => b.focus());
      expect(b).not.toHaveAttribute('data-highlighted');
      expect(b.tabIndex).toBe(-1);
      await setProps({ disabled: true, value: 'c' });
      await setProps({ disabled: false, value: 'c' });
      expect(b).toHaveFocus();
      expect(b).toHaveAttribute('data-highlighted');
      expect(b.tabIndex).toBe(0);
      await user.keyboard('{ArrowDown}');
      expect(c).toHaveFocus();
    });

    function renderDisabledList(props: Partial<Listbox.Root.Props<string, true>> = {}) {
      return render(
        <Listbox.Root multiple disabled defaultValue={['a']} {...props}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('does not select an item on click', async () => {
      const handleValueChange = vi.fn();
      const { user } = await renderDisabledList({ onValueChange: handleValueChange });

      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange).not.toHaveBeenCalled();
    });

    it('marks the list and its items as disabled and takes them out of the tab order', async () => {
      await renderDisabledList();

      const list = screen.getByRole('listbox');
      expect(list).toHaveAttribute('data-disabled');
      expect(list).toHaveAttribute('tabindex', '-1');
      const options = screen.getAllByRole('option');
      expect(options.map((option) => option.getAttribute('aria-disabled'))).toEqual([
        'true',
        'true',
        'true',
      ]);
      expect(options.map((option) => option.hasAttribute('data-disabled'))).toEqual([
        true,
        true,
        true,
      ]);
      expect(options.map((option) => option.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1']);
    });

    it.skipIf(isJSDOM)('skips a scrollable disabled list with Shift+Tab and Tab', async () => {
      const { userEvent } = await import('vitest/browser');
      await render(
        <div>
          <input />
          <Listbox.Root disabled>
            <Listbox.List style={{ height: 20, overflow: 'auto' }}>
              <Listbox.Item value="a" style={{ height: 20 }}>
                a
              </Listbox.Item>
              <Listbox.Item value="b" style={{ height: 20 }}>
                b
              </Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
          <input />
        </div>,
      );

      const list = screen.getByRole('listbox');
      expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
      const [before, after] = screen.getAllByRole('textbox');
      after.focus();
      expect(after).toHaveFocus();

      await userEvent.tab({ shift: true });
      expect(before).toHaveFocus();
      await userEvent.tab();
      expect(after).toHaveFocus();
    });

    it('keeps focus on the disabled list when focused by script', async () => {
      await renderDisabledList();
      const list = screen.getByRole('listbox');
      expect(list).not.toHaveFocus();
      await act(async () => list.focus());
      expect(list).toHaveFocus();
    });

    it.each([
      { name: 'ArrowDown', init: { key: 'ArrowDown' } },
      { name: 'End', init: { key: 'End' } },
      { name: 'Shift+ArrowDown', init: { key: 'ArrowDown', shiftKey: true } },
      { name: 'a typed character', init: { key: 'c' } },
      { name: 'Ctrl+A', init: { key: 'a', ctrlKey: true } },
      { name: 'Enter', init: { key: 'Enter' } },
      { name: 'Space', init: { key: ' ' } },
    ])('ignores $name', async ({ init }) => {
      const handleValueChange = vi.fn();
      const handleItemHighlighted = vi.fn();
      await renderDisabledList({
        onValueChange: handleValueChange,
        onItemHighlighted: handleItemHighlighted,
      });

      // A press can still put focus on an item of a disabled list.
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());

      fireEvent.keyDown(itemB, init);
      fireEvent.keyUp(itemB, init);
      await flushMicrotasks();

      expect(itemB).toHaveFocus();
      expect(handleValueChange).not.toHaveBeenCalled();
      expect(handleItemHighlighted).not.toHaveBeenCalled();
    });
  });

  describe('typeahead', () => {
    it('narrows the match as more characters are typed', async () => {
      const { user } = await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="apple">Apple</Listbox.Item>
            <Listbox.Item value="cherry">Cherry</Listbox.Item>
            <Listbox.Item value="chocolate">Chocolate</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

      await user.keyboard('c');
      expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();

      await user.keyboard('ho');
      expect(screen.getByRole('option', { name: 'Chocolate' })).toHaveFocus();
    });

    it('matches a selected item by its text without the indicator', async () => {
      const { user } = await render(
        <Listbox.Root defaultValue="banana">
          <Listbox.List>
            <Listbox.Item value="apple">Apple</Listbox.Item>
            <Listbox.Item value="banana">
              <Listbox.ItemIndicator>✔️</Listbox.ItemIndicator>
              Banana
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

      await user.keyboard('b');

      expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
    });

    it('matches the current label prop of an item', async () => {
      function App(props: { label: string }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="status" label={props.label}>
                Status
              </Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { user, setProps } = await render(<App label="Draft" />);
      await setProps({ label: 'Published' });
      await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

      await user.keyboard('p');

      expect(screen.getByRole('option', { name: 'Status' })).toHaveFocus();
    });

    it('matches the current text of an item whose content changed', async () => {
      function App(props: { status: string }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="archived">Archived</Listbox.Item>
              <Listbox.Item value="status">{props.status}</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { user, setProps } = await render(<App status="Draft" />);
      await setProps({ status: 'Published' });
      await act(async () => screen.getByRole('option', { name: 'Archived' }).focus());

      await user.keyboard('p');

      expect(screen.getByRole('option', { name: 'Published' })).toHaveFocus();
    });

    describe('other key handlers', () => {
      function renderList(props: {
        onListKeyDown?: React.KeyboardEventHandler;
        onItemKeyDown?: React.KeyboardEventHandler;
      }) {
        return render(
          <Listbox.Root>
            <Listbox.List onKeyDown={props.onListKeyDown}>
              <Listbox.Item value="apple" onKeyDown={props.onItemKeyDown}>
                Apple
              </Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
      }

      it('lets a key that matches no item reach handlers on the item, the list and outside', async () => {
        const handleItemKeyDown = vi.fn();
        const handleListKeyDown = vi.fn();
        const handleDocumentKeyDown = vi.fn();
        document.addEventListener('keydown', handleDocumentKeyDown);

        try {
          const { user } = await renderList({
            onItemKeyDown: handleItemKeyDown,
            onListKeyDown: handleListKeyDown,
          });
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
          await user.keyboard('x');

          expect(handleItemKeyDown).toHaveBeenCalledTimes(1);
          expect(handleListKeyDown).toHaveBeenCalledTimes(1);
          expect(handleDocumentKeyDown).toHaveBeenCalledTimes(1);
        } finally {
          document.removeEventListener('keydown', handleDocumentKeyDown);
        }
      });

      it('keeps a key that matches an item from reaching handlers outside the list', async () => {
        const handleDocumentKeyDown = vi.fn();
        document.addEventListener('keydown', handleDocumentKeyDown);

        try {
          const { user } = await renderList({});
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
          await user.keyboard('b');

          expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
          expect(handleDocumentKeyDown).not.toHaveBeenCalled();
        } finally {
          document.removeEventListener('keydown', handleDocumentKeyDown);
        }
      });

      it.each([
        { name: 'does not match', prevent: true, focused: 'Apple' },
        { name: 'matches', prevent: false, focused: 'Banana' },
      ])(
        '$name an item when an item handler calls preventBaseUIHandler: $prevent',
        async ({ prevent, focused }) => {
          const { user } = await renderList({
            onItemKeyDown(event) {
              if (prevent) {
                (event as BaseUIEvent<React.KeyboardEvent>).preventBaseUIHandler();
              }
            },
          });
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
          await user.keyboard('b');

          expect(screen.getByRole('option', { name: focused })).toHaveFocus();
        },
      );

      // A list handler that prevents skips the list's whole key handler (mergeProps), so this
      // fails if the list merges its own handler before the user's. The item handler test above
      // is the one that reaches the `prevented` check before typeahead.
      it.each([
        { name: 'does not match', prevent: true, focused: 'Apple' },
        { name: 'matches', prevent: false, focused: 'Banana' },
      ])(
        '$name an item when a list handler calls preventBaseUIHandler: $prevent',
        async ({ prevent, focused }) => {
          const { user } = await renderList({
            onListKeyDown(event) {
              if (prevent) {
                (event as BaseUIEvent<React.KeyboardEvent>).preventBaseUIHandler();
              }
            },
          });
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
          await user.keyboard('b');

          expect(screen.getByRole('option', { name: focused })).toHaveFocus();
        },
      );
    });

    describe('typing session', () => {
      const { render: renderFakeTimers, clock } = createRenderer();

      clock.withFakeTimers();

      function renderFruits(rootProps: Listbox.Root.Props<string> = {}) {
        return renderFakeTimers(
          <Listbox.Root {...rootProps}>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
              <Listbox.Item value="cherry">Cherry</Listbox.Item>
              <Listbox.Item value="bacon">Bacon</Listbox.Item>
              <Listbox.Item value="banana split">Banana split</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
      }

      async function type(key: string) {
        fireEvent.keyDown(document.activeElement as HTMLElement, { key });
        await flushMicrotasks();
      }

      it('starts a new search after Enter pressed a match that is not rendered', async () => {
        const handleValueChange = vi.fn();
        await renderFakeTimers(
          <Listbox.Root items={['apple', 'banana', 'cherry']} onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="apple">apple</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'apple' }).focus());

        await type('b');
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();

        await type('Enter');
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);

        // Without the press, "bc" would match nothing and Enter would press banana again.
        await type('c');
        await type('Enter');
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana', 'cherry']);
      });

      it('keeps the first match while it matches the whole search', async () => {
        await renderFruits();
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        await type('a');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
      });

      it('starts a new search from the focused item after a pause', async () => {
        await renderFruits();
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        // Without the pause, "ba" would keep Banana.
        clock.tick(TYPEAHEAD_RESET_MS);
        await type('a');
        expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      });

      it('selects with Space and starts a new search once the search has ended', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        clock.tick(TYPEAHEAD_RESET_MS);
        await type(' ');
        fireEvent.keyUp(document.activeElement as HTMLElement, { key: ' ' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);

        await type('c');
        expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
      });

      it('selects with Space right after typing when no label matches with it', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        const banana = screen.getByRole('option', { name: 'Banana' });
        expect(banana).toHaveFocus();
        expect(handleValueChange).not.toHaveBeenCalled();

        await type(' ');
        fireEvent.keyUp(banana, { key: ' ' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);

        // "bc" would match nothing.
        await type('c');
        expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
      });

      it('cycles through matches when the same letter is typed again', async () => {
        await renderFruits();
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        await type('b');
        expect(screen.getByRole('option', { name: 'Bacon' })).toHaveFocus();
      });

      it('continues a multi-word search without selecting the focused item on Space', async () => {
        const handleValueChange = vi.fn();
        const handleClick = vi.fn();
        await renderFakeTimers(
          <Listbox.Root defaultValue="chicago" onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="chicago">Chicago</Listbox.Item>
              <Listbox.Item value="new-york" onClick={handleClick}>
                New York
              </Listbox.Item>
              <Listbox.Item value="new-jersey">New Jersey</Listbox.Item>
              <Listbox.Item value="japan">Japan</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        const chicago = screen.getByRole('option', { name: 'Chicago' });
        await act(async () => chicago.focus());
        expect(chicago).toHaveAttribute('aria-selected', 'true');

        await type('n');
        await type('e');
        await type('w');
        const newYork = screen.getByRole('option', { name: 'New York' });
        expect(newYork).toHaveFocus();
        const getLabel = vi.spyOn(ListboxStore.prototype, 'getLabelAt');
        await type(' ');
        // Capture and bubble share the match, starting after Chicago.
        expect(getLabel).toHaveBeenCalledTimes(1);
        fireEvent.keyUp(newYork, { key: ' ' });
        await type('j');

        expect(screen.getByRole('option', { name: 'New Jersey' })).toHaveFocus();
        expect(chicago).toHaveAttribute('aria-selected', 'true');
        expect(handleClick).not.toHaveBeenCalled();
        expect(handleValueChange).not.toHaveBeenCalled();
      });

      it('moves focus on Space when only a longer label matches the search', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        for (const key of 'banana') {
          // eslint-disable-next-line no-await-in-loop
          await type(key);
        }
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
        await type(' ');
        fireEvent.keyUp(document.activeElement as HTMLElement, { key: ' ' });

        expect(screen.getByRole('option', { name: 'Banana split' })).toHaveFocus();
        expect(handleValueChange).not.toHaveBeenCalled();
      });

      it('cycles through matches even when another label starts with a different doubled letter', async () => {
        await renderFakeTimers(
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="aaron">Aaron</Listbox.Item>
              <Listbox.Item value="bob">Bob</Listbox.Item>
              <Listbox.Item value="bill">Bill</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'Aaron' }).focus());
        await type('b');
        expect(screen.getByRole('option', { name: 'Bob' })).toHaveFocus();
        await type('b');
        expect(screen.getByRole('option', { name: 'Bill' })).toHaveFocus();
      });

      it.each([
        { name: 'propagates', allow: true, calls: 1 },
        { name: 'stops', allow: false, calls: 0 },
      ])(
        '$name a matching key in opt-in mode when allowPropagation is called: $allow',
        async ({ allow, calls }) => {
          const onKeyDown = vi.fn();
          await renderFakeTimers(
            <div onKeyDown={onKeyDown}>
              <Listbox.Root
                multiple="opt-in"
                activateOnFocus
                onValueChange={(_, details) => {
                  if (allow) {
                    details.allowPropagation();
                  }
                }}
              >
                <Listbox.List>
                  <Listbox.Item value="a">Apple</Listbox.Item>
                  <Listbox.Item value="b">Banana</Listbox.Item>
                </Listbox.List>
              </Listbox.Root>
            </div>,
          );
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
          await type('b');
          expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute('data-selected');
          expect(onKeyDown).toHaveBeenCalledTimes(calls);
        },
      );

      it('starts a new search after Enter pressed the match', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        const banana = screen.getByRole('option', { name: 'Banana' });
        expect(banana).toHaveFocus();

        await type('Enter');
        fireEvent.keyUp(banana, { key: 'Enter' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);

        // Without the press, "ba" would keep Banana.
        await type('a');
        expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      });

      it.each([
        { name: 'onKeyDown prop', useRender: false },
        { name: 'render prop onKeyDown', useRender: true },
      ])(
        'starts a new search after an item handler prevents a key when the list has $name',
        async ({ useRender }) => {
          const handleListKeyDown = vi.fn();
          await renderFakeTimers(
            <Listbox.Root>
              <Listbox.List
                onKeyDown={useRender ? undefined : handleListKeyDown}
                render={useRender ? <div onKeyDown={handleListKeyDown} /> : undefined}
              >
                <Listbox.Item value="apple">Apple</Listbox.Item>
                <Listbox.Item
                  value="banana"
                  onKeyDown={(event) => {
                    if (event.key === 'x') {
                      event.preventBaseUIHandler();
                    }
                  }}
                >
                  Banana
                </Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );
          await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

          await type('b');
          const banana = screen.getByRole('option', { name: 'Banana' });
          expect(banana).toHaveFocus();

          await type('x');
          expect(handleListKeyDown).toHaveBeenCalled();

          // Without ending the session on "x", "ba" would keep Banana.
          await type('a');
          expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
        },
      );

      it.each([
        {
          name: 'Ctrl+A',
          keyEvent: { key: 'a', ctrlKey: true },
          disabledApple: false,
        },
        {
          name: 'ArrowUp at the first item',
          keyEvent: { key: 'ArrowUp' },
          disabledApple: false,
        },
        {
          name: 'Home at the first item',
          keyEvent: { key: 'Home' },
          disabledApple: false,
        },
        {
          name: 'Escape',
          keyEvent: { key: 'Escape' },
          disabledApple: false,
        },
        {
          name: 'Enter on a disabled item',
          keyEvent: { key: 'Enter' },
          disabledApple: true,
        },
      ])(
        'starts a new search after $name keeps focus on the match',
        async ({ keyEvent, disabledApple }) => {
          await renderFakeTimers(
            <Listbox.Root multiple>
              <Listbox.List>
                <Listbox.Item value="apple" disabled={disabledApple}>
                  Apple
                </Listbox.Item>
                <Listbox.Item value="banana">Banana</Listbox.Item>
                <Listbox.Item value="cherry">Cherry</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );
          const apple = screen.getByRole('option', { name: 'Apple' });
          const banana = screen.getByRole('option', { name: 'Banana' });
          await act(async () => banana.focus());

          await type('a');
          expect(apple).toHaveFocus();

          fireEvent.keyDown(apple, keyEvent);
          await flushMicrotasks();
          expect(apple).toHaveFocus();

          // Without ending the session, "ab" would fail to match Banana.
          await type('b');
          expect(banana).toHaveFocus();
        },
      );

      it('keeps the typing session across Shift when typing an uppercase letter', async () => {
        await renderFruits();
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        const banana = screen.getByRole('option', { name: 'Banana' });
        expect(banana).toHaveFocus();

        fireEvent.keyDown(banana, { key: 'Shift', shiftKey: true });
        fireEvent.keyDown(banana, { key: 'A', shiftKey: true });
        await flushMicrotasks();

        // "bA" continues matching Banana instead of jumping to Apple.
        expect(banana).toHaveFocus();
      });

      it.each([
        {
          name: 'Enter',
          press: (item: HTMLElement) => {
            fireEvent.keyDown(item, { key: 'Enter' });
            fireEvent.keyUp(item, { key: 'Enter' });
          },
        },
        {
          name: 'Ctrl+Space',
          press: (item: HTMLElement) => {
            fireEvent.keyDown(item, { key: ' ', ctrlKey: true });
            fireEvent.keyUp(item, { key: ' ', ctrlKey: true });
          },
        },
        {
          name: 'a click',
          press: (item: HTMLElement) => {
            fireEvent.click(item, { detail: 1 });
          },
        },
      ])('toggles the match with Space after $name pressed it', async ({ press }) => {
        const handleValueChange = vi.fn();
        await renderFakeTimers(
          <Listbox.Root multiple onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
              <Listbox.Item value="cherry">Cherry</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        const banana = screen.getByRole('option', { name: 'Banana' });
        expect(banana).toHaveFocus();

        press(banana);
        await flushMicrotasks();
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['banana']]);

        await type(' ');
        fireEvent.keyUp(banana, { key: ' ' });

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['banana'], []]);
      });

      it.each([
        { name: 'an arrow key', moveFocus: async () => type('ArrowDown') },
        {
          name: 'another way',
          moveFocus: async () =>
            act(async () => screen.getByRole('option', { name: 'Cherry' }).focus()),
        },
      ])('selects with Space once $name moved focus off the match', async ({ moveFocus }) => {
        const handleValueChange = vi.fn();
        await renderFakeTimers(
          <Listbox.Root multiple onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
              <Listbox.Item value="cherry">Cherry</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        await moveFocus();
        const cherry = screen.getByRole('option', { name: 'Cherry' });
        expect(cherry).toHaveFocus();

        await type(' ');
        fireEvent.keyUp(cherry, { key: ' ' });

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['cherry']]);
      });

      it('selects with Space after focus left the match and came back', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        const banana = screen.getByRole('option', { name: 'Banana' });
        expect(banana).toHaveFocus();

        await act(async () => screen.getByRole('option', { name: 'Cherry' }).focus());
        await act(async () => banana.focus());
        await type(' ');
        fireEvent.keyUp(banana, { key: ' ' });

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);
      });

      it('starts a new search after an arrow key moved focus off the match', async () => {
        await renderFruits();
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        await type('ArrowDown');
        expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();

        // Continuing the search as "ba" would go back to Banana.
        await type('a');
        expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      });

      it('starts a new search after focus leaves the list', async () => {
        await renderFakeTimers(
          <div>
            <button>Outside</button>
            <Listbox.Root>
              <Listbox.List>
                <Listbox.Item value="apple">Apple</Listbox.Item>
                <Listbox.Item value="banana">Banana</Listbox.Item>
                <Listbox.Item value="cherry">Cherry</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          </div>,
        );
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        await act(async () => screen.getByRole('button', { name: 'Outside' }).focus());
        await act(async () => screen.getByRole('option', { name: 'Banana' }).focus());
        // Without the clock moving, this would continue the search as "bc" and match nothing.
        await type('c');

        expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
      });

      it.each([
        {
          name: 'Shift+Space selects a range with multiple selection',
          multiple: true as const,
          modifier: { shiftKey: true },
          expected: ['apple', 'banana', 'cherry'],
        },
        {
          name: 'Ctrl+Space toggles the focused item in opt-in mode',
          multiple: 'opt-in' as const,
          modifier: { ctrlKey: true },
          expected: ['apple', 'cherry'],
        },
      ])('$name while a search is in progress', async ({ multiple, modifier, expected }) => {
        const handleValueChange = vi.fn();
        await renderFakeTimers(
          <Listbox.Root
            multiple={multiple}
            defaultValue={['apple']}
            onValueChange={handleValueChange}
          >
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
              <Listbox.Item value="banana">Banana</Listbox.Item>
              <Listbox.Item value="cherry">Cherry</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('c');
        expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
        expect(handleValueChange).not.toHaveBeenCalled();

        const cherry = screen.getByRole('option', { name: 'Cherry' });
        fireEvent.keyDown(cherry, { key: ' ', ...modifier });
        fireEvent.keyUp(cherry, { key: ' ', ...modifier });
        await flushMicrotasks();

        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toEqual(expected);
      });
    });
  });

  describe('an item with a null value', () => {
    function NoneList(props: Listbox.Root.Props<string | null>) {
      return (
        <Listbox.Root {...props}>
          <Listbox.List>
            <Listbox.Item value={null}>None</Listbox.Item>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>
      );
    }

    it.each([
      {
        name: 'not selected while the value is another item',
        props: { defaultValue: 'a' },
        expected: 'false',
      },
      { name: 'selected while the value is null', props: { value: null }, expected: 'true' },
    ])('is $name', async ({ props, expected }) => {
      await render(<NoneList {...props} />);
      expect(screen.getByRole('option', { name: 'None' })).toHaveAttribute(
        'aria-selected',
        expected,
      );
    });

    it('becomes selected when pressed', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <NoneList defaultValue="a" onValueChange={handleValueChange} />,
      );

      await user.click(screen.getByRole('option', { name: 'None' }));

      expect(handleValueChange.mock.calls[0][0]).toBe(null);
      expect(screen.getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('selected values that no item has', () => {
    function FilteredList(props: Partial<Listbox.Root.Props<string, true>>) {
      const items = ['c', 'd', 'e'];
      return (
        <Listbox.Root multiple defaultValue={['a']} {...props}>
          <Listbox.List>
            {items.map((item) => (
              <Listbox.Item key={item} value={item}>
                {item}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }

    it('drops them when Ctrl+A selects every item', async () => {
      const handleValueChange = vi.fn();
      await render(<FilteredList onValueChange={handleValueChange} />);

      await act(async () => screen.getByRole('option', { name: 'c' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['c', 'd', 'e']);
    });

    it('keeps them when Shift+Click selects and shrinks a range', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<FilteredList onValueChange={handleValueChange} />);

      await user.click(screen.getByRole('option', { name: 'c' }));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'c']);
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'd' }));
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'c', 'd']);
      await user.click(screen.getByRole('option', { name: 'c' }));
      await user.keyboard('{/Shift}');
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'c']);
    });

    it('keeps them when Ctrl+Shift+End adds a range to the selection', async () => {
      const handleValueChange = vi.fn();
      await render(<FilteredList onValueChange={handleValueChange} />);

      await act(async () => screen.getByRole('option', { name: 'd' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: 'End',
        ctrlKey: true,
        shiftKey: true,
      });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'd', 'e']);
    });
  });

  describe.skipIf(isJSDOM)('scroll position', () => {
    it('scrolls by one item when an arrow key moves past the visible items', async () => {
      const names = Array.from({ length: 40 }, (_, index) => `item ${index}`);
      const { user } = await render(
        <Listbox.Root defaultValue="item 0">
          <Listbox.List style={{ height: 100, overflow: 'auto' }}>
            {names.map((name) => (
              <Listbox.Item key={name} value={name} style={{ height: 20 }}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );

      const list = screen.getByRole('listbox');
      await act(async () => screen.getByRole('option', { name: 'item 0' }).focus());

      // The first five items fit, so the list stays where it is until the sixth.
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
      expect(screen.getByRole('option', { name: 'item 4' })).toHaveFocus();
      expect(list.scrollTop).toBe(0);

      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('option', { name: 'item 5' })).toHaveFocus();
      expect(list.scrollTop).toBe(20);

      await user.keyboard('{ArrowDown}');
      expect(list.scrollTop).toBe(40);
    });
  });

  describe('range selection when the items change', () => {
    function ChangingList(props: {
      names: string[];
      disabled?: string;
      defaultValue?: string[];
      multiple: true | 'opt-in';
    }) {
      return (
        <Listbox.Root multiple={props.multiple} defaultValue={props.defaultValue}>
          <Listbox.List>
            {props.names.map((name) => (
              <Listbox.Item key={name} value={name} disabled={props.disabled === name}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }

    const option = (name: string) => screen.getByRole('option', { name });
    const selected = () =>
      screen.getAllByRole('option', { selected: true }).map((item) => item.textContent);

    it.each(multipleModes)(
      'keeps a selection revealed between the endpoints when shrinking a filtered range in $name mode',
      async ({ multiple }) => {
        const { setProps, user } = await render(
          <ChangingList names={['a', 'b', 'c']} multiple={multiple} defaultValue={['b']} />,
        );
        expect(selected()).toEqual(['b']);
        await setProps({ names: ['a', 'c'] });

        if (multiple === 'opt-in') {
          await user.keyboard('{Control>}');
        }
        await user.click(option('a'));
        if (multiple === 'opt-in') {
          await user.keyboard('{/Control}');
        }
        await user.keyboard('{Shift>}');
        await user.click(option('c'));
        expect(selected()).toEqual(['a', 'c']);
        await setProps({ names: ['a', 'b', 'c'] });
        expect(selected()).toEqual(['a', 'b', 'c']);

        await user.click(option('a'));
        await user.keyboard('{/Shift}');
        expect(selected()).toEqual(['a', 'b']);
      },
    );

    it('shrinks a Shift+click range with Shift+Arrow after its members move', async () => {
      const { setProps, user } = await render(
        <ChangingList names={['a', 'b', 'c', 'd']} multiple />,
      );
      await user.click(option('a'));
      await user.keyboard('{Shift>}');
      await user.click(option('d'));
      expect(selected()).toEqual(['a', 'b', 'c', 'd']);

      // The old range included c, even though it has moved past the endpoint.
      await setProps({ names: ['a', 'b', 'd', 'c'] });
      expect(option('d')).toHaveFocus();
      await user.keyboard('{ArrowUp}{/Shift}');
      expect(option('b')).toHaveFocus();
      expect(selected()).toEqual(['a', 'b']);
    });

    it('keeps range members that became disabled or filtered out before shrinking', async () => {
      const { setProps, user } = await render(
        <ChangingList names={['a', 'b', 'c', 'd']} multiple />,
      );
      await user.click(option('a'));
      await user.keyboard('{Shift>}');
      await user.click(option('d'));
      expect(selected()).toEqual(['a', 'b', 'c', 'd']);

      await setProps({ names: ['a', 'c', 'd'], disabled: 'c' });
      await user.click(option('a'));
      await user.keyboard('{/Shift}');
      expect(selected()).toEqual(['a', 'c']);
      await setProps({ names: ['a', 'b', 'c', 'd'] });
      expect(selected()).toEqual(['a', 'b', 'c']);
    });

    it('extends a Shift+press range from the pressed item after earlier items are removed', async () => {
      const { setProps, user } = await render(
        <ChangingList names={['a', 'b', 'c', 'd', 'e', 'f']} multiple defaultValue={['f']} />,
      );
      await user.click(option('c'));
      await setProps({ names: ['c', 'd', 'e', 'f'] });
      expect(selected()).toEqual(['c', 'f']);
      await user.keyboard('{Shift>}');
      await user.click(option('e'));
      await user.keyboard('{/Shift}');

      expect(selected()).toEqual(['c', 'd', 'e', 'f']);
    });
  });

  it('keeps focus on the focused item when another item is removed', async () => {
    function App(props: { names: string[] }) {
      return (
        <Listbox.Root>
          <Listbox.List>
            {props.names.map((name) => (
              <Listbox.Item key={name} value={name}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }

    const { setProps } = await render(<App names={['a', 'b', 'c', 'd', 'e']} />);
    // Neither the default tab stop nor the item that takes the removed item's position, which
    // are where focus would go if the list took it.
    const itemD = screen.getByRole('option', { name: 'd' });
    await act(async () => itemD.focus());
    expect(itemD).toHaveFocus();

    await setProps({ names: ['a', 'c', 'd', 'e'] });

    expect(itemD).toHaveFocus();
    expect(itemD).toHaveAttribute('data-highlighted');
    expect(itemD).toHaveAttribute('tabindex', '0');

    // A press between items focuses the list, which passes focus on unless it's holding it for a
    // removed item.
    await act(async () => screen.getByRole('listbox').focus());

    expect(itemD).toHaveFocus();
  });

  describe('focus when the items change', () => {
    it.each([
      {
        name: 'the item that took its position, with the selected item before it',
        selected: 'a',
        removed: 'b',
        expected: 'c',
        previous: 'a',
      },
      {
        name: 'the item that took its position, with the selected item right after it',
        selected: 'c',
        removed: 'b',
        expected: 'c',
        previous: 'a',
      },
      {
        name: 'the item that took its position, with the selected item further after it',
        selected: 'e',
        removed: 'b',
        expected: 'c',
        previous: 'a',
      },
      {
        name: 'the last item when the focused item was the last one',
        selected: undefined,
        removed: 'e',
        expected: 'd',
        previous: 'c',
      },
    ])('moves focus to $name', async ({ selected, removed, expected, previous }) => {
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root defaultValue={selected}>
            <Listbox.List>
              {props.names.map((name) => (
                <Listbox.Item key={name} value={name}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const names = ['a', 'b', 'c', 'd', 'e'];
      const { setProps, user } = await render(<App names={names} />);
      await act(async () => screen.getByRole('option', { name: removed }).focus());
      expect(screen.getByRole('option', { name: removed })).toHaveFocus();

      await setProps({ names: names.filter((name) => name !== removed) });

      const nextItem = screen.getByRole('option', { name: expected });
      expect(nextItem).toHaveFocus();
      expect(
        screen.getAllByRole('option').filter((option) => option.getAttribute('tabindex') === '0'),
      ).toEqual([nextItem]);

      await user.keyboard('{ArrowUp}');

      expect(screen.getByRole('option', { name: previous })).toHaveFocus();
    });

    function NamedList(props: { names: string[]; keyPrefix?: string; disabled?: boolean }) {
      const { names, keyPrefix = '' } = props;
      return (
        <Listbox.Root disabled={props.disabled}>
          <Listbox.List>
            {names.map((name) => (
              <Listbox.Item key={keyPrefix + name} value={name}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }

    it.skipIf(isJSDOM).each([
      { name: 'an earlier item is removed', next: ['b', 'c', 'd'], focused: 'b', down: 'c' },
      { name: 'the focused item is removed', next: ['a', 'c', 'd'], focused: 'c', down: 'd' },
      {
        name: 'the items remount',
        next: ['a', 'b', 'c', 'd'],
        keyPrefix: 'new-',
        focused: 'b',
        down: 'c',
      },
    ])(
      'keeps focus, highlight and keyboard navigation in sync in a closed shadow root when $name',
      async ({ next, keyPrefix, focused, down }) => {
        const { userEvent } = await import('vitest/browser');
        const host = document.body.appendChild(document.createElement('div'));
        const root = host.attachShadow({ mode: 'closed' });
        const container = root.appendChild(document.createElement('div'));
        onTestFinished(() => host.remove());
        const { setProps } = await render(<NamedList names={['a', 'b', 'c', 'd']} />, {
          container,
        });
        const option = (name: string) => within(container).getByRole('option', { name });
        const itemB = option('b');
        await act(async () => itemB.focus());
        expect(root.activeElement).toBe(itemB);

        await setProps({ names: next, keyPrefix });

        const current = option(focused);
        expect(root.activeElement).toBe(current);
        expect(current).toHaveAttribute('data-highlighted');
        expect(current.tabIndex).toBe(0);

        // Native keyboard input reaches the focused option inside the closed root.
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => userEvent.keyboard('{ArrowDown}'));
        expect(root.activeElement).toBe(option(down));
      },
    );

    it('keeps the highlight and tab stop on a focused slotted item when an earlier item is removed', async () => {
      const host = document.body.appendChild(document.createElement('div'));
      const root = host.attachShadow({ mode: 'open' });
      const container = root.appendChild(document.createElement('div'));
      onTestFinished(() => host.remove());

      function SlottedList({ names }: { names: string[] }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              <slot />
              {ReactDOM.createPortal(
                names.map((name) => (
                  <Listbox.Item key={name} value={name}>
                    {name}
                  </Listbox.Item>
                )),
                host,
              )}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      const { setProps, user } = await render(<SlottedList names={['a', 'b', 'c', 'd']} />, {
        container,
      });
      const [, itemB, itemC] = within(host).getAllByRole('option');
      await act(async () => itemB.focus());
      expect(itemB).toHaveFocus();
      expect(root.activeElement).toBeNull();
      expect(itemB).toHaveAttribute('data-highlighted');

      await setProps({ names: ['b', 'c', 'd'] });

      expect(itemB).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
      expect(itemB.tabIndex).toBe(0);

      await user.keyboard('{ArrowDown}');
      expect(itemC).toHaveFocus();
    });

    it('keeps focus on the list when the focused item is removed while disabled', async () => {
      const { setProps } = await render(<NamedList names={['a', 'b']} disabled />);
      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      expect(itemA).toHaveFocus();

      await setProps({ names: ['b'] });

      expect(screen.getByRole('listbox')).toHaveFocus();
    });

    it('moves focus to the tab stop when the window does not have focus', async () => {
      const { setProps } = await render(<NamedList names={['a', 'b', 'c']} />);
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());
      // The document keeps its focused element while the window doesn't have focus.
      fireEvent.blur(itemB);
      await flushMicrotasks();
      expect(itemB).toHaveFocus();

      await setProps({ names: ['a', 'c'] });
      // The window gets focus back, which the document's focused element receives.
      fireEvent.focus(document.activeElement as HTMLElement);
      await flushMicrotasks();

      const itemA = screen.getByRole('option', { name: 'a' });
      expect(itemA).toHaveFocus();
      expect(itemA).toHaveAttribute('data-highlighted');
    });

    it.each([
      { name: 'at the same position', next: ['a', 'b', 'c'], index: 1 },
      { name: 'at another position', next: ['b', 'a', 'c'], index: 0 },
    ])('returns focus to the item when it renders again $name', async ({ next, index }) => {
      const { setProps, user } = await render(<NamedList names={['a', 'b', 'c']} />);
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());
      expect(itemB).toHaveFocus();

      // Another key makes React replace every item's element.
      await setProps({ names: next, keyPrefix: 'next-' });

      const nextItemB = screen.getByRole('option', { name: 'b' });
      expect(nextItemB).not.toBe(itemB);
      expect(nextItemB).toHaveFocus();
      expect(nextItemB).toHaveAttribute('tabindex', '0');

      await user.keyboard('{ArrowDown}');
      expect(screen.getAllByRole('option')[index + 1]).toHaveFocus();
    });
  });

  describe('prop: items', () => {
    it.each([
      { name: 'an object that is not a collection', items: { sans: 'Sans-serif' } },
      { name: 'a string', items: 'sans' },
      { name: 'an array of objects', items: [{ value: 'sans', label: 'Sans-serif' }] },
      { name: 'an array of groups', items: [{ label: 'Fonts', items: ['sans'] }] },
    ])('throws when `items` is $name', async ({ items }) => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      try {
        await expect(
          render(
            <Listbox.Root items={items as any}>
              <Listbox.List>
                <Listbox.Item value="sans">Sans-serif</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          ),
        ).rejects.toThrow(/nor a collection/);
      } finally {
        errorSpy.mockRestore();
      }
    });

    const WINDOW_SIZE = 5;
    const ALL_ITEMS = Array.from({ length: 100 }, (_, index) => `Item ${index}`);

    // Renders a window of 5 of the items, like a virtualizer, and scrolls the highlighted item into
    // view unless `follow` is false.
    function VirtualList(
      props: Omit<Listbox.Root.Props<string, boolean | 'opt-in'>, 'items'> & {
        names?: string[];
        start?: number;
        follow?: boolean;
        /** Passes `names` as a plain array rather than a collection. */
        plain?: boolean;
        /** Keys the items by position, so another item reuses an element when the data changes. */
        indexKeys?: boolean;
      },
    ) {
      const {
        names = ALL_ITEMS,
        plain = false,
        indexKeys = false,
        start: startProp = 0,
        follow = true,
        onItemHighlighted,
        ...rootProps
      } = props;
      const items = React.useMemo(
        () =>
          Listbox.createItems(names, {
            getValue: (name) => name,
            getLabel: (name) => name,
          }),
        [names],
      );
      const [start, setStart] = React.useState(startProp);
      React.useEffect(() => {
        setStart(startProp);
      }, [startProp]);

      const rendered = names.slice(start, start + WINDOW_SIZE);

      return (
        <div>
          <button>Before</button>
          <Listbox.Root
            {...rootProps}
            items={plain ? names : items}
            onItemHighlighted={(itemValue, eventDetails) => {
              onItemHighlighted?.(itemValue, eventDetails);
              const { index } = eventDetails;
              if (follow && index !== -1 && (index < start || index >= start + WINDOW_SIZE)) {
                setStart(Math.min(index, names.length - WINDOW_SIZE));
              }
            }}
          >
            <Listbox.List>
              {rendered.map((item, index) => (
                <Listbox.Item key={indexKeys ? start + index : item} value={item}>
                  {item}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
          <button>After</button>
        </div>
      );
    }

    it('treats `null` as a list without `items`', async () => {
      await render(
        <Listbox.Root items={null as unknown as undefined}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const item = screen.getByRole('option', { name: 'a' });
      expect(item).toHaveAttribute('tabindex', '0');
      expect(item).not.toHaveAttribute('aria-setsize');
    });

    describe.each([
      { name: 'their values', indexKeys: false },
      { name: 'their positions', indexKeys: true },
    ])('when the data changes along with rendered items keyed by $name', ({ indexKeys }) => {
      it('does not log an error when both are in a new order', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { setProps } = await render(<VirtualList indexKeys={indexKeys} />);

        await setProps({ names: [...ALL_ITEMS].reverse() });

        expect(screen.getAllByRole('option')[0]).toHaveTextContent('Item 99');
        expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-posinset', '1');
        expect(consoleErrorSpy.mock.calls).toEqual([]);
      });

      it('reports the highlighted item once, at its position in the new data', async () => {
        const handleItemHighlighted = vi.fn();
        const names = ['a', 'b', 'c', 'd', 'e'];
        const { setProps } = await render(
          <VirtualList
            indexKeys={indexKeys}
            names={names}
            onItemHighlighted={handleItemHighlighted}
          />,
        );
        await act(async () => screen.getByRole('option', { name: 'd' }).focus());
        handleItemHighlighted.mockClear();

        await setProps({ names: ['a', 'b', 'c', 'e'] });

        expect(screen.getByRole('option', { name: 'e' })).toHaveFocus();
        expect(
          handleItemHighlighted.mock.calls.map(([itemValue, eventDetails]) => [
            itemValue,
            eventDetails.index,
          ]),
        ).toEqual([['e', 3]]);
      });
    });

    it('moves focus past the rendered items once the next item renders', async () => {
      const handleItemHighlighted = vi.fn();
      await render(<VirtualList onItemHighlighted={handleItemHighlighted} />);

      await act(async () => screen.getByRole('option', { name: 'Item 4' }).focus());
      expect(screen.queryByRole('option', { name: 'Item 5' })).toBe(null);

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
      await flushMicrotasks();

      // Reported before item 5 renders, with its value from `items`.
      expect(handleItemHighlighted).toHaveBeenCalledWith(
        'Item 5',
        expect.objectContaining({ reason: 'keyboard', index: 5 }),
      );
      const item5 = screen.getByRole('option', { name: 'Item 5' });
      expect(item5).toHaveFocus();
      expect(item5).toHaveAttribute('data-highlighted');
    });

    it.each([
      { key: 'Home', edge: 'first', item: 'Item 0', index: 0 },
      { key: 'ArrowUp', edge: 'first', item: 'Item 0', index: 0 },
      { key: 'End', edge: 'last', item: 'Item 99', index: 99 },
      { key: 'ArrowDown', edge: 'last', item: 'Item 99', index: 99 },
    ])(
      'moves focus to the $edge item on $key when it holds the tab stop and a press gave the list focus',
      async ({ key, item, index }) => {
        const handleItemHighlighted = vi.fn();
        const { user } = await render(
          <VirtualList start={50} defaultValue={item} onItemHighlighted={handleItemHighlighted} />,
        );
        const list = screen.getByRole('listbox');
        await user.click(list);
        expect(list).toHaveFocus();
        expect(handleItemHighlighted).not.toHaveBeenCalled();

        fireEvent.keyDown(list, { key });
        await flushMicrotasks();

        expect(screen.getByRole('option', { name: item })).toHaveFocus();
        expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          item,
          expect.objectContaining({ reason: 'keyboard', index }),
        );
      },
    );

    it.each([
      { name: 'Home', key: 'Home' },
      { name: 'ArrowUp', key: 'ArrowUp' },
      { name: 'typing its label', key: 'f' },
    ])(
      'brings the first item back into view on $name while the list holds focus for it',
      async ({ key }) => {
        const names = ['First', ...ALL_ITEMS];
        const handleItemHighlighted = vi.fn();
        const { setProps } = await render(
          <VirtualList names={names} onItemHighlighted={handleItemHighlighted} />,
        );
        await act(async () => screen.getByRole('option', { name: 'First' }).focus());
        await setProps({ start: 50 });
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();
        handleItemHighlighted.mockClear();

        fireEvent.keyDown(list, { key });
        await flushMicrotasks();

        expect(screen.getByRole('option', { name: 'First' })).toHaveFocus();
        expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'First',
          expect.objectContaining({ reason: 'keyboard', index: 0 }),
        );
      },
    );

    it('does not press an item on Space when a press gave the list focus without an item to hold it for', async () => {
      const handleValueChange = vi.fn();
      await render(<VirtualList start={20} onValueChange={handleValueChange} />);
      const list = screen.getByRole('listbox');

      fireEvent.pointerDown(list);
      await act(async () => list.focus());
      expect(list).toHaveFocus();
      // The press leaves the list where it is, so the tab-stop item isn't highlighted either.
      expect(
        screen.getAllByRole('option').filter((option) => option.hasAttribute('data-highlighted')),
      ).toEqual([]);

      fireEvent.keyDown(list, { key: ' ' });

      expect(handleValueChange).not.toHaveBeenCalled();
    });

    it('does not look the selection up again when other items render', async () => {
      const numbers = Array.from({ length: 1000 }, (_, index) => index);
      const items = Listbox.createItems(numbers, {
        getValue: (number) => number,
        getLabel: (number) => String(number),
      });
      const indexOf = vi.spyOn(items as unknown as ListboxItems, 'indexOf');
      function App(props: { start: number }) {
        return (
          <Listbox.Root multiple items={items} defaultValue={numbers}>
            <Listbox.List>
              {numbers.slice(props.start, props.start + 10).map((number) => (
                <Listbox.Item key={number} value={number}>
                  {number}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App start={100} />);
      expect(indexOf.mock.calls.length).toBeGreaterThanOrEqual(numbers.length);
      indexOf.mockClear();

      await setProps({ start: 101 });

      expect(screen.getByRole('option', { name: '110' })).toBeVisible();
      expect(indexOf.mock.calls.length).toBeLessThan(numbers.length);
    });

    describe('when highlighting an item renders other items synchronously', () => {
      it.each([
        { name: 'an unrendered item', previous: 'stays rendered', keep: true, overscan: false },
        { name: 'an unrendered item', previous: 'stops rendering', keep: false, overscan: false },
        { name: 'a rendered item', previous: 'stays rendered', keep: true, overscan: true },
        { name: 'a rendered item', previous: 'stops rendering', keep: false, overscan: true },
      ])('moves focus to $name while the previous one $previous', async ({ keep, overscan }) => {
        const last = ALL_ITEMS.length - 1;
        const handleItemHighlighted = vi.fn();
        const handleValueChange = vi.fn();
        function App() {
          const [center, setCenter] = React.useState(0);
          const rendered = ALL_ITEMS.filter(
            (_, index) =>
              Math.abs(index - center) <= 2 ||
              (keep && index === 0) ||
              (overscan && index === last),
          );
          return (
            <Listbox.Root
              items={ALL_ITEMS}
              onValueChange={handleValueChange}
              onItemHighlighted={(itemValue, { index }) => {
                handleItemHighlighted(itemValue);
                if (index !== -1) {
                  ReactDOM.flushSync(() => setCenter(index));
                }
              }}
            >
              <Listbox.List>
                {rendered.map((item) => (
                  <Listbox.Item key={item} value={item}>
                    {item}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }
        await render(<App />);
        await act(async () => screen.getByRole('option', { name: 'Item 0' }).focus());
        expect(screen.queryAllByRole('option', { name: 'Item 99' })).toHaveLength(overscan ? 1 : 0);

        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });

        const lastItem = screen.getByRole('option', { name: 'Item 99' });
        expect(lastItem).toHaveFocus();
        expect(lastItem).toHaveAttribute('data-highlighted');
        expect(handleItemHighlighted.mock.calls).toEqual([['Item 0'], ['Item 99']]);

        fireEvent.keyDown(lastItem, { key: 'Enter' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['Item 99']);
      });
    });

    describe('when highlighting an item changes the data synchronously', () => {
      it.each([
        { name: 'with `items`', withItems: true },
        { name: 'without `items`', withItems: false },
      ])(
        'keeps focus on the current item when the next one is removed $name',
        async ({ withItems }) => {
          function App() {
            const [letters, setLetters] = React.useState(['a', 'b', 'c']);
            return (
              <Listbox.Root
                items={withItems ? letters : undefined}
                onItemHighlighted={(itemValue) => {
                  if (itemValue === 'b') {
                    ReactDOM.flushSync(() => setLetters(['a', 'c']));
                  }
                }}
              >
                <Listbox.Label>Letters</Listbox.Label>
                <Listbox.List>
                  {letters.map((letter) => (
                    <Listbox.Item key={letter} value={letter}>
                      {letter}
                    </Listbox.Item>
                  ))}
                </Listbox.List>
              </Listbox.Root>
            );
          }
          const { user } = await render(<App />);
          const itemA = screen.getByRole('option', { name: 'a' });
          await act(async () => itemA.focus());

          fireEvent.keyDown(itemA, { key: 'ArrowDown' });

          expect(screen.queryByRole('option', { name: 'b' })).toBe(null);
          expect(itemA).toHaveFocus();
          expect(itemA).toHaveAttribute('data-highlighted');

          await act(async () => itemA.blur());
          await user.click(screen.getByText('Letters'));
          expect(itemA).toHaveFocus();
        },
      );

      it.each([
        {
          name: 'an arrow key with activateOnFocus',
          withItems: true,
          shiftKey: false,
          selected: 'c',
        },
        {
          name: 'an arrow key with activateOnFocus',
          withItems: false,
          shiftKey: false,
          selected: 'c',
        },
        { name: 'Shift+Arrow', withItems: true, shiftKey: true, selected: ['a', 'c'] },
        { name: 'Shift+Arrow', withItems: false, shiftKey: true, selected: ['a', 'c'] },
      ])(
        'selects nothing when $name moves to an item that is removed (`items`: $withItems)',
        async ({ withItems, shiftKey, selected }) => {
          const handleValueChange = vi.fn();
          function App() {
            const [letters, setLetters] = React.useState(['a', 'b', 'c', 'd']);
            return (
              <Listbox.Root
                items={withItems ? letters : undefined}
                multiple={shiftKey}
                activateOnFocus={!shiftKey}
                onValueChange={(value) => handleValueChange(value)}
                onItemHighlighted={(itemValue) => {
                  if (itemValue === 'b') {
                    ReactDOM.flushSync(() => setLetters(['a', 'c', 'd']));
                  }
                }}
              >
                <Listbox.List>
                  {letters.map((letter) => (
                    <Listbox.Item key={letter} value={letter}>
                      {letter}
                    </Listbox.Item>
                  ))}
                </Listbox.List>
              </Listbox.Root>
            );
          }
          await render(<App />);
          const itemA = screen.getByRole('option', { name: 'a' });
          await act(async () => itemA.focus());

          fireEvent.keyDown(itemA, { key: 'ArrowDown', shiftKey });

          expect(screen.queryByRole('option', { name: 'b' })).toBe(null);
          expect(itemA).toHaveFocus();
          expect(handleValueChange).not.toHaveBeenCalled();

          // The next key press moves to an item that stays, and selects it.
          fireEvent.keyDown(itemA, { key: 'ArrowDown', shiftKey });

          expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
          expect(handleValueChange.mock.calls).toEqual([[selected]]);
        },
      );

      it('returns focus to a pressed item that stops rendering while the list holds focus for another', async () => {
        const handleValueChange = vi.fn();
        function App(props: { rendered: string[] }) {
          const [state, setState] = React.useState<{ items: string[]; rendered: string[] | null }>({
            items: ['a', 'b', 'c', 'd', 'e'],
            rendered: null,
          });
          const rendered = state.rendered ?? props.rendered;
          return (
            <Listbox.Root
              items={state.items}
              onValueChange={handleValueChange}
              onItemHighlighted={(itemValue) => {
                if (itemValue === 'd' && state.items.includes('b')) {
                  // Removing an item moves the pressed one out of the rendered window and back.
                  const items = ['a', 'c', 'd', 'e'];
                  ReactDOM.flushSync(() => setState({ items, rendered: ['e'] }));
                  ReactDOM.flushSync(() => setState({ items, rendered: ['d', 'e'] }));
                }
              }}
            >
              <Listbox.List>
                {rendered.map((letter) => (
                  <Listbox.Item key={letter} value={letter}>
                    {letter}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps } = await render(<App rendered={['a', 'b', 'c']} />);
        await act(async () => screen.getByRole('option', { name: 'a' }).focus());
        await setProps({ rendered: ['c', 'd', 'e'] });
        expect(screen.getByRole('listbox')).toHaveFocus();

        await act(async () => screen.getByRole('option', { name: 'd' }).focus());

        const itemD = screen.getByRole('option', { name: 'd' });
        expect(itemD).toHaveFocus();
        fireEvent.keyDown(itemD, { key: 'Enter' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['d']);
      });
    });

    describe('when the list has focus before the data loads', () => {
      function App(props: {
        items: string[];
        rendered: string[];
        onItemHighlighted?: Listbox.Root.Props<string>['onItemHighlighted'];
      }) {
        return (
          <Listbox.Root
            items={props.items}
            defaultValue="Item 50"
            onItemHighlighted={props.onItemHighlighted}
          >
            <Listbox.Label>Items</Listbox.Label>
            <Listbox.List>
              {props.rendered.map((item) => (
                <Listbox.Item key={item} value={item}>
                  {item}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('highlights the selected item when it is not rendered, which takes focus once it is', async () => {
        const handleItemHighlighted = vi.fn();
        const { setProps, user } = await render(
          <App items={[]} rendered={[]} onItemHighlighted={handleItemHighlighted} />,
        );
        await user.click(screen.getByText('Items'));
        expect(screen.getByRole('listbox')).toHaveFocus();
        expect(handleItemHighlighted).not.toHaveBeenCalled();

        await setProps({ items: ALL_ITEMS });

        expect(screen.getByRole('listbox')).toHaveFocus();
        expect(handleItemHighlighted.mock.calls).toEqual([
          ['Item 50', expect.objectContaining({ index: 50 })],
        ]);

        await setProps({ items: ALL_ITEMS, rendered: ['Item 49', 'Item 50'] });

        expect(screen.getByRole('option', { name: 'Item 50' })).toHaveFocus();
      });

      it('leaves the scroll position alone after a press on the list', async () => {
        const handleItemHighlighted = vi.fn();
        const { setProps } = await render(
          <App items={[]} rendered={[]} onItemHighlighted={handleItemHighlighted} />,
        );
        const list = screen.getByRole('listbox');
        fireEvent.pointerDown(list);
        await act(async () => list.focus());
        fireEvent.pointerUp(list);

        await setProps({ items: ALL_ITEMS });
        expect(list).toHaveFocus();
        expect(handleItemHighlighted).not.toHaveBeenCalled();

        await setProps({ items: ALL_ITEMS, rendered: ['Item 49', 'Item 50'] });

        expect(screen.getByRole('option', { name: 'Item 50' })).toHaveFocus();
      });
    });

    it.each([{ multiple: true }, { multiple: 'opt-in' }] as const)(
      'ignores Shift+click on an item that was removed from the data with multiple=$multiple',
      async ({ multiple }) => {
        // The removed item is reported on its own.
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const letters = ['a', 'b', 'c', 'd'];
        const handleValueChange = vi.fn();
        function App(props: { items: string[] }) {
          return (
            <Listbox.Root multiple={multiple} items={props.items} onValueChange={handleValueChange}>
              <Listbox.List>
                {letters.map((letter) => (
                  <Listbox.Item key={letter} value={letter}>
                    {letter}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps } = await render(<App items={letters} />);
        fireEvent.click(screen.getByRole('option', { name: 'c' }));
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['c']]);

        await setProps({ items: ['a', 'b', 'c'] });
        expect(errorSpy).toHaveBeenCalled();
        fireEvent.click(screen.getByRole('option', { name: 'd' }), { shiftKey: true });

        expect(handleValueChange).toHaveBeenCalledTimes(1);
      },
    );

    it('checks only the items that leave the range when it shrinks', async () => {
      const isDisabled = vi.fn(() => false);
      const items = Listbox.createItems(ALL_ITEMS, {
        getValue: (item) => item,
        getLabel: (item) => item,
        isDisabled,
      });
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple items={items} onValueChange={handleValueChange}>
          <Listbox.List>
            {ALL_ITEMS.slice(-5).map((item) => (
              <Listbox.Item key={item} value={item}>
                {item}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );
      await act(async () => screen.getByRole('option', { name: 'Item 97' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: 'ArrowDown',
        shiftKey: true,
      });
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Item 97', 'Item 98']);
      isDisabled.mockClear();

      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp', shiftKey: true });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Item 97']);
      expect(isDisabled.mock.calls.length).toBeLessThan(ALL_ITEMS.length / 2);
    });

    describe('while the item that receives focus is not rendered', () => {
      async function moveToUnrenderedItem(props: React.ComponentProps<typeof VirtualList> = {}) {
        const view = await render(<VirtualList follow={false} {...props} />);
        await act(async () => screen.getByRole('option', { name: 'Item 4' }).focus());
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
        await flushMicrotasks();
        return view;
      }

      it('returns to the item when the window loses focus and gets it back', async () => {
        const handleItemHighlighted = vi.fn();
        await moveToUnrenderedItem({ onItemHighlighted: handleItemHighlighted });
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();

        // The document keeps its focused element while the window doesn't have focus.
        fireEvent.blur(list);
        await flushMicrotasks();
        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          undefined,
          expect.objectContaining({ index: -1 }),
        );

        fireEvent.focus(list);
        await flushMicrotasks();

        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'Item 5',
          expect.objectContaining({ index: 5 }),
        );
      });

      it('returns to the selected item when focus leaves the list and comes back', async () => {
        const { user } = await moveToUnrenderedItem({ defaultValue: 'Item 1' });
        expect(screen.getByRole('listbox')).toHaveFocus();

        await user.keyboard('{Shift>}{Tab}{/Shift}');
        expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();

        await user.keyboard('{Tab}');
        await flushMicrotasks();

        expect(screen.getByRole('option', { name: 'Item 1' })).toHaveFocus();
      });

      it('holds focus in the list, which takes the tab stop', async () => {
        const handleItemHighlighted = vi.fn();
        await moveToUnrenderedItem({ onItemHighlighted: handleItemHighlighted });

        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();
        expect(list).toHaveAttribute('tabindex', '0');
        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'Item 5',
          expect.objectContaining({ reason: 'keyboard', index: 5 }),
        );
      });

      it('moves focus to the item once it renders', async () => {
        const { setProps } = await moveToUnrenderedItem();
        expect(screen.getByRole('listbox')).toHaveFocus();

        await setProps({ start: 5 });

        const item5 = screen.getByRole('option', { name: 'Item 5' });
        expect(item5).toHaveFocus();
        expect(item5).toHaveAttribute('data-highlighted');
        expect(screen.getByRole('listbox')).toHaveAttribute('tabindex', '-1');
      });

      it('handles keys pressed on the list', async () => {
        const handleItemHighlighted = vi.fn();
        await moveToUnrenderedItem({ onItemHighlighted: handleItemHighlighted });

        fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' });

        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'Item 6',
          expect.objectContaining({ index: 6 }),
        );
      });

      it('removes the highlight when focus leaves the list', async () => {
        const handleItemHighlighted = vi.fn();
        const { setProps } = await moveToUnrenderedItem({
          onItemHighlighted: handleItemHighlighted,
        });
        expect(screen.getByRole('listbox')).toHaveFocus();

        const after = screen.getByRole('button', { name: 'After' });
        await act(async () => after.focus());

        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          undefined,
          expect.objectContaining({ index: -1 }),
        );

        await setProps({ start: 5 });

        expect(after).toHaveFocus();
        expect(screen.getByRole('option', { name: 'Item 5' })).not.toHaveAttribute(
          'data-highlighted',
        );
      });

      it('moves the selection to the item with `activateOnFocus`', async () => {
        const handleValueChange = vi.fn();
        await moveToUnrenderedItem({
          activateOnFocus: true,
          onValueChange: handleValueChange,
        });
        expect(screen.getByRole('listbox')).toHaveFocus();

        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toBe('Item 5');
      });
    });

    it('extends the selection past the rendered items with Shift+ArrowDown', async () => {
      const handleValueChange = vi.fn();
      await render(<VirtualList multiple onValueChange={handleValueChange} />);

      await act(async () => screen.getByRole('option', { name: 'Item 4' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: 'ArrowDown',
        shiftKey: true,
      });
      await flushMicrotasks();
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: 'ArrowDown',
        shiftKey: true,
      });
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'Item 6' })).toHaveFocus();
      expect(handleValueChange).toHaveBeenLastCalledWith(
        ['Item 4', 'Item 5', 'Item 6'],
        expect.anything(),
      );
    });

    it('selects through the last item with Ctrl+Shift+End, including items not rendered', async () => {
      const handleValueChange = vi.fn();
      await render(<VirtualList multiple onValueChange={handleValueChange} />);

      await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: 'End',
        ctrlKey: true,
        shiftKey: true,
      });
      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toEqual(ALL_ITEMS.slice(2));
      expect(screen.getByRole('option', { name: 'Item 99' })).toHaveFocus();
    });

    it('moves focus to the last item with End', async () => {
      await render(<VirtualList />);

      await act(async () => screen.getByRole('option', { name: 'Item 0' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'Item 99' })).toHaveFocus();
    });

    it('selects every item with Ctrl+A, including those not rendered', async () => {
      const handleValueChange = vi.fn();
      await render(<VirtualList multiple onValueChange={handleValueChange} />);

      await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

      expect(handleValueChange.mock.calls[0][0]).toEqual(ALL_ITEMS);
      expect(handleValueChange.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          reason: 'list-navigation',
        }),
      );
    });

    it.each([
      { name: 'a collection', plain: false },
      { name: 'an array of strings', plain: true },
    ])(
      'moves focus to a typeahead match that is not rendered when the items are $name',
      async ({ plain }) => {
        await render(<VirtualList plain={plain} />);
        expect(screen.queryByRole('option', { name: 'Item 50' })).toBe(null);

        await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
        for (const key of 'item 50') {
          fireEvent.keyDown(document.activeElement as HTMLElement, { key });
          // eslint-disable-next-line no-await-in-loop
          await flushMicrotasks();
        }

        expect(screen.getByRole('option', { name: 'Item 50' })).toHaveFocus();
      },
    );

    describe('with object data', () => {
      interface Row {
        id: string;
        name: string;
      }

      const objectRows: Row[] = Array.from({ length: 20 }, (_, index) => ({
        id: `row-${index}`,
        name: `Row ${index}`,
      }));

      // Renders the first 3 rows.
      function ObjectList(
        props: Omit<Listbox.Root.Props<string, true>, 'items'> & { rows?: Row[] },
      ) {
        const { rows = objectRows, ...rootProps } = props;
        const items = React.useMemo(
          () =>
            Listbox.createItems(rows, {
              getValue: (row) => row.id,
              getLabel: (row) => row.name,
            }),
          [rows],
        );
        return (
          <Listbox.Root {...rootProps} items={items} multiple>
            <Listbox.List>
              {rows.slice(0, 3).map((row) => (
                <Listbox.Item key={row.id} value={row.id}>
                  {row.name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('keeps the selection on the same value after the data is replaced in another order', async () => {
        const { setProps } = await render(<ObjectList value={['row-1']} />);
        expect(
          screen.getAllByRole('option').map((option) => option.getAttribute('aria-selected')),
        ).toEqual(['false', 'true', 'false']);

        // A refetch replaces every row with a copy, and the selected row is now first.
        const [first, second, ...rest] = objectRows.map((row) => ({ ...row }));
        await setProps({ rows: [second, first, ...rest] });

        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
          'Row 1',
          'Row 0',
          'Row 2',
        ]);
        expect(
          screen.getAllByRole('option').map((option) => option.getAttribute('aria-selected')),
        ).toEqual(['true', 'false', 'false']);
      });
    });

    describe('while the list holds focus for an item that is not rendered', () => {
      it.each([
        { name: 'Space', key: ' ' },
        { name: 'Enter', key: 'Enter' },
      ])('selects that item on $name', async ({ key }) => {
        const handleValueChange = vi.fn();
        await render(
          <Listbox.Root items={['a', 'b', 'c']} onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        await act(async () => screen.getByRole('option', { name: 'a' }).focus());
        fireEvent.keyDown(screen.getByRole('option', { name: 'a' }), { key: 'ArrowDown' });
        await flushMicrotasks();
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();

        const notPrevented = fireEvent.keyDown(list, { key });

        expect(notPrevented).toBe(false);
        expect(handleValueChange.mock.lastCall?.[0]).toBe('b');
      });
    });

    it('keeps a selection made while the list holds focus when the item renders', async () => {
      const letters = ['a', 'b', 'c'];
      const handleValueChange = vi.fn();
      function App(props: { rendered: string[] }) {
        return (
          <Listbox.Root multiple="opt-in" items={letters} onValueChange={handleValueChange}>
            <Listbox.List>
              {props.rendered.map((letter) => (
                <Listbox.Item key={letter} value={letter}>
                  {letter}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App rendered={['a']} />);
      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      fireEvent.keyDown(screen.getByRole('option', { name: 'a' }), { key: 'ArrowDown' });
      await flushMicrotasks();
      const list = screen.getByRole('listbox');
      expect(list).toHaveFocus();

      fireEvent.keyDown(list, { key: 'a', ctrlKey: true });
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(letters);
      await setProps({ rendered: letters });

      expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(letters);
    });

    describe('key presses while the list holds focus for an item that is not rendered', () => {
      const items = Listbox.createItems(['a', 'b', 'c'], {
        getValue: (item) => item,
        getLabel: (item) => item,
        isDisabled: (item) => item === 'b',
      });

      // Renders only the first item, and moves focus to the list for the item at `index`.
      async function holdFocusFor(
        index: number,
        props: Partial<Listbox.Root.Props<string, true>> & {
          onListKeyDown?: React.KeyboardEventHandler;
        } = {},
      ) {
        const { onListKeyDown, ...rootProps } = props;
        await render(
          <Listbox.Root multiple items={items} {...rootProps}>
            <Listbox.List onKeyDown={onListKeyDown}>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        await act(async () => screen.getByRole('option', { name: 'a' }).focus());
        for (let step = 0; step < index; step += 1) {
          fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
        }
        await flushMicrotasks();
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();
        return list;
      }

      it('toggles the item once while Space is held', async () => {
        const handleValueChange = vi.fn();
        const list = await holdFocusFor(2, { onValueChange: handleValueChange });

        fireEvent.keyDown(list, { key: ' ' });
        fireEvent.keyDown(list, { key: ' ', repeat: true });

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['c']]);
      });

      it('ignores a press on a disabled item, so a range still extends from the earlier press', async () => {
        const handleValueChange = vi.fn();
        const list = await holdFocusFor(1, { onValueChange: handleValueChange });
        // The first item was not pressed, so a range from the default anchor covers a to c.
        fireEvent.keyDown(list, { key: ' ' });
        fireEvent.keyDown(list, { key: 'ArrowDown' });
        await flushMicrotasks();
        fireEvent.keyDown(list, { key: ' ', shiftKey: true });

        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a', 'c']]);
      });

      it.each([
        { name: 'presses the item with Space', key: ' ', calls: 1, defaultPrevented: true },
        { name: 'presses the item with Enter', key: 'Enter', calls: 1, defaultPrevented: true },
        {
          name: 'ignores Space when a handler calls preventBaseUIHandler',
          key: ' ',
          cancelWith: 'preventBaseUIHandler' as const,
          calls: 0,
          defaultPrevented: false,
        },
        {
          name: 'ignores Enter when a handler calls preventBaseUIHandler',
          key: 'Enter',
          cancelWith: 'preventBaseUIHandler' as const,
          calls: 0,
          defaultPrevented: false,
        },
        {
          name: 'ignores Space when a handler calls preventDefault',
          key: ' ',
          cancelWith: 'preventDefault' as const,
          calls: 0,
          defaultPrevented: true,
        },
        {
          name: 'ignores Enter when a handler calls preventDefault',
          key: 'Enter',
          cancelWith: 'preventDefault' as const,
          calls: 0,
          defaultPrevented: true,
        },
      ])('$name', async ({ key, cancelWith, calls, defaultPrevented }) => {
        const handleValueChange = vi.fn();
        const list = await holdFocusFor(2, {
          onValueChange: handleValueChange,
          onListKeyDown(event) {
            if (cancelWith && event.key === key) {
              (event as BaseUIEvent<React.KeyboardEvent>)[cancelWith]();
            }
          },
        });

        const notPrevented = fireEvent.keyDown(list, { key });

        expect(handleValueChange).toHaveBeenCalledTimes(calls);
        expect(notPrevented).toBe(!defaultPrevented);
      });
    });

    describe('with a collection of objects', () => {
      const fruits = Listbox.createItems(
        [
          { id: 'apple', name: 'Apple' },
          { id: 'banana', name: 'Banana', unavailable: true },
          { id: 'fruit-3', name: 'Cherry' },
        ],
        {
          getValue: (fruit) => fruit.id,
          getLabel: (fruit) => fruit.name,
          isDisabled: (fruit) => fruit.unavailable === true,
        },
      );

      // Renders only the first item.
      function FruitList(props: Omit<Listbox.Root.Props<string, true>, 'items'>) {
        return (
          <Listbox.Root {...props} items={fruits} multiple>
            <Listbox.List>
              <Listbox.Item value="apple">Apple</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('selects the values of enabled items that are not rendered', async () => {
        const handleValueChange = vi.fn();
        await render(<FruitList onValueChange={handleValueChange} />);

        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

        expect(handleValueChange.mock.calls[0][0]).toEqual(['apple', 'fruit-3']);
      });

      it('finds an item that is not rendered by its label', async () => {
        const handleItemHighlighted = vi.fn();
        await render(<FruitList onItemHighlighted={handleItemHighlighted} />);

        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
        handleItemHighlighted.mockClear();
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'c' });
        await flushMicrotasks();

        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'fruit-3',
          expect.objectContaining({ reason: 'keyboard', index: 2 }),
        );
      });
    });

    describe('with a label that is not a string', () => {
      it('matches it as text and warns', async () => {
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const items = Listbox.createItems(
          [
            { value: 'one', label: 'One' },
            { value: 'two', label: 2 as unknown as string },
          ],
          { getValue: (item) => item.value, getLabel: (item) => item.label },
        );

        const { user } = await render(
          <Listbox.Root items={items}>
            <Listbox.List>
              <Listbox.Item value="one">One</Listbox.Item>
              <Listbox.Item value="two">2</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        await act(async () => screen.getByRole('option', { name: 'One' }).focus());
        await user.keyboard('2');

        expect(screen.getByRole('option', { name: '2' })).toHaveFocus();
        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining('which is not a string'),
        );
      });
    });

    describe('with groups', () => {
      const groupedItems = Listbox.createItems(['Apple', 'Banana', 'Carrot', 'Daikon', 'Endive'], {
        getValue: (item) => item,
        getLabel: (item) => item,
        isDisabled: (item) => item === 'Daikon',
      }).groupBy((item) => (item === 'Apple' || item === 'Banana' ? 'Fruits' : 'Vegetables'));

      // Renders only the first group.
      function GroupedList(props: Omit<Listbox.Root.Props<string, true>, 'items'>) {
        return (
          <Listbox.Root {...props} items={groupedItems} multiple>
            <Listbox.List>
              <Listbox.Group>
                <Listbox.GroupLabel>Fruits</Listbox.GroupLabel>
                <Listbox.Item value="Apple">Apple</Listbox.Item>
                <Listbox.Item value="Banana">Banana</Listbox.Item>
              </Listbox.Group>
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('selects the enabled items of every group', async () => {
        const handleValueChange = vi.fn();
        await render(<GroupedList onValueChange={handleValueChange} />);

        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'a', ctrlKey: true });

        expect(handleValueChange.mock.calls[0][0]).toEqual(['Apple', 'Banana', 'Carrot', 'Endive']);
      });

      it('moves from the last item of a group to the first item of the next', async () => {
        const handleItemHighlighted = vi.fn();
        await render(<GroupedList onItemHighlighted={handleItemHighlighted} />);

        await act(async () => screen.getByRole('option', { name: 'Banana' }).focus());
        handleItemHighlighted.mockClear();
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
        await flushMicrotasks();

        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'Carrot',
          expect.objectContaining({ reason: 'keyboard', index: 2 }),
        );
      });
    });

    describe('position attributes', () => {
      it('sets the position and the size of the set from `items` on a rendered item', async () => {
        const names = ['a', 'b', 'c', 'd'];
        await render(
          <Listbox.Root items={names}>
            <Listbox.List>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const item = screen.getByRole('option', { name: 'c' });
        expect(item).toHaveAttribute('aria-posinset', '3');
        expect(item).toHaveAttribute('aria-setsize', '4');
      });

      it('counts the items of every group', async () => {
        const items = Listbox.createItems(['Apple', 'Carrot', 'Banana'], {
          getValue: (item) => item,
          getLabel: (item) => item,
        }).groupBy((item) => (item === 'Carrot' ? 'Vegetables' : 'Fruits'));
        await render(
          <Listbox.Root items={items}>
            <Listbox.List>
              <Listbox.Group aria-label="Vegetables">
                <Listbox.Item value="Carrot">Carrot</Listbox.Item>
              </Listbox.Group>
            </Listbox.List>
          </Listbox.Root>,
        );

        const item = screen.getByRole('option', { name: 'Carrot' });
        expect(item).toHaveAttribute('aria-posinset', '3');
        expect(item).toHaveAttribute('aria-setsize', '3');
      });

      it('sets neither attribute without `items`', async () => {
        await render(
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const item = screen.getByRole('option', { name: 'a' });
        expect(item).not.toHaveAttribute('aria-posinset');
        expect(item).not.toHaveAttribute('aria-setsize');
      });
    });

    describe('order of the rendered items', () => {
      const names = ['a', 'b', 'c', 'd', 'e'];

      function OrderedList(props: { rendered: string[] }) {
        return (
          <Listbox.Root items={names}>
            <Listbox.List>
              {props.rendered.map((name) => (
                <Listbox.Item key={name} value={name}>
                  {name}
                </Listbox.Item>
              ))}
            </Listbox.List>
          </Listbox.Root>
        );
      }

      it('logs an error when an item is rendered after one that follows it in `items`', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        await render(<OrderedList rendered={['b', 'e', 'c']} />);

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining(
            'The <Listbox.Item> with the value c is rendered after the one with the value e',
          ),
        );
      });

      it('logs no error for items in order with others missing between them', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        await render(<OrderedList rendered={['b', 'c', 'e']} />);

        expect(consoleErrorSpy).toHaveBeenCalledTimes(0);
      });

      it('logs an error when the rendered items change to another order', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { setProps } = await render(<OrderedList rendered={['a', 'b']} />);
        expect(consoleErrorSpy).toHaveBeenCalledTimes(0);

        await setProps({ rendered: ['d', 'a', 'b'] });

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining(
            'The <Listbox.Item> with the value a is rendered after the one with the value d',
          ),
        );
      });
    });

    it('puts the tab stop on the selected item that comes first in the list', async () => {
      const names = ['a', 'b', 'c', 'd'];
      await render(
        <Listbox.Root items={names} multiple defaultValue={['d', 'b']}>
          <Listbox.List>
            {names.map((name) => (
              <Listbox.Item key={name} value={name}>
                {name}
              </Listbox.Item>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );

      const tabStops = screen
        .getAllByRole('option')
        .filter((option) => option.tabIndex === 0)
        .map((option) => option.textContent);
      expect(tabStops).toEqual(['b']);
    });

    describe('when the items change', () => {
      it('moves the tab stop to the selected item when the items load', async () => {
        function LoadingList(props: { names: string[] | undefined }) {
          const items = React.useMemo(
            () =>
              Listbox.createItems(props.names, {
                getValue: (name) => name,
                getLabel: (name) => name,
              }),
            [props.names],
          );
          return (
            <Listbox.Root items={items} defaultValue="Item 2">
              <Listbox.List>
                {props.names?.slice(0, WINDOW_SIZE).map((name) => (
                  <Listbox.Item key={name} value={name}>
                    {name}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }

        const { setProps } = await render(<LoadingList names={undefined} />);
        await setProps({ names: ALL_ITEMS });

        expect(screen.getByRole('option', { name: 'Item 2' })).toHaveAttribute('tabindex', '0');
        expect(screen.getByRole('option', { name: 'Item 0' })).toHaveAttribute('tabindex', '-1');
      });

      it('keeps the tab stop on the focused item when items are added before it', async () => {
        const { setProps } = await render(<VirtualList />);
        const item2 = screen.getByRole('option', { name: 'Item 2' });
        await act(async () => item2.focus());

        await setProps({ names: ['New', ...ALL_ITEMS] });

        expect(item2).toHaveFocus();
        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveAttribute('data-highlighted');
      });

      it('moves focus to the last item when the focused item is removed from the end', async () => {
        const { setProps } = await render(<VirtualList />);
        await act(async () => screen.getByRole('option', { name: 'Item 0' }).focus());
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
        await flushMicrotasks();
        expect(screen.getByRole('option', { name: 'Item 99' })).toHaveFocus();

        await setProps({ names: ALL_ITEMS.slice(0, 50) });

        expect(screen.getByRole('option', { name: 'Item 49' })).toHaveFocus();
      });

      it('does not log an error for items added along with their data', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        try {
          const { setProps } = await render(<VirtualList names={ALL_ITEMS.slice(0, 2)} />);
          await setProps({ names: ALL_ITEMS.slice(0, 4) });

          expect(screen.getByRole('option', { name: 'Item 3' })).toBeVisible();
          expect(consoleErrorSpy).not.toHaveBeenCalled();
        } finally {
          consoleErrorSpy.mockRestore();
        }
      });
    });

    it.each([
      { name: 'Space', key: ' ' },
      { name: 'Enter', key: 'Enter' },
    ])(
      'brings the item it holds focus for back into view on $name, where it takes focus selected',
      async ({ key }) => {
        const handleItemHighlighted = vi.fn();
        const { setProps } = await render(
          <VirtualList onItemHighlighted={handleItemHighlighted} />,
        );
        await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
        await setProps({ start: 50 });
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();
        expect(screen.queryByRole('option', { name: 'Item 2' })).toBe(null);
        handleItemHighlighted.mockClear();

        fireEvent.keyDown(list, { key });
        await flushMicrotasks();

        expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
        expect(handleItemHighlighted.mock.calls[0][0]).toBe('Item 2');
        expect(handleItemHighlighted.mock.calls[0][1].reason).toBe('keyboard');
        const item = screen.getByRole('option', { name: 'Item 2' });
        expect(item).toHaveFocus();
        expect(item).toHaveAttribute('aria-selected', 'true');
      },
    );

    it('holds focus in the list while the focused item is not rendered', async () => {
      const { setProps } = await render(<VirtualList />);
      await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());

      // The list scrolls without moving the highlight, such as with the mouse wheel.
      await setProps({ start: 50 });
      expect(screen.getByRole('listbox')).toHaveFocus();

      await setProps({ start: 0 });
      expect(screen.getByRole('option', { name: 'Item 2' })).toHaveFocus();
    });

    describe('while the list holds focus for an item that stopped rendering', () => {
      it('returns focus to the item at its new position when items are added before it', async () => {
        const { setProps } = await render(<VirtualList />);
        await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
        await setProps({ start: 50 });
        expect(screen.getByRole('listbox')).toHaveFocus();

        // `setProps` replaces the props it was last called with.
        const names = ['New', ...ALL_ITEMS];
        await setProps({ names, start: 50 });
        await setProps({ names, start: 0 });

        const item2 = screen.getByRole('option', { name: 'Item 2' });
        expect(item2).toHaveFocus();
        expect(item2).toHaveAttribute('tabindex', '0');
      });

      it('moves focus to the item that took its position when the item is removed', async () => {
        const { setProps } = await render(<VirtualList />);
        await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
        await setProps({ start: 50 });
        expect(screen.getByRole('listbox')).toHaveFocus();

        await setProps({ names: ALL_ITEMS.filter((name) => name !== 'Item 2'), start: 50 });

        expect(screen.getByRole('option', { name: 'Item 3' })).toHaveFocus();
      });

      it('presses the item that stopped rendering while the window did not have focus', async () => {
        const handleValueChange = vi.fn();
        const handleItemHighlighted = vi.fn();
        const { setProps } = await render(
          <VirtualList
            follow={false}
            onValueChange={handleValueChange}
            onItemHighlighted={handleItemHighlighted}
          />,
        );
        const item2 = screen.getByRole('option', { name: 'Item 2' });
        await act(async () => item2.focus());
        // The document keeps its focused element while the window doesn't have focus.
        fireEvent.blur(item2);
        await flushMicrotasks();

        await setProps({ follow: false, start: 50 });
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();

        fireEvent.focus(list);
        await flushMicrotasks();
        expect(handleItemHighlighted).toHaveBeenLastCalledWith(
          'Item 2',
          expect.objectContaining({ index: 2 }),
        );

        fireEvent.keyDown(list, { key: ' ' });
        expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual(['Item 2']);
      });

      it('moves focus to the tab stop when the focused item is removed while the window does not have focus', async () => {
        function App(props: { names: string[] }) {
          return (
            <Listbox.Root>
              <Listbox.List>
                {props.names.map((name) => (
                  <Listbox.Item key={name} value={name}>
                    {name}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          );
        }
        const { setProps } = await render(<App names={['a', 'b', 'c']} />);
        const itemB = screen.getByRole('option', { name: 'b' });
        await act(async () => itemB.focus());
        fireEvent.blur(itemB);
        await flushMicrotasks();
        expect(itemB).toHaveFocus();

        await setProps({ names: ['a', 'c'] });
        // The window gets focus back, which the document's focused element receives.
        fireEvent.focus(document.activeElement as HTMLElement);
        await flushMicrotasks();

        const itemA = screen.getByRole('option', { name: 'a' });
        expect(itemA).toHaveFocus();
        expect(itemA).toHaveAttribute('data-highlighted');
      });

      it('does not hold focus when the list is disabled', async () => {
        const { setProps } = await render(<VirtualList disabled />);
        await act(async () => screen.getByRole('option', { name: 'Item 2' }).focus());
        expect(screen.getByRole('option', { name: 'Item 2' })).toHaveFocus();

        await setProps({ start: 50 });
        const list = screen.getByRole('listbox');
        expect(list).toHaveFocus();

        // The item doesn't take focus back, since the list didn't hold it for the item.
        await setProps({ start: 0 });

        expect(list).toHaveFocus();
      });

      it.skipIf(isJSDOM)('keeps the scroll position when the item renders again', async () => {
        const ROW_HEIGHT = 20;
        const rows = Array.from({ length: 50 }, (_, index) => `Row ${index}`);

        function ScrollingList(props: { start: number }) {
          return (
            <Listbox.Root items={rows}>
              <Listbox.List style={{ height: 100, overflow: 'auto', position: 'relative' }}>
                <div style={{ height: rows.length * ROW_HEIGHT }}>
                  {rows.slice(props.start, props.start + 15).map((row, offset) => (
                    <Listbox.Item
                      key={row}
                      value={row}
                      style={{
                        position: 'absolute',
                        top: (props.start + offset) * ROW_HEIGHT,
                        height: ROW_HEIGHT,
                      }}
                    >
                      {row}
                    </Listbox.Item>
                  ))}
                </div>
              </Listbox.List>
            </Listbox.Root>
          );
        }

        const { setProps } = await render(<ScrollingList start={0} />);
        const list = screen.getByRole('listbox');
        await act(async () => screen.getByRole('option', { name: 'Row 2' }).focus());

        await setProps({ start: 20 });
        list.scrollTop = 25 * ROW_HEIGHT;
        expect(list).toHaveFocus();
        expect(list.scrollTop).toBe(25 * ROW_HEIGHT);

        // Row 2 renders again outside the visible part of the list, like overscan does.
        await setProps({ start: 2 });

        expect(screen.getByRole('option', { name: 'Row 2' })).toHaveFocus();
        expect(list.scrollTop).toBe(25 * ROW_HEIGHT);
      });
    });

    describe('item props', () => {
      const names = ['Item 0', 'Item 1', 'Item 2'];

      it('takes the disabled state from `isDisabled`, ignoring the `disabled` prop', async () => {
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const items = Listbox.createItems(names, {
          getValue: (name) => name,
          getLabel: (name) => name,
          isDisabled: (name) => name === 'Item 0',
        });

        try {
          await render(
            <Listbox.Root items={items}>
              <Listbox.List>
                <Listbox.Item value="Item 0" disabled={false}>
                  Item 0
                </Listbox.Item>
                <Listbox.Item value="Item 1" disabled>
                  Item 1
                </Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );

          expect(screen.getByRole('option', { name: 'Item 0' })).toHaveAttribute('data-disabled');
          expect(screen.getByRole('option', { name: 'Item 1' })).not.toHaveAttribute(
            'data-disabled',
          );
          expect(consoleWarnSpy).toHaveBeenCalledWith(
            expect.stringContaining('ignores the `disabled` and `label` props'),
          );
        } finally {
          consoleWarnSpy.mockRestore();
        }
      });

      it('takes the typeahead label from `getLabel`, ignoring the `label` prop', async () => {
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const items = Listbox.createItems(
          [
            { id: 'first', name: 'Apple' },
            { id: 'second', name: 'Cherry' },
          ],
          { getValue: (item) => item.id, getLabel: (item) => item.name },
        );

        try {
          const { user } = await render(
            <Listbox.Root items={items}>
              <Listbox.List>
                <Listbox.Item value="first">First</Listbox.Item>
                <Listbox.Item value="second" label="Other">
                  Second
                </Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );

          const first = screen.getByRole('option', { name: 'First' });
          await act(async () => first.focus());
          await user.keyboard('o');
          expect(first).toHaveFocus();

          await user.keyboard('c');
          expect(screen.getByRole('option', { name: 'Second' })).toHaveFocus();
          expect(consoleWarnSpy).toHaveBeenCalledWith(
            expect.stringContaining('ignores the `disabled` and `label` props'),
          );
        } finally {
          consoleWarnSpy.mockRestore();
        }
      });

      it('does not warn when the items have neither prop', async () => {
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        try {
          await render(
            <Listbox.Root items={names}>
              <Listbox.List>
                <Listbox.Item value="Item 0">Item 0</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );

          expect(consoleWarnSpy).not.toHaveBeenCalled();
        } finally {
          consoleWarnSpy.mockRestore();
        }
      });

      it('logs an error for a rendered item whose value is not in `items`', async () => {
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        try {
          await render(
            <Listbox.Root items={names}>
              <Listbox.List>
                <Listbox.Item value="Item 0">Item 0</Listbox.Item>
                <Listbox.Item value="Unknown">Unknown</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>,
          );

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            expect.stringContaining('has the value Unknown, which is not in the `items`'),
          );
        } finally {
          consoleErrorSpy.mockRestore();
        }
      });
    });

    it('moves focus to a selected item that is not rendered when tabbing in', async () => {
      const { user } = await render(<VirtualList defaultValue="Item 50" />);
      expect(screen.queryByRole('option', { name: 'Item 50' })).toBe(null);

      await act(async () => screen.getByRole('button', { name: 'Before' }).focus());
      await user.keyboard('{Tab}');
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'Item 50' })).toHaveFocus();
    });
  });
});
