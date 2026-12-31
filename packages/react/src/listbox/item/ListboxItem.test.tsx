import { beforeAll, expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { createRenderer, describeConformance, isJSDOM, resetBrowserPointer } from '#test-utils';

describe('<Listbox.Item />', () => {
  beforeAll(resetBrowserPointer);

  const { render } = createRenderer();

  describeConformance(<Listbox.Item value="a" />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Listbox.Root>
          <Listbox.List>{node}</Listbox.List>
        </Listbox.Root>,
      );
    },
  }));

  it('sets aria-selected to true on selected items and false on the others', async () => {
    await render(
      <Listbox.Root defaultValue="a">
        <Listbox.List>
          <Listbox.Item value="a">a</Listbox.Item>
          <Listbox.Item value="b">b</Listbox.Item>
        </Listbox.List>
      </Listbox.Root>,
    );

    expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('aria-selected', 'false');
  });

  it('leaves a portaled action to its button and still handles clicks on item descendants', async () => {
    const handleSave = vi.fn();
    const handleValueChange = vi.fn();
    const { user } = await render(
      <Listbox.Root multiple defaultValue={['a']} onValueChange={handleValueChange}>
        <Listbox.List>
          <Listbox.Item value="a">
            <span>Apple</span>
            {ReactDOM.createPortal(<button onClick={handleSave}>Save</button>, document.body)}
          </Listbox.Item>
        </Listbox.List>
      </Listbox.Root>,
    );

    const item = screen.getByRole('option', { name: 'Apple' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(item).toHaveAttribute('aria-selected', 'true');
    await user.click(save);
    expect(handleSave).toHaveBeenCalledOnce();
    expect(handleValueChange).not.toHaveBeenCalled();
    expect(item).toHaveAttribute('aria-selected', 'true');
    expect(item).not.toHaveAttribute('data-highlighted');
    expect(save).toHaveFocus();

    expect(fireEvent.mouseDown(save, { shiftKey: true })).toBe(true);
    expect(save).toHaveFocus();

    await user.click(screen.getByText('Apple'));
    expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual([[]]);
  });

  describe('prop: value', () => {
    it('selects the new value after the value of a rendered item changes', async () => {
      const handleValueChange = vi.fn();
      function App(props: { value: string }) {
        return (
          <Listbox.Root onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value={props.value}>b</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps, user } = await render(<App value="b" />);

      await setProps({ value: 'b2' });
      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual(['b2']);
    });

    it.each([
      { name: 'logs an error when two items share a value', secondValue: 'a', expected: 1 },
      { name: 'does not log an error when every value is unique', secondValue: 'b', expected: 0 },
    ])('$name', async ({ secondValue, expected }) => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a">one</Listbox.Item>
            <Listbox.Item value={secondValue}>two</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const duplicateErrors = consoleErrorSpy.mock.calls.filter((call) =>
        String(call[0]).includes('have the value a'),
      );
      consoleErrorSpy.mockRestore();
      expect(duplicateErrors).toHaveLength(expected);
    });

    it.each([
      {
        name: 'logs an error when the value of a rendered item changes to the value of another item',
        nextValues: ['a', 'a'],
        expected: 1,
      },
      {
        name: 'does not log an error when two rendered items swap values',
        nextValues: ['b', 'a'],
        expected: 0,
      },
    ])('$name', async ({ nextValues, expected }) => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      function App(props: { values: string[] }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value={props.values[0]}>one</Listbox.Item>
              <Listbox.Item value={props.values[1]}>two</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App values={['a', 'b']} />);
      const getDuplicateErrors = () =>
        consoleErrorSpy.mock.calls.filter((call) => String(call[0]).includes('have the value'));
      expect(getDuplicateErrors()).toHaveLength(0);

      await setProps({ values: nextValues });

      const duplicateErrors = getDuplicateErrors();
      consoleErrorSpy.mockRestore();
      expect(duplicateErrors).toHaveLength(expected);
    });

    it('does not log an error when an item takes the value of an item removed with it, without the list rendering', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let setRows: (rows: string[]) => void = () => {};
      function Rows() {
        const [rows, setRowsState] = React.useState(['a', 'b']);
        setRows = setRowsState;
        return rows.map((row, index) => (
          <Listbox.Item key={index} value={row}>
            {row}
          </Listbox.Item>
        ));
      }
      await render(
        <Listbox.Root>
          <Listbox.List>
            <Rows />
          </Listbox.List>
        </Listbox.Root>,
      );

      await act(async () => setRows(['b']));

      const duplicateErrors = consoleErrorSpy.mock.calls.filter((call) =>
        String(call[0]).includes('have the value'),
      );
      consoleErrorSpy.mockRestore();
      expect(screen.getAllByRole('option')).toHaveLength(1);
      expect(duplicateErrors).toHaveLength(0);
    });
  });

  describe('prop: disabled', () => {
    it('only prevents activation and handled navigation keys on a disabled item', async () => {
      await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a" disabled>
              Apple
            </Listbox.Item>
            <Listbox.Item value="b">Banana</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const [apple, banana] = screen.getAllByRole('option');
      await act(async () => apple.focus());
      expect(apple).toHaveFocus();
      expect(fireEvent.keyDown(apple, { key: 'PageDown' })).toBe(true);
      expect(fireEvent.keyDown(apple, { key: 'f', ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(apple, { key: 'f', metaKey: true })).toBe(true);
      expect(fireEvent.keyDown(apple, { key: 'x' })).toBe(true);
      expect(fireEvent.keyDown(apple, { key: ' ' })).toBe(false);
      expect(fireEvent.keyDown(apple, { key: 'Enter' })).toBe(false);
      expect(fireEvent.keyDown(apple, { key: 'ArrowDown' })).toBe(false);
      expect(banana).toHaveFocus();
    });

    it('allows the default action of a control portaled from a disabled option', async () => {
      const { user } = await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a" disabled>
              Apple
              {ReactDOM.createPortal(
                <input type="checkbox" aria-label="Save a copy" />,
                document.body,
              )}
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const checkbox = screen.getByRole('checkbox', { name: 'Save a copy' });
      expect(checkbox).not.toBeChecked();
      expect(fireEvent.pointerDown(checkbox)).toBe(true);
      await user.click(checkbox);
      expect(checkbox).toBeChecked();
    });

    it('lets the user keep typing in an editor portaled from an option that becomes disabled', async () => {
      function App(props: { disabled: boolean }) {
        return (
          <Listbox.Root>
            <Listbox.List>
              <Listbox.Item value="a" disabled={props.disabled}>
                Apple
                {ReactDOM.createPortal(<input aria-label="Rename" />, document.body)}
              </Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { user, setProps } = await render(<App disabled={false} />);
      const input = screen.getByRole('textbox', { name: 'Rename' });

      await user.click(input);
      await user.keyboard('x');
      expect(input).toHaveValue('x');

      await setProps({ disabled: true });
      expect(input).toHaveFocus();
      await user.keyboard('y');

      expect(input).toHaveValue('xy');
    });

    it.each([
      { name: 'leaves the item out of', disabled: true, expected: ['a', 'c'] },
      { name: 'includes the item in', disabled: false, expected: ['a', 'b', 'c'] },
    ])('$name select all after it rendered enabled: $disabled', async ({ disabled, expected }) => {
      const handleValueChange = vi.fn();
      function App(props: { disabled: boolean }) {
        return (
          <Listbox.Root multiple onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b" disabled={props.disabled}>
                b
              </Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { setProps } = await render(<App disabled={false} />);

      await setProps({ disabled });
      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      fireEvent.keyDown(itemA, { key: 'a', ctrlKey: true });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([expected]);
    });
  });

  describe('prop: nativeButton', () => {
    it.each([
      { name: 'a div', nativeButton: false, tagName: 'DIV' },
      { name: 'a button', nativeButton: true, tagName: 'BUTTON' },
    ])('selects the item rendered as $name when pressed', async ({ nativeButton, tagName }) => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item
              value="a"
              nativeButton={nativeButton}
              render={nativeButton ? <button type="button" /> : undefined}
            >
              a
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const item = screen.getByRole('option', { name: 'a' });
      expect(item.tagName).toBe(tagName);

      await user.click(item);

      expect(handleValueChange.mock.lastCall?.[0]).toBe('a');
    });

    it('renders a button that does not submit a form by default', async () => {
      await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a" nativeButton render={<button />}>
              a
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('type', 'button');
    });

    it.each([
      { name: 'Enter', key: '{Enter}' },
      { name: 'Space', key: ' ' },
    ])('toggles the item rendered as a button once on $name', async ({ key }) => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a" nativeButton render={<button />}>
              a
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      await act(async () => screen.getByRole('option', { name: 'a' }).focus());
      await user.keyboard(key);

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a']]);
    });
  });

  describe('press with a modifier', () => {
    it.each([
      { name: 'an item', disabled: false },
      { name: 'a disabled item', disabled: true },
    ])('keeps the browser from selecting text and focuses $name', async ({ disabled }) => {
      await render(
        <Listbox.Root multiple>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b" disabled={disabled}>
              b
            </Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const item = screen.getByRole('option', { name: 'b' });

      // `fireEvent` returns `false` when the default action was prevented.
      expect(fireEvent.mouseDown(item)).toBe(true);
      expect(item).not.toHaveFocus();

      expect(fireEvent.mouseDown(item, { shiftKey: true })).toBe(false);
      expect(item).toHaveFocus();
    });

    it('leaves a press with a modifier to the browser in single selection', async () => {
      await render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(
        fireEvent.mouseDown(screen.getByRole('option', { name: 'a' }), { shiftKey: true }),
      ).toBe(true);
    });
  });

  describe('held key', () => {
    it.each([
      { name: 'Space', key: ' ' },
      { name: 'Enter', key: 'Enter' },
    ])('toggles an item once while $name is held', async ({ key }) => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      fireEvent.keyDown(itemA, { key });
      fireEvent.keyDown(itemA, { key, repeat: true });
      fireEvent.keyDown(itemA, { key, repeat: true });
      fireEvent.keyUp(itemA, { key });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a']]);
    });

    it('presses an item with a click after a held Space is released', async () => {
      const handleValueChange = vi.fn();

      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      await act(async () => itemA.focus());
      fireEvent.keyDown(itemA, { key: ' ' });
      fireEvent.keyDown(itemA, { key: ' ', repeat: true });
      fireEvent.keyUp(itemA, { key: ' ' });
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a']]);

      fireEvent.click(itemA, { detail: 1 });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a'], []]);
    });

    it('presses an item with a click after focus left it while Space was held', async () => {
      const handleValueChange = vi.fn();

      await render(
        <div>
          <Listbox.Root multiple onValueChange={handleValueChange}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>
          <button type="button">outside</button>
        </div>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      const outside = screen.getByRole('button', { name: 'outside' });
      await act(async () => itemA.focus());
      fireEvent.keyDown(itemA, { key: ' ' });
      fireEvent.keyDown(itemA, { key: ' ', repeat: true });
      await act(async () => outside.focus());
      fireEvent.keyUp(outside, { key: ' ' });
      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a']]);

      fireEvent.click(itemA, { detail: 1 });

      expect(handleValueChange.mock.calls.map((call) => call[0])).toEqual([['a'], []]);
    });
  });

  describe.skipIf(isJSDOM)('text selection', () => {
    it('selects a range of items without selecting their text on a Shift+press', async ({
      onTestFinished,
    }) => {
      const { userEvent } = await import('vitest/browser');
      onTestFinished(resetBrowserPointer);
      const handleValueChange = vi.fn();
      await render(
        <Listbox.Root multiple onValueChange={handleValueChange}>
          <Listbox.List>
            <Listbox.Item value="a">Apple</Listbox.Item>
            <Listbox.Item value="b">Banana</Listbox.Item>
            <Listbox.Item value="c">Cherry</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      // Real browser input (vitest/browser) updates React state outside Testing Library's act.
      // eslint-disable-next-line testing-library/no-unnecessary-act
      await act(async () => {
        await userEvent.click(screen.getByRole('option', { name: 'Apple' }));
        await userEvent.click(screen.getByRole('option', { name: 'Cherry' }), {
          modifiers: ['Shift'],
        });
      });

      await waitFor(() => {
        expect(handleValueChange.mock.lastCall?.[0]).toEqual(['a', 'b', 'c']);
      });
      expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
      expect(window.getSelection()?.toString()).toBe('');
    });
  });
});
