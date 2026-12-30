import { afterEach, expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { createRenderer, describeConformance, isJSDOM, setApplePlatform } from '#test-utils';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

describe('<Listbox.List />', () => {
  const { render } = createRenderer();

  describeConformance(<Listbox.List />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Listbox.Root>{node}</Listbox.Root>);
    },
  }));

  describe('ARIA attributes', () => {
    it.each([
      { name: 'multiple selection', multiple: true, expected: 'true' },
      { name: 'opt-in selection', multiple: 'opt-in' as const, expected: 'true' },
      { name: 'single selection', multiple: false, expected: null },
    ])('sets aria-multiselectable to $expected with $name', async ({ multiple, expected }) => {
      await render(
        <Listbox.Root multiple={multiple}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe(expected);
    });

    it.each([
      { name: 'enabled', disabled: false, expected: null },
      { name: 'disabled', disabled: true, expected: 'true' },
    ])(
      'sets aria-disabled to $expected when the listbox is $name',
      async ({ disabled, expected }) => {
        await render(
          <Listbox.Root disabled={disabled}>
            <Listbox.List>
              <Listbox.Item value="a">a</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        expect(screen.getByRole('listbox').getAttribute('aria-disabled')).toBe(expected);
      },
    );

    it.each([
      { name: 'vertical by default', orientation: undefined, expected: 'vertical' },
      { name: 'horizontal', orientation: 'horizontal' as const, expected: 'horizontal' },
    ])('sets aria-orientation to $name', async ({ orientation, expected }) => {
      await render(
        <Listbox.Root orientation={orientation}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(screen.getByRole('listbox')).toHaveAttribute('aria-orientation', expected);
    });
  });

  describe('key presses from content inside the list', () => {
    function renderList(input: React.ReactNode) {
      return render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Item value="apple">Apple</Listbox.Item>
            <Listbox.Item value="banana">Banana</Listbox.Item>
            {input}
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it('moves focus to the matching item when typing in an input inside the list', async () => {
      const { user } = await renderList(<input aria-label="Rename" />);
      await act(async () => screen.getByRole('textbox', { name: 'Rename' }).focus());

      await user.keyboard('b');

      expect(screen.getByRole('option', { name: 'Banana' })).toHaveFocus();
    });

    it('leaves typing in a portaled input to the input', async () => {
      const { user } = await renderList(
        ReactDOM.createPortal(<input aria-label="Rename" />, document.body),
      );
      const textbox = screen.getByRole('textbox', { name: 'Rename' });
      await act(async () => textbox.focus());

      await user.keyboard('b');

      expect(textbox).toHaveFocus();
      expect(textbox).toHaveValue('b');
    });
  });

  describe('focus on the list element', () => {
    // JSDOM has no `scrollIntoView`, so the item gets one to record the calls.
    function spyOnScrollIntoView(element: HTMLElement) {
      const scrollIntoView = vi.fn();
      element.scrollIntoView = scrollIntoView;
      return scrollIntoView;
    }

    function renderList(rootProps: Listbox.Root.Props<string> = {}) {
      return render(
        <Listbox.Root {...rootProps}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
            <Listbox.Item value="c">c</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
    }

    it.each([
      { name: 'the selected item', rootProps: { defaultValue: 'c' }, expected: 'c' },
      { name: 'the first item when nothing is selected', rootProps: {}, expected: 'a' },
    ])(
      'passes focus to $name and scrolls to it when focus comes from elsewhere',
      async ({ rootProps, expected }) => {
        await renderList(rootProps);
        const list = screen.getByRole('listbox');
        const item = screen.getByRole('option', { name: expected });
        const scrollSpy = spyOnScrollIntoView(item);

        await act(async () => list.focus());

        expect(item).toHaveFocus();
        expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
      },
    );

    it.each([
      { name: 'the pointer was released', end: (list: HTMLElement) => fireEvent.pointerUp(list) },
      {
        name: 'the press was canceled',
        end: (list: HTMLElement) => fireEvent.pointerCancel(list),
      },
      {
        name: 'a key was pressed',
        end: () => fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Shift' }),
      },
      { name: 'focus left the list', end: (list: HTMLElement) => fireEvent.blur(list) },
    ])(
      'scrolls to the tab stop when the list receives focus after a press and $name',
      async ({ end }) => {
        await renderList({ defaultValue: 'a' });
        const list = screen.getByRole('listbox');
        const itemA = screen.getByRole('option', { name: 'a' });
        await act(async () => itemA.focus());
        const scrollSpy = spyOnScrollIntoView(itemA);

        fireEvent.pointerDown(list);
        end(list);
        await act(async () => list.focus());

        expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
      },
    );

    it.skipIf(isJSDOM)('passes focus to the tab stop without scrolling after a press', async () => {
      const names = Array.from({ length: 40 }, (_, index) => `item ${index}`);
      await render(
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
      list.scrollTop = 400;
      expect(list.scrollTop).toBe(400);

      // A press on a gap between items or on a group label focuses the list.
      fireEvent.pointerDown(list);
      await act(async () => list.focus());

      expect(screen.getByRole('option', { name: 'item 0' })).toHaveFocus();
      expect(list.scrollTop).toBe(400);
    });

    it.each([
      { name: 'the first item', rootProps: {}, expected: 'a' },
      { name: 'the selected item', rootProps: { defaultValue: 'c' }, expected: 'c' },
    ])(
      'moves focus to $name when focused during mount before items register',
      async ({ rootProps, expected }) => {
        await render(
          <Listbox.Root {...rootProps}>
            <Listbox.List
              ref={(node) => {
                node?.focus();
              }}
            >
              <Listbox.Item value="a">a</Listbox.Item>
              <Listbox.Item value="b">b</Listbox.Item>
              <Listbox.Item value="c">c</Listbox.Item>
            </Listbox.List>
          </Listbox.Root>,
        );

        const item = screen.getByRole('option', { name: expected });
        expect(item).toHaveFocus();
        expect(item).toHaveAttribute('data-highlighted');
      },
    );

    it('moves focus to the tab stop when items mount into a focused empty list', async () => {
      function App(props: { names: string[] }) {
        return (
          <Listbox.Root defaultValue="b">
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

      const { setProps } = await render(<App names={[]} />);
      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      expect(list).toHaveFocus();

      await setProps({ names: ['a', 'b'] });

      const itemB = screen.getByRole('option', { name: 'b' });
      expect(itemB).toHaveFocus();
      expect(itemB).toHaveAttribute('data-highlighted');
    });

    it('does not steal focus when items mount after focus left an empty list', async () => {
      function App(props: { names: string[] }) {
        return (
          <React.Fragment>
            <button type="button">Outside</button>
            <Listbox.Root>
              <Listbox.List>
                {props.names.map((name) => (
                  <Listbox.Item key={name} value={name}>
                    {name}
                  </Listbox.Item>
                ))}
              </Listbox.List>
            </Listbox.Root>
          </React.Fragment>
        );
      }

      const { setProps } = await render(<App names={[]} />);
      const list = screen.getByRole('listbox');
      const outside = screen.getByRole('button', { name: 'Outside' });
      await act(async () => list.focus());
      expect(list).toHaveFocus();
      await act(async () => outside.focus());
      expect(outside).toHaveFocus();

      await setProps({ names: ['a', 'b'] });

      expect(outside).toHaveFocus();
      expect(screen.getByRole('option', { name: 'a' })).not.toHaveAttribute('data-highlighted');
    });
  });

  describe('Ctrl+N and Ctrl+P', () => {
    afterEach(() => {
      setApplePlatform(undefined);
    });

    async function renderList(props: Listbox.List.Props = {}) {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Listbox.Root activateOnFocus onValueChange={onValueChange}>
          <Listbox.List {...props}>
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );
      const itemA = screen.getByRole('option', { name: 'a' });
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemA.focus());
      expect(itemA).toHaveFocus();
      return { user, itemA, itemB, onValueChange };
    }

    it('move focus and the selection that follows it on Apple platforms', async () => {
      setApplePlatform(true);
      const { user, itemA, itemB, onValueChange } = await renderList();

      await user.keyboard('{Control>}n{/Control}');
      expect(itemB).toHaveFocus();
      expect(onValueChange.mock.lastCall?.[0]).toBe('b');

      await user.keyboard('{Control>}p{/Control}');
      expect(itemA).toHaveFocus();
      expect(onValueChange.mock.lastCall?.[0]).toBe('a');
    });

    it('do nothing on other platforms', async () => {
      setApplePlatform(false);
      const { user, itemA } = await renderList();

      await user.keyboard('{Control>}n{/Control}');

      expect(itemA).toHaveFocus();
    });

    it('can be canceled with preventBaseUIHandler', async () => {
      setApplePlatform(true);
      const { user, itemA, itemB } = await renderList({
        onKeyDown(event) {
          if (event.key === 'n') {
            event.preventBaseUIHandler();
          }
        },
      });

      await user.keyboard('{Control>}n{/Control}');
      expect(itemA).toHaveFocus();

      await user.keyboard('[ArrowDown]');
      expect(itemB).toHaveFocus();
    });
  });

  describe('a custom onKeyDown handler', () => {
    it.each([
      { name: 'onKeyDown prop', key: ' ', useRender: false },
      { name: 'onKeyDown prop', key: 'Enter', useRender: false },
      { name: 'render prop onKeyDown', key: ' ', useRender: true },
      { name: 'render prop onKeyDown', key: 'Enter', useRender: true },
    ])('activates the focused item on $key when the list has $name', async ({ key, useRender }) => {
      const handleKeyDown = vi.fn();
      const { user } = await render(
        <Listbox.Root multiple="opt-in">
          <Listbox.List
            onKeyDown={useRender ? undefined : handleKeyDown}
            render={useRender ? <div onKeyDown={handleKeyDown} /> : undefined}
          >
            <Listbox.Item value="a">a</Listbox.Item>
            <Listbox.Item value="b">b</Listbox.Item>
          </Listbox.List>
        </Listbox.Root>,
      );

      const itemA = screen.getByRole('option', { name: 'a' });
      const itemB = screen.getByRole('option', { name: 'b' });
      await act(async () => itemA.focus());
      expect(itemA).not.toHaveAttribute('data-selected');
      fireEvent.mouseMove(itemB, { movementX: 1 });
      await user.keyboard(key === 'Enter' ? '{Enter}' : ' ');

      expect(handleKeyDown).toHaveBeenCalledTimes(1);
      expect(itemA).toHaveAttribute('data-highlighted');
      expect(itemA).toHaveAttribute('data-selected');
    });
  });
});
