import * as React from 'react';
import { expect, describe, it } from 'vitest';
import { Tabs } from '@base-ui/react/tabs';
import { Toolbar } from '@base-ui/react/toolbar';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { act, screen } from '@mui/internal-test-utils';
import { compositeTabStopTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';
import type { Orientation } from '../../internals/types';
import { useToolbarRootContext } from './ToolbarRootContext';

describe('<Toolbar.Root />', () => {
  const { render } = createRenderer();

  compositeTabStopTests({
    render,
    group: (children, style) => <Toolbar.Root style={style}>{children}</Toolbar.Root>,
    item: (_id, props) => <Toolbar.Button focusableWhenDisabled={false} {...props} />,
  });

  describeConformance(<Toolbar.Root />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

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

  describe('tab stop', () => {
    it.each([
      { name: 'disabled', props: { disabled: true } },
      { name: 'hidden', props: { hidden: true } },
    ])(
      'uses current disabled states when Undo becomes $name and Redo becomes enabled',
      async ({ props }) => {
        function App({ swapped }: { swapped: boolean }) {
          return (
            <React.Fragment>
              <Toolbar.Root>
                <Toolbar.Button focusableWhenDisabled={false} {...(swapped && props)}>
                  Undo
                </Toolbar.Button>
                <Toolbar.Button disabled={!swapped} focusableWhenDisabled={false}>
                  Redo
                </Toolbar.Button>
                <Toolbar.Button>Save</Toolbar.Button>
              </Toolbar.Root>
              <button>After</button>
            </React.Fragment>
          );
        }
        const { user, setProps } = await render(<App swapped={false} />);
        await user.tab();
        expect(screen.getByText('Undo')).toHaveFocus();
        await user.tab();
        expect(screen.getByText('After')).toHaveFocus();
        await setProps({ swapped: true });
        await user.tab({ shift: true });
        expect(screen.getByText('Redo')).toHaveFocus();
      },
    );

    it('moves off a focusable disabled button when its fieldset becomes disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <Toolbar.Root>
            <fieldset disabled={disabled}>
              <Toolbar.Button disabled>Undo</Toolbar.Button>
            </fieldset>
            <Toolbar.Button disabled focusableWhenDisabled={false}>
              Redo
            </Toolbar.Button>
            <Toolbar.Button>Save</Toolbar.Button>
          </Toolbar.Root>
        );
      }
      const { user, setProps } = await render(<App disabled={false} />);
      expect(screen.getByText('Undo').tabIndex).toBe(0);
      await setProps({ disabled: true });
      await user.tab();
      expect(screen.getByText('Save')).toHaveFocus();
    });

    it.each([
      { name: 'disabled', props: { disabled: true, focusableWhenDisabled: false } },
      { name: 'hidden', props: { hidden: true } },
    ])('moves off an item that becomes $name', async ({ props }) => {
      function App({ first }: { first?: Toolbar.Button.Props }) {
        return (
          <Toolbar.Root>
            <Toolbar.Button data-testid="one" {...first} />
            <Toolbar.Button data-testid="two" />
          </Toolbar.Root>
        );
      }

      const { setProps, user } = await render(<App />);
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ first: props });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByTestId('two')).toHaveFocus();
    });

    it('moves off a focused input that becomes disabled and is not focusable when disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <React.Fragment>
            <Toolbar.Root>
              <Toolbar.Input data-testid="one" disabled={disabled} focusableWhenDisabled={false} />
              <Toolbar.Button data-testid="two" />
            </Toolbar.Root>
            <button data-testid="after" />
          </React.Fragment>
        );
      }

      const { setProps, user } = await render(<App disabled={false} />);
      await user.tab();
      expect(screen.getByTestId('one')).toHaveFocus();

      await setProps({ disabled: true });
      await act(async () => screen.getByTestId('after').focus());
      await user.tab({ shift: true });
      expect(screen.getByTestId('two')).toHaveFocus();
    });

    it.skipIf(isJSDOM).each([
      { name: 'display: none', style: { display: 'none' } },
      { name: 'visibility: hidden', style: { visibility: 'hidden' } },
    ] as const)(
      'does not move to an item with `$name` when rendered in a hidden tab panel',
      async ({ style }) => {
        function App({ label }: { label: string }) {
          return (
            <Tabs.Root defaultValue={0}>
              <Tabs.List>
                <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
                <Tabs.Tab value={1}>Tab 1</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value={0} keepMounted tabIndex={-1}>
                <Toolbar.Root aria-label={label}>
                  <Toolbar.Button data-testid="one" style={style} />
                  <Toolbar.Button data-testid="two" />
                </Toolbar.Root>
              </Tabs.Panel>
            </Tabs.Root>
          );
        }

        const { setProps, user } = await render(<App label="a" />);
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

        await user.click(screen.getByText('Tab 1'));
        await setProps({ label: 'b' });
        await user.click(screen.getByText('Tab 0'));
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      },
    );

    it('stays on its item when another is added before hidden and disabled ones', async () => {
      function App({ added }: { added: boolean }) {
        return (
          <Toolbar.Root>
            {added && <Toolbar.Button key="zero" data-testid="zero" />}
            <Toolbar.Button key="one" hidden />
            <Toolbar.Button key="two" data-testid="two" />
            <Toolbar.Button key="three" disabled focusableWhenDisabled={false} />
          </Toolbar.Root>
        );
      }

      const { setProps } = await render(<App added={false} />);
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ added: true });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('zero')).toHaveAttribute('tabindex', '-1');
    });

    it('keeps the fallback tab stop when another item is re-enabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <Toolbar.Root>
            <Toolbar.Button data-testid="one" disabled={disabled} focusableWhenDisabled={false} />
            <Toolbar.Button data-testid="two" />
          </Toolbar.Root>
        );
      }

      const { setProps } = await render(<App disabled={false} />);
      await setProps({ disabled: true });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ disabled: false });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
    });

    it('stays on its item when another is added while the first one is hidden', async () => {
      function App({ added }: { added: boolean }) {
        return (
          <Toolbar.Root>
            <Toolbar.Button data-testid="one" hidden />
            {added && <Toolbar.Button data-testid="added" />}
            <Toolbar.Button data-testid="two" />
          </Toolbar.Root>
        );
      }

      const { setProps } = await render(<App added={false} />);
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ added: true });
      expect(screen.getByTestId('added')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
    });

    it.skipIf(isJSDOM)('moves to an item enabled in a hidden tab panel', async () => {
      let enable = () => {};
      function EnabledLater() {
        const [disabled, setDisabled] = React.useState(true);
        enable = () => setDisabled(false);
        return (
          <Toolbar.Button data-testid="two" disabled={disabled} focusableWhenDisabled={false} />
        );
      }

      const { user } = await render(
        <Tabs.Root defaultValue={0}>
          <Tabs.List>
            <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
            <Tabs.Tab value={1}>Tab 1</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value={1} keepMounted>
            <Toolbar.Root>
              <Toolbar.Button data-testid="one" disabled focusableWhenDisabled={false} />
              <EnabledLater />
            </Toolbar.Root>
          </Tabs.Panel>
        </Tabs.Root>,
      );

      await act(async () => enable());
      await user.click(screen.getByText('Tab 1'));
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
    });

    it('stays on an item that becomes disabled but is focusable when disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <Toolbar.Root>
            <Toolbar.Button data-testid="one" disabled={disabled} />
            <Toolbar.Button data-testid="two" />
          </Toolbar.Root>
        );
      }

      const { setProps, user } = await render(<App disabled={false} />);
      await setProps({ disabled: true });

      await user.tab();
      expect(screen.getByTestId('one')).toHaveFocus();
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
