import * as React from 'react';
import { expect, describe, it } from 'vitest';
import { Toolbar } from '@base-ui/react/toolbar';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { act, screen } from '@mui/internal-test-utils';
import { compositeTabStopTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';
import type { Orientation } from '../../internals/types';
import { useToolbarRootContext } from './ToolbarRootContext';

describe('<Toolbar.Root />', () => {
  const { render } = createRenderer();

  describeConformance(<Toolbar.Root />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

  compositeTabStopTests({
    render,
    group: (items) => <Toolbar.Root>{items}</Toolbar.Root>,
    item: ({ key, ...props }) => (
      <Toolbar.Button key={key} focusableWhenDisabled={false} {...props} />
    ),
  });

  compositeTabStopTests({
    render,
    group: (items) => <Toolbar.Root>{items}</Toolbar.Root>,
    item: ({ key, ...props }) => <Toolbar.Button key={key} {...props} />,
    focusableWhenDisabled: true,
  });

  it('uses the new focusability of a disabled replacement in the same update', async () => {
    function App({ busy }: { busy: boolean }) {
      return (
        <Toolbar.Root>
          <Toolbar.Button disabled={busy} focusableWhenDisabled={false}>
            Undo
          </Toolbar.Button>
          <Toolbar.Button disabled focusableWhenDisabled={busy}>
            Redo
          </Toolbar.Button>
          <Toolbar.Button>Save</Toolbar.Button>
        </Toolbar.Root>
      );
    }

    const { setProps, user } = await render(<App busy={false} />);
    expect(screen.getByText('Undo').tabIndex).toBe(0);
    expect(screen.getByText('Redo')).toBeDisabled();
    await setProps({ busy: true });
    expect(screen.getByText('Undo')).toBeDisabled();
    expect(screen.getByText('Redo')).toHaveAttribute('aria-disabled', 'true');
    await user.tab();
    expect(screen.getByText('Redo')).toHaveFocus();
  });

  it.skipIf(isJSDOM).each([
    { name: 'display: none', style: { display: 'none' } },
    { name: 'visibility: hidden', style: { visibility: 'hidden' } },
  ] as const)(
    'keeps keyboard entry when disabling the focused button applies $name',
    async ({ style }) => {
      function App() {
        const [busy, setBusy] = React.useState(false);
        return (
          <React.Fragment>
            <button>Before</button>
            <Toolbar.Root>
              <Toolbar.Button
                disabled={busy}
                style={busy ? style : undefined}
                onClick={() => setBusy(true)}
              >
                Run
              </Toolbar.Button>
              <Toolbar.Button>Save</Toolbar.Button>
            </Toolbar.Root>
            <button>After</button>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      const run = screen.getByText('Run');
      const save = screen.getByText('Save');
      const before = screen.getByText('Before');
      before.focus();
      await user.tab();
      expect(run).toHaveFocus();
      expect(save.tabIndex).toBe(-1);

      await user.keyboard('{Enter}');
      expect(run).toHaveAttribute('aria-disabled', 'true');
      expect(run).toHaveStyle(style);
      expect(run.tabIndex).toBe(-1);
      before.focus();
      await user.tab();
      expect(save).toHaveFocus();
      await user.tab();
      expect(screen.getByText('After')).toHaveFocus();
      await user.tab({ shift: true });
      expect(save).toHaveFocus();
    },
  );

  it('skips replacements inside a disabled fieldset when a button becomes disabled', async () => {
    function App({ disabled }: { disabled: boolean }) {
      return (
        <Toolbar.Root>
          <Toolbar.Button disabled={disabled} focusableWhenDisabled={false}>
            Undo
          </Toolbar.Button>
          <fieldset disabled>
            <Toolbar.Button disabled>Redo</Toolbar.Button>
          </fieldset>
          <Toolbar.Button>Save</Toolbar.Button>
        </Toolbar.Root>
      );
    }

    const { setProps, user } = await render(<App disabled={false} />);
    expect(screen.getByText('Undo').tabIndex).toBe(0);
    expect(screen.getByText('Redo')).toBeDisabled();

    await setProps({ disabled: true });
    expect(screen.getByText('Undo')).toBeDisabled();
    await user.tab();
    expect(screen.getByText('Save')).toHaveFocus();
  });

  describe('ARIA attributes', () => {
    it('has role="toolbar"', async () => {
      const { container } = await render(<Toolbar.Root />);

      expect(container.firstElementChild as HTMLElement).toHaveAttribute('role', 'toolbar');
    });
  });

  describe('context', () => {
    function OptionalToolbarConsumer() {
      const context = useToolbarRootContext(true);
      return <span>{context?.orientation ?? 'outside'}</span>;
    }

    it('allows optional consumers both outside and inside a toolbar', async () => {
      await render(
        <div>
          <OptionalToolbarConsumer />
          <Toolbar.Root orientation="vertical">
            <OptionalToolbarConsumer />
          </Toolbar.Root>
        </div>,
      );

      expect(screen.getByText('outside')).toBeVisible();
      expect(screen.getByText('vertical')).toBeVisible();
    });
  });

  describe.skipIf(isJSDOM)('keyboard navigation', () => {
    it.each<{
      direction: TextDirection;
      orientation: Orientation;
      nextKey: string;
      prevKey: string;
    }>([
      { direction: 'ltr', orientation: 'horizontal', nextKey: 'ArrowRight', prevKey: 'ArrowLeft' },
      { direction: 'ltr', orientation: 'vertical', nextKey: 'ArrowDown', prevKey: 'ArrowUp' },
      { direction: 'rtl', orientation: 'horizontal', nextKey: 'ArrowLeft', prevKey: 'ArrowRight' },
      { direction: 'rtl', orientation: 'vertical', nextKey: 'ArrowDown', prevKey: 'ArrowUp' },
    ])(
      '$direction, orientation: $orientation',
      async ({ direction, orientation, nextKey, prevKey }) => {
        const { user } = await render(
          <DirectionProvider direction={direction}>
            <Toolbar.Root dir={direction} orientation={orientation}>
              <Toolbar.Button />
              <Toolbar.Link href="https://base-ui.com">Link</Toolbar.Link>
              <Toolbar.Group>
                <Toolbar.Button />
                <Toolbar.Button />
              </Toolbar.Group>
              <Toolbar.Input defaultValue="" />
            </Toolbar.Root>
          </DirectionProvider>,
        );
        const [button1, groupedButton1, groupedButton2] = screen.getAllByRole('button');
        const link = screen.getByText('Link');
        const input = screen.getByRole('textbox');

        await user.keyboard('[Tab]');
        expect(button1).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);
        expect(link).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);
        expect(groupedButton1).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);
        expect(groupedButton2).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);
        expect(input).toHaveFocus();

        // loop to the beginning
        await user.keyboard(`[${nextKey}]`);
        expect(button1).toHaveFocus();

        await user.keyboard(`[${prevKey}]`);
        expect(input).toHaveFocus();

        await user.keyboard(`[${prevKey}]`);
        expect(groupedButton2).toHaveFocus();
      },
    );

    it('does not wrap focus when loopFocus is false', async () => {
      const { user } = await render(
        <Toolbar.Root loopFocus={false}>
          <Toolbar.Button data-testid="first" />
          <Toolbar.Button data-testid="last" />
        </Toolbar.Root>,
      );
      const first = screen.getByTestId('first');
      const last = screen.getByTestId('last');

      await user.keyboard('[Tab]');
      expect(first).toHaveFocus();

      await user.keyboard('[ArrowLeft]');
      expect(first).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(last).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(last).toHaveFocus();
    });
  });

  describe('prop: disabled', () => {
    it('disables all toolbar items except links', async () => {
      await render(
        <Toolbar.Root disabled>
          <Toolbar.Button />
          <Toolbar.Link href="https://base-ui.com">Link</Toolbar.Link>
          <Toolbar.Input defaultValue="" />
          <Toolbar.Group>
            <Toolbar.Button />
            <Toolbar.Link href="https://base-ui.com">Link</Toolbar.Link>
            <Toolbar.Input defaultValue="" />
          </Toolbar.Group>
        </Toolbar.Root>,
      );

      [...screen.getAllByRole('button'), ...screen.getAllByRole('textbox')].forEach(
        (toolbarItem) => {
          expect(toolbarItem).toHaveAttribute('aria-disabled', 'true');
          expect(toolbarItem).toHaveAttribute('data-disabled');
        },
      );

      expect(screen.getByRole('group')).toHaveAttribute('data-disabled');

      screen.getAllByText('Link').forEach((link) => {
        expect(link).not.toHaveAttribute('data-disabled');
        expect(link).not.toHaveAttribute('aria-disabled');
      });
    });
  });

  describe.skipIf(isJSDOM)('prop: focusableWhenDisabled', () => {
    function expectFocusedWhenDisabled(element: Element) {
      expect(element).toHaveAttribute('data-disabled');
      expect(element).toHaveAttribute('aria-disabled', 'true');
      expect(element).toHaveFocus();
    }

    it('toolbar items can be focused when disabled by default', async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button disabled />
          <Toolbar.Group>
            <Toolbar.Button disabled />
            <Toolbar.Button disabled />
          </Toolbar.Group>
          <Toolbar.Input defaultValue="" disabled />
        </Toolbar.Root>,
      );

      const input = screen.getByRole('textbox');
      const buttons = screen.getAllByRole('button');
      [input, ...buttons].forEach((item) => {
        expect(item).not.toHaveAttribute('disabled');
      });

      const [button1, groupedButton1, groupedButton2] = buttons;

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expectFocusedWhenDisabled(groupedButton1);

      await user.keyboard('[ArrowRight]');
      expectFocusedWhenDisabled(groupedButton2);

      await user.keyboard('[ArrowRight]');
      expectFocusedWhenDisabled(input);

      // loop to the beginning
      await user.keyboard('[ArrowRight]');
      expect(button1).toHaveAttribute('tabindex', '0');

      await user.keyboard('[ArrowLeft]');
      expectFocusedWhenDisabled(input);

      await user.keyboard('[ArrowLeft]');
      expectFocusedWhenDisabled(groupedButton2);
    });

    it('toolbar items can individually disable focusableWhenDisabled', async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button disabled />
          <Toolbar.Group>
            <Toolbar.Button disabled />
            <Toolbar.Button disabled focusableWhenDisabled={false} />
          </Toolbar.Group>
          <Toolbar.Input defaultValue="" disabled />
        </Toolbar.Root>,
      );

      const input = screen.getByRole('textbox');
      const buttons = screen.getAllByRole('button');
      const focusableWhenDisabledButtons = buttons.filter(
        (button) => button.getAttribute('data-focusable') != null,
      );
      [input, ...focusableWhenDisabledButtons].forEach((item) => {
        expect(item).not.toHaveAttribute('disabled');
      });

      const [button1, groupedButton1, groupedButton2] = buttons;
      expect(groupedButton2).toHaveAttribute('disabled');

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expectFocusedWhenDisabled(groupedButton1);

      await user.keyboard('[ArrowRight]');
      expectFocusedWhenDisabled(input);

      // loop to the beginning
      await user.keyboard('[ArrowRight]');
      expect(button1).toHaveAttribute('tabindex', '0');

      await user.keyboard('[ArrowLeft]');
      expectFocusedWhenDisabled(input);

      await user.keyboard('[ArrowLeft]');
      expectFocusedWhenDisabled(groupedButton1);
    });

    it('moves the initial tab stop off a disabled, non-focusable first item', async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button disabled focusableWhenDisabled={false} />
          <Toolbar.Button />
          <Toolbar.Button />
        </Toolbar.Root>,
      );

      const [button1, button2, button3] = screen.getAllByRole('button');
      // a natively disabled first item cannot hold the single roving tab stop
      expect(button1).toHaveAttribute('disabled');
      expect(button1).not.toHaveAttribute('tabindex', '0');
      expect(button2).toHaveAttribute('tabindex', '0');

      await user.keyboard('[Tab]');
      expect(button2).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(button3).toHaveFocus();

      // looping back skips the disabled first item
      await user.keyboard('[ArrowRight]');
      expect(button2).toHaveFocus();
    });

    it.each([
      {
        name: 'input',
        control: (disabled: boolean) => (
          <Toolbar.Input defaultValue="" disabled={disabled} focusableWhenDisabled={false} />
        ),
      },
      {
        name: 'non-native button',
        control: (disabled: boolean) => (
          <Toolbar.Button
            render={<div />}
            nativeButton={false}
            disabled={disabled}
            focusableWhenDisabled={false}
          />
        ),
      },
    ])('moves the tab stop off a focused $name that becomes disabled', async ({ control }) => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <React.Fragment>
            <Toolbar.Root>
              {control(disabled)}
              <Toolbar.Button>Save</Toolbar.Button>
            </Toolbar.Root>
            <button>After</button>
          </React.Fragment>
        );
      }

      const { setProps, user } = await render(<App disabled={false} />);
      await user.tab();
      const first = screen.getByRole('toolbar').firstElementChild;
      expect(first).toHaveFocus();

      await setProps({ disabled: true });
      expect(first).toHaveAttribute('aria-disabled', 'true');
      expect(first).toHaveAttribute('tabindex', '-1');
      screen.getByText('After').focus();
      await user.tab({ shift: true });
      expect(screen.getByText('Save')).toHaveFocus();
    });

    it.each([
      { name: 'first', key: '{ArrowLeft}', expected: 'Redo' },
      { name: 'middle', key: '{ArrowLeft}', expected: 'Undo' },
      { name: 'last', key: '{ArrowRight}', expected: 'Undo' },
    ])(
      'navigates from the $name input when it retains focus after being disabled',
      async ({ name, key, expected }) => {
        function App({ disabled }: { disabled: boolean }) {
          const input = <Toolbar.Input disabled={disabled} focusableWhenDisabled={false} />;
          return (
            <Toolbar.Root>
              {name === 'first' && input}
              <Toolbar.Button>Undo</Toolbar.Button>
              {name === 'middle' && input}
              <Toolbar.Button>Redo</Toolbar.Button>
              {name === 'last' && input}
            </Toolbar.Root>
          );
        }

        const { setProps, user } = await render(<App disabled={false} />);
        const input = screen.getByRole('textbox');
        await act(async () => input.focus());
        expect(input).toHaveFocus();
        await setProps({ disabled: true });
        expect(input).toHaveFocus();
        expect(input.tabIndex).toBe(-1);
        await user.keyboard(key);
        expect(screen.getByText(expected)).toHaveFocus();
      },
    );

    it('keeps an enabled item with focusableWhenDisabled={false} navigable', async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button />
          <Toolbar.Button focusableWhenDisabled={false} />
          <Toolbar.Button />
        </Toolbar.Root>,
      );

      const [button1, button2, button3] = screen.getAllByRole('button');
      expect(button2).not.toHaveAttribute('disabled');

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(button2).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(button3).toHaveFocus();
    });

    it('skips a disabled Toolbar.Input with focusableWhenDisabled={false}', async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button />
          <Toolbar.Input defaultValue="" disabled focusableWhenDisabled={false} />
          <Toolbar.Button />
        </Toolbar.Root>,
      );

      const [button1, button2] = screen.getAllByRole('button');
      const input = screen.getByRole('textbox');

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(input).not.toHaveFocus();
      expect(button2).toHaveFocus();
    });
  });
});
