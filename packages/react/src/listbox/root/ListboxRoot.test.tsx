import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { act, fireEvent, flushMicrotasks, screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, resetBrowserPointer } from '#test-utils';
import { ListboxStore } from '../store';
import type { BaseUIEvent } from '../../internals/types';

// The shortcuts differ on macOS, which `ListboxItem.mac.test.tsx` covers.
vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return { platform: { ...actual.platform, os: { ...actual.platform.os, mac: false } } };
});

// WebKit ignores a `mousemove` without movement on an item.
function movePointerOver(element: HTMLElement) {
  fireEvent.mouseMove(element, { movementX: 1, movementY: 0 });
}

describe('<Listbox.Root />', () => {
  const { render } = createRenderer();
  const multipleModes = [
    { name: 'multiple', multiple: true },
    { name: 'opt-in', multiple: 'opt-in' },
  ] as const;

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
        name: 'an arrow key in opt-in mode',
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
          <Listbox.Root multiple={multiple} onValueChange={handleValueChange}>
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

    it('reports hovering with the pointer reason', async () => {
      const handleItemHighlighted = vi.fn();
      await renderList(handleItemHighlighted);

      await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());
      handleItemHighlighted.mockClear();

      movePointerOver(screen.getByRole('option', { name: 'Banana' }));

      expect(handleItemHighlighted).toHaveBeenCalledTimes(1);
      const [itemValue, eventDetails] = handleItemHighlighted.mock.calls[0];
      expect(itemValue).toBe('banana');
      expect(eventDetails.reason).toBe('pointer');
      expect(eventDetails.index).toBe(1);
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

    it('reports only the new highlighted position after the items are reordered', async () => {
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
      expect(handleItemHighlighted.mock.lastCall).toEqual([
        'b',
        expect.objectContaining({ index: 1 }),
      ]);
      handleItemHighlighted.mockClear();

      await setProps({ names: ['c', 'a', 'b'] });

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

  describe('highlight', () => {
    function renderListWithOutsideButton(rootProps: Listbox.Root.Props<string> = {}) {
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

    it('removes the highlight from the focused item when the pointer leaves the list', async () => {
      const handleItemHighlighted = vi.fn();
      const { user } = await renderListWithOutsideButton({
        onItemHighlighted: handleItemHighlighted,
      });
      const itemB = screen.getByRole('option', { name: 'b' });

      await user.click(itemB);
      expect(itemB).toHaveAttribute('data-highlighted');
      handleItemHighlighted.mockClear();

      fireEvent.mouseLeave(screen.getByRole('listbox'));

      expect(itemB).toHaveFocus();
      expect(itemB).not.toHaveAttribute('data-highlighted');
      expect(
        handleItemHighlighted.mock.calls.map(([value, eventDetails]) => [
          value,
          eventDetails.reason,
          eventDetails.index,
        ]),
      ).toEqual([[undefined, 'pointer', -1]]);
    });

    it('keeps the highlight on the focused item when the pointer leaves the list and items are not highlighted on hover', async () => {
      const { user } = await renderListWithOutsideButton({ highlightItemOnHover: false });
      const itemB = screen.getByRole('option', { name: 'b' });

      await user.click(itemB);
      expect(itemB).toHaveAttribute('data-highlighted');

      fireEvent.mouseLeave(screen.getByRole('listbox'));

      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it('highlights the focused item again when the pointer returns to it', async () => {
      const { user } = await renderListWithOutsideButton();
      const itemB = screen.getByRole('option', { name: 'b' });
      await user.click(itemB);
      fireEvent.mouseLeave(screen.getByRole('listbox'));
      expect(itemB).not.toHaveAttribute('data-highlighted');

      movePointerOver(itemB);

      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it('highlights the focused item again when items stop being highlighted on hover', async () => {
      const { user, setProps } = await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const itemB = screen.getByRole('option', { name: 'b' });
      await user.click(itemB);
      fireEvent.mouseLeave(screen.getByRole('listbox'));
      expect(itemB).not.toHaveAttribute('data-highlighted');

      await setProps({ highlightItemOnHover: false });

      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it('highlights the item that receives focus after the pointer left the list', async () => {
      const { user } = await renderListWithOutsideButton();
      const itemB = screen.getByRole('option', { name: 'b' });
      await user.click(itemB);
      fireEvent.mouseLeave(screen.getByRole('listbox'));
      expect(itemB).not.toHaveAttribute('data-highlighted');
      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();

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

      function renderList(rootProps: Listbox.Root.Props<string> = {}) {
        return render(
          <div>
            <button>Before</button>
            <Listbox.Root {...rootProps}>
              <Listbox.List>
                {data.map((item) => (
                  <Listbox.Item key={item.value} value={item.value} disabled={item.disabled}>
                    {item.value}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          </div>,
        );
      }

      it('focuses the first item that is not disabled when nothing is selected', async () => {
        const { user } = await renderList();
        await act(async () => screen.getByRole('button', { name: 'Before' }).focus());

        await user.keyboard('{Tab}');

        expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
      });

      it('focuses a selected item that is disabled', async () => {
        const { user } = await renderList({ defaultValue: 'b' });
        await act(async () => screen.getByRole('button', { name: 'Before' }).focus());

        await user.keyboard('{Tab}');

        expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      });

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

  describe('hover highlight', () => {
    it.skipIf(isJSDOM)(
      'moves focus to the hovered item without scrolling the list or showing a focus ring',
      async () => {
        await render(
          <Listbox.Root>
            <Listbox.List style={{ height: 100, overflow: 'auto' }}>
              <Listbox.Item value="a" style={{ height: 60 }}>
                a
              </Listbox.Item>
              <Listbox.Item value="b" style={{ height: 60 }}>
                b
              </Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );
        const list = screen.getByRole('listbox');
        const itemA = screen.getByRole('option', { name: 'a' });
        const itemB = screen.getByRole('option', { name: 'b' });
        await act(async () => itemA.focus({ focusVisible: true }));
        expect(itemA.matches(':focus-visible')).toBe(true);
        expect(list.scrollTop).toBe(0);

        // Item b is only partly visible.
        movePointerOver(itemB);

        expect(itemB).toHaveFocus();
        expect(list.scrollTop).toBe(0);
        expect(itemB.matches(':focus-visible')).toBe(false);
      },
    );

    function renderListWithOutsideButton(highlightItemOnHover?: boolean) {
      return render(
        <div>
          <Listbox.Root highlightItemOnHover={highlightItemOnHover}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
          <button>Outside</button>
        </div>,
      );
    }

    it('moves focus and the highlight to a hovered item when focus is in the list', async () => {
      await renderListWithOutsideButton();
      const itemA = screen.getByRole('option', { name: 'a' });
      const itemB = screen.getByRole('option', { name: 'b' });

      await act(async () => itemA.focus());
      expect(itemA).toHaveAttribute('data-highlighted');

      movePointerOver(itemB);

      expect(itemB).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
      expect(itemA).not.toHaveAttribute('data-highlighted');
    });

    it('highlights a hovered item without taking focus when focus is outside the list', async () => {
      await renderListWithOutsideButton();
      const outside = screen.getByRole('button', { name: 'Outside' });
      const itemB = screen.getByRole('option', { name: 'b' });

      await act(async () => outside.focus());

      movePointerOver(itemB);

      expect(outside).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it.each([
      { name: 'single selection', rootProps: { defaultValue: 'c' } },
      { name: 'opt-in mode', rootProps: { multiple: 'opt-in', defaultValue: ['c'] } },
    ])(
      'moves the highlight from a hovered item to an item that receives focus with $name',
      async ({ rootProps }) => {
        await render(
          <div>
            <button>Before</button>
            <Listbox.Root {...(rootProps as Listbox.Root.Props<string, boolean | 'opt-in'>)}>
              <Listbox.List>
                <Listbox.Item value="a">a</Listbox.Item>
                <Listbox.Item value="b">b</Listbox.Item>
                <Listbox.Item value="c">c</Listbox.Item>
              </Listbox.List>
            </Listbox.Root>
          </div>,
        );
        await act(async () => screen.getByRole('button', { name: 'Before' }).focus());
        const itemB = screen.getByRole('option', { name: 'b' });
        const itemC = screen.getByRole('option', { name: 'c' });
        movePointerOver(itemB);
        expect(itemB).toHaveAttribute('data-highlighted');

        await act(async () => itemC.focus());

        expect(itemC).toHaveAttribute('data-highlighted');
        expect(itemB).not.toHaveAttribute('data-highlighted');
      },
    );

    function renderOptInList(props?: Partial<Listbox.Root.Props<string, 'opt-in'>>) {
      return render(
        <Listbox.Root multiple="opt-in" {...props}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('highlights a hovered item without moving focus in opt-in mode', async () => {
      await renderOptInList();
      const itemA = screen.getByRole('option', { name: 'a' });
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemA.focus());

      movePointerOver(itemB);

      expect(itemA).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
      expect(itemA).not.toHaveAttribute('data-highlighted');
    });

    it('returns the highlight to the focused item on a key press', async () => {
      await renderOptInList();
      const itemA = screen.getByRole('option', { name: 'a' });
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemA.focus());
      movePointerOver(itemB);
      expect(itemB).toHaveAttribute('data-highlighted');

      fireEvent.keyDown(itemA, { key: 'Home' });

      expect(itemA).toHaveAttribute('data-highlighted');
      expect(itemB).not.toHaveAttribute('data-highlighted');
    });

    it.each([
      { key: 'Shift' },
      { key: 'Control' },
      { key: 'Meta' },
      { key: 'Alt' },
      { key: 'Tab' },
    ])('keeps the highlight on the hovered item when $key is pressed', async ({ key }) => {
      const handleItemHighlighted = vi.fn();
      await renderOptInList({ onItemHighlighted: handleItemHighlighted });
      const itemA = screen.getByRole('option', { name: 'a' });
      const itemC = screen.getByRole('option', { name: 'c' });
      await act(async () => itemA.focus());
      movePointerOver(itemC);
      expect(itemC).toHaveAttribute('data-highlighted');
      handleItemHighlighted.mockClear();

      fireEvent.keyDown(itemA, { key });

      expect(itemC).toHaveAttribute('data-highlighted');
      expect(itemA).not.toHaveAttribute('data-highlighted');
      expect(handleItemHighlighted.mock.calls.length).toBe(0);
    });

    it('reports only the item an arrow key moves to while another item is hovered', async () => {
      const handleItemHighlighted = vi.fn();
      await renderOptInList({ onItemHighlighted: handleItemHighlighted });
      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      movePointerOver(screen.getByRole('option', { name: 'c' }));
      handleItemHighlighted.mockClear();

      fireEvent.keyDown(itemA, { key: 'ArrowDown' });

      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-highlighted');
      expect(handleItemHighlighted.mock.calls.map(([value]) => value)).toEqual(['b']);
    });

    describe('pointer over content that is not an item', () => {
      function renderGroupedList(rootProps: Listbox.Root.Props<string, boolean | 'opt-in'> = {}) {
        return render(
          <div>
            <button>Outside</button>
            <Listbox.Root {...rootProps}>
              <Listbox.List>
                <Listbox.Group>
                  <Listbox.GroupLabel>Fruits</Listbox.GroupLabel>
                  <Listbox.Item value="apple">
                    <span>Apple</span>
                  </Listbox.Item>
                  <Listbox.Item value="banana">Banana</Listbox.Item>
                </Listbox.Group>
              </Listbox.List>
            </Listbox.Root>
          </div>,
        );
      }

      function reports(handleItemHighlighted: ReturnType<typeof vi.fn>) {
        return handleItemHighlighted.mock.calls.map(([itemValue, eventDetails]) => [
          itemValue,
          eventDetails.reason,
          eventDetails.index,
        ]);
      }

      it.skipIf(isJSDOM)(
        'keeps the highlight off items when pressing a group label',
        async ({ onTestFinished }) => {
          const { userEvent } = await import('vitest/browser');
          onTestFinished(resetBrowserPointer);
          const handleItemHighlighted = vi.fn();
          await renderGroupedList({ onItemHighlighted: handleItemHighlighted });
          const apple = screen.getByRole('option', { name: 'Apple' });
          await act(async () => screen.getByRole('button').focus());
          // Browser clicks run outside Testing Library's act.
          // eslint-disable-next-line testing-library/no-unnecessary-act
          await act(async () => userEvent.click(screen.getByText('Fruits')));
          expect(apple).toHaveFocus();
          expect(apple).not.toHaveAttribute('data-highlighted');
          expect(handleItemHighlighted).not.toHaveBeenCalled();
          fireEvent.keyDown(apple, { key: 'ArrowDown' });
          expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute(
            'data-highlighted',
          );
        },
      );

      it.each([
        { name: 'a group label', getTarget: () => screen.getByText('Fruits') },
        { name: 'a gap between items', getTarget: () => screen.getByRole('group') },
        { name: 'the padding of the list', getTarget: () => screen.getByRole('listbox') },
      ])('removes the hover highlight when the pointer moves onto $name', async ({ getTarget }) => {
        const handleItemHighlighted = vi.fn();
        await renderGroupedList({ onItemHighlighted: handleItemHighlighted });
        const banana = screen.getByRole('option', { name: 'Banana' });

        movePointerOver(banana);
        expect(banana).toHaveAttribute('data-highlighted');

        movePointerOver(getTarget());

        expect(banana).not.toHaveAttribute('data-highlighted');
        expect(reports(handleItemHighlighted)).toEqual([
          ['banana', 'pointer', 1],
          [undefined, 'pointer', -1],
        ]);
      });

      it.each([
        {
          name: 'opt-in mode, where the pointer leaves focus alone',
          multiple: 'opt-in' as const,
          focused: 'Apple',
        },
        {
          name: 'single selection, where the pointer moves focus',
          multiple: false as const,
          focused: 'Banana',
        },
      ])(
        'highlights no item, not even the focused one, in $name',
        async ({ multiple, focused }) => {
          const handleItemHighlighted = vi.fn();
          await renderGroupedList({ multiple, onItemHighlighted: handleItemHighlighted });
          const apple = screen.getByRole('option', { name: 'Apple' });
          const banana = screen.getByRole('option', { name: 'Banana' });
          await act(async () => apple.focus());
          expect(apple).toHaveAttribute('data-highlighted');
          movePointerOver(banana);
          expect(banana).toHaveAttribute('data-highlighted');
          handleItemHighlighted.mockClear();

          movePointerOver(screen.getByText('Fruits'));

          expect(screen.getByRole('option', { name: focused })).toHaveFocus();
          expect(apple).not.toHaveAttribute('data-highlighted');
          expect(banana).not.toHaveAttribute('data-highlighted');
          expect(reports(handleItemHighlighted)).toEqual([[undefined, 'pointer', -1]]);
        },
      );

      it('keeps highlighting no item when the pointer leaves the list', async () => {
        const handleItemHighlighted = vi.fn();
        await renderGroupedList({ multiple: 'opt-in', onItemHighlighted: handleItemHighlighted });
        const apple = screen.getByRole('option', { name: 'Apple' });
        await act(async () => apple.focus());
        movePointerOver(screen.getByText('Fruits'));
        expect(apple).not.toHaveAttribute('data-highlighted');
        handleItemHighlighted.mockClear();

        fireEvent.mouseLeave(screen.getByRole('listbox'));

        expect(apple).not.toHaveAttribute('data-highlighted');
        expect(handleItemHighlighted).not.toHaveBeenCalled();
      });

      it.each([
        { name: 'a key that moves focus', key: 'ArrowDown', highlighted: 'Banana' },
        { name: 'a key that leaves focus where it is', key: 'ArrowUp', highlighted: 'Apple' },
      ])('highlights the focused item again after $name', async ({ key, highlighted }) => {
        await renderGroupedList();
        const apple = screen.getByRole('option', { name: 'Apple' });
        await act(async () => apple.focus());
        movePointerOver(screen.getByText('Fruits'));
        expect(apple).not.toHaveAttribute('data-highlighted');

        fireEvent.keyDown(apple, { key });

        const item = screen.getByRole('option', { name: highlighted });
        expect(item).toHaveFocus();
        expect(item).toHaveAttribute('data-highlighted');
      });

      it('keeps the highlight hidden while only a modifier key is pressed', async () => {
        await renderGroupedList();
        const apple = screen.getByRole('option', { name: 'Apple' });
        await act(async () => apple.focus());
        movePointerOver(screen.getByText('Fruits'));
        expect(apple).not.toHaveAttribute('data-highlighted');

        fireEvent.keyDown(apple, { key: 'Shift' });

        expect(apple).not.toHaveAttribute('data-highlighted');
      });

      it('keeps the hover highlight while the pointer moves over the content of the item', async () => {
        const handleItemHighlighted = vi.fn();
        await renderGroupedList({ onItemHighlighted: handleItemHighlighted });
        const apple = screen.getByRole('option', { name: 'Apple' });

        movePointerOver(apple);
        movePointerOver(screen.getByText('Apple'));

        expect(apple).toHaveAttribute('data-highlighted');
        expect(reports(handleItemHighlighted)).toEqual([['apple', 'pointer', 0]]);
      });

      it('moves the hover highlight between items without reporting an unhighlight', async () => {
        const handleItemHighlighted = vi.fn();
        await renderGroupedList({ onItemHighlighted: handleItemHighlighted });

        movePointerOver(screen.getByRole('option', { name: 'Apple' }));
        movePointerOver(screen.getByRole('option', { name: 'Banana' }));

        expect(reports(handleItemHighlighted)).toEqual([
          ['apple', 'pointer', 0],
          ['banana', 'pointer', 1],
        ]);
      });

      it('reports nothing when items are not highlighted on hover', async () => {
        const handleItemHighlighted = vi.fn();
        await renderGroupedList({
          highlightItemOnHover: false,
          onItemHighlighted: handleItemHighlighted,
        });

        movePointerOver(screen.getByRole('option', { name: 'Banana' }));
        movePointerOver(screen.getByText('Fruits'));

        expect(handleItemHighlighted).not.toHaveBeenCalled();
      });
    });

    describe('prop: highlightItemOnHover', () => {
      it.each([
        { name: 'highlights', highlightItemOnHover: true },
        { name: 'does not highlight', highlightItemOnHover: false },
      ])('$name a hovered item when $highlightItemOnHover', async ({ highlightItemOnHover }) => {
        await renderListWithOutsideButton(highlightItemOnHover);
        const itemB = screen.getByRole('option', { name: 'b' });

        movePointerOver(itemB);

        expect(itemB.hasAttribute('data-highlighted')).toBe(highlightItemOnHover);
      });
    });
  });

  describe('multiple selection', () => {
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
    it('keeps the selection when plain arrow keys move focus', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple defaultValue={['a', 'b']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());

      fireEvent.keyDown(itemB, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      expect(handleValueChange).not.toHaveBeenCalled();
    });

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
        <Listbox.Root multiple="opt-in" onValueChange={onValueChange} {...props}>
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

    it('moves the selection when Home and End move focus', async () => {
      const handleValueChange = vi.fn();
      await renderOptIn({ defaultValue: ['b'] }, handleValueChange);

      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemB.focus());

      fireEvent.keyDown(itemB, { key: 'End' });
      await flushMicrotasks();
      fireEvent.keyDown(screen.getByRole('option', { name: 'c' }), { key: 'Home' });
      await flushMicrotasks();

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['c'], ['a']]);
    });

    it('keeps the selection while focus passes over a disabled item, which becomes the range anchor', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['e']} onValueChange={handleValueChange}>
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
      fireEvent.keyDown(option('a'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(option('b')).toHaveFocus();
      expect(handleValueChange).not.toHaveBeenCalled();

      fireEvent.click(option('d'), { shiftKey: true });
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['e', 'c', 'd']]);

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

    it('moves the selection to the item a typed character moves focus to', async () => {
      const handleValueChange = vi.fn();
      const { user } = await renderOptIn({ defaultValue: ['a'] }, handleValueChange);

      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      await user.keyboard('c');

      expect(screen.getByRole('option', { name: 'c' })).toHaveFocus();
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['c']]);
    });

    it('toggles items on touch tap, like multiple', async () => {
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
      fireEvent.pointerDown(itemC, { pointerType: 'touch' });
      fireEvent.click(itemC, { detail: 1 });

      const itemA = screen.getByRole('option', { name: 'a' });
      fireEvent.pointerDown(itemA, { pointerType: 'touch' });
      fireEvent.click(itemA, { detail: 1 });

      expect(handleValueChange).toHaveBeenCalledTimes(2);
      expect(handleValueChange.mock.calls[0][0]).toEqual(['a', 'b', 'c']);
      expect(handleValueChange.mock.calls[1][0]).toEqual(['b', 'c']);
    });

    it('replaces the selection on Space after a touch tap on the same item', async () => {
      const handleValueChange = vi.fn();

      const { user } = await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemB = screen.getByRole('option', { name: 'b' });
      fireEvent.pointerDown(itemB, { pointerType: 'touch' });
      fireEvent.click(itemB, { detail: 1 });
      await act(async () => itemB.focus());
      await user.keyboard(' ');

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a', 'b'], ['b']]);
    });

    it.each([
      {
        name: 'replaces the selection on a click without a press count after a touch press that ended without a click',
        // The first click comes from assistive technology, since the touch press never clicked.
        clicks: [{ detail: 0 }],
        expected: [['b']],
      },
      {
        name: 'replaces the selection on a second click that has no pointer press of its own after a touch tap',
        clicks: [{ detail: 1 }, { detail: 1 }],
        expected: [['a', 'b'], ['b']],
      },
    ])('$name', async ({ clicks, expected }) => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemB = screen.getByRole('option', { name: 'b' });
      fireEvent.pointerDown(itemB, { pointerType: 'touch' });
      clicks.forEach((click) => {
        fireEvent.click(itemB, click);
      });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(expected);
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
        <Listbox.Root multiple="opt-in" defaultValue={['a']} onValueChange={handleValueChange}>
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

  describe('keyboard navigation', () => {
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
      'Shift+Arrow preserves earlier selections when shrinking and reversing a range in $name mode',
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
        fireEvent.keyDown(option('c'), { key: 'ArrowUp', shiftKey: true });
        await flushMicrotasks();
        fireEvent.keyDown(option('b'), { key: 'ArrowUp', shiftKey: true });
        await flushMicrotasks();

        expect(option('a')).toHaveAttribute('data-highlighted');
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([
          ['b', 'd', 'c'],
          ['b', 'd'],
          ['b', 'd', 'a'],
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
        <Listbox.Root multiple="opt-in" onValueChange={handleValueChange}>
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
      // Typing moves the selection to Cherry alone.
      fireEvent.keyDown(option('Banana'), { key: 'C', shiftKey: true });
      await flushMicrotasks();
      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Cherry']);

      fireEvent.keyDown(option('Cherry'), { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['Cherry', 'Date']);
    });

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
      expect(list).not.toHaveAttribute('tabindex');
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

    it('does not highlight items on hover', async () => {
      await renderDisabledList();
      const itemB = screen.getByRole('option', { name: 'b' });

      movePointerOver(itemB);

      expect(itemB).not.toHaveAttribute('data-highlighted');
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
        clock.tick(500);
        await type('a');
        expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      });

      it('selects with Space and starts a new search once the search has ended', async () => {
        const handleValueChange = vi.fn();
        await renderFruits({ onValueChange: handleValueChange });
        await act(async () => screen.getByRole('option', { name: 'Apple' }).focus());

        await type('b');
        expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();

        clock.tick(500);
        await type(' ');
        fireEvent.keyUp(document.activeElement as HTMLElement, { key: ' ' });
        expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['banana']);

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
        await type(' ');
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
          expected: [],
        },
      ])('$name while a search is in progress', async ({ multiple, modifier, expected }) => {
        const handleValueChange = vi.fn();
        await renderFakeTimers(
          <Listbox.Root multiple={multiple} onValueChange={handleValueChange}>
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
        handleValueChange.mockClear();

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

  describe('range anchor when the items change', () => {
    it('extends a Shift+press range from the pressed item after an item before it is removed', async () => {
      const handleValueChange = vi.fn();
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root multiple onValueChange={handleValueChange}>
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
      fireEvent.click(screen.getByRole('option', { name: 'b' }));
      await setProps({ names: ['b', 'c', 'd', 'e'] });
      fireEvent.click(screen.getByRole('option', { name: 'd' }), { shiftKey: true });

      expect(handleValueChange.mock.lastCall?.[0]).toEqual(['b', 'c', 'd']);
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

  describe('removing the focused item', () => {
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

    function NamedList(props: { names: string[]; keyPrefix?: string }) {
      const { names, keyPrefix = '' } = props;
      return (
        <Listbox.Root>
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
});
