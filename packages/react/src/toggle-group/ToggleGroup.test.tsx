import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import { inertValue } from '@base-ui/utils/inertValue';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle } from '@base-ui/react/toggle';
import { Toolbar } from '@base-ui/react/toolbar';
import { compositeTabStopTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';
import type { Orientation } from '../internals/types';

describe('<ToggleGroup />', () => {
  const { render } = createRenderer();

  describeConformance(<ToggleGroup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

  compositeTabStopTests({
    render,
    group: (items) => <ToggleGroup>{items}</ToggleGroup>,
    item: ({ key, ...props }) => <Toggle key={key} value={key} {...props} />,
  });

  it('settles when the render callback creates only disabled toggles', async () => {
    await render(
      <ToggleGroup
        disabled
        render={(props) => (
          <div {...props}>
            <Toggle value="a">A</Toggle>
            <Toggle value="b">B</Toggle>
          </div>
        )}
      />,
    );

    expect(screen.getByText('A')).toBeDisabled();
    expect(screen.getByText('B')).toBeDisabled();
  });

  it('uses the new item order when the tab stop becomes disabled', async () => {
    function App({ changed }: { changed: boolean }) {
      return (
        <ToggleGroup>
          <Toggle value="a" disabled={changed}>
            A
          </Toggle>
          {changed && <Toggle value="b">B</Toggle>}
          <Toggle value="c">C</Toggle>
        </ToggleGroup>
      );
    }

    const { setProps, user } = await render(<App changed={false} />);
    await user.tab();
    expect(screen.getByText('A')).toHaveFocus();

    await setProps({ changed: true });
    expect(screen.getByText('A')).toBeDisabled();
    expect(screen.getByText('B').tabIndex).toBe(0);
  });

  it.each([
    { name: 'hidden without checkVisibility', wrapper: { hidden: true } },
    { name: 'inert', wrapper: { inert: inertValue(true) } },
  ])('skips a replacement that is $name when a toggle becomes disabled', async ({ wrapper }) => {
    function App({ disabled }: { disabled: boolean }) {
      return (
        <ToggleGroup>
          <Toggle value="a" disabled={disabled}>
            A
          </Toggle>
          <div {...wrapper}>
            <Toggle value="b">B</Toggle>
          </div>
          <Toggle value="c">C</Toggle>
        </ToggleGroup>
      );
    }

    const { setProps, user } = await render(<App disabled={false} />);
    await act(async () => screen.getByText('A').focus());
    expect(screen.getByText('A').tabIndex).toBe(0);
    if ('hidden' in wrapper) {
      Object.defineProperty(screen.getByText('B'), 'checkVisibility', { value: undefined });
    }

    await setProps({ disabled: true });
    expect(screen.getByText('C').tabIndex).toBe(0);
    await user.tab();
    expect(screen.getByText('C')).toHaveFocus();
  });

  it('restores keyboard entry when the only non-inert toggle is re-enabled', async () => {
    function App({ disabled }: { disabled: boolean }) {
      return (
        <React.Fragment>
          <ToggleGroup>
            <Toggle value="a" disabled={disabled}>
              A
            </Toggle>
            <div inert={inertValue(true)}>
              <Toggle value="b">B</Toggle>
            </div>
          </ToggleGroup>
          <button>After</button>
        </React.Fragment>
      );
    }

    const { setProps, user } = await render(<App disabled={false} />);
    await user.tab();
    expect(screen.getByText('A')).toHaveFocus();
    await user.tab();
    expect(screen.getByText('After')).toHaveFocus();
    await setProps({ disabled: true });
    expect(screen.getByText('A')).toBeDisabled();
    await setProps({ disabled: false });
    await user.tab({ shift: true });
    expect(screen.getByText('A')).toHaveFocus();
  });

  it.skipIf(isJSDOM).each([
    { name: 'display: none', style: { display: 'none' } },
    { name: 'visibility: hidden', style: { visibility: 'hidden' } },
  ] as const)(
    'keeps keyboard entry with $name when a toggle is disabled while the group is hidden',
    async ({ style }) => {
      function App({ hidden, disabled }: { hidden: boolean; disabled: boolean }) {
        return (
          <div data-testid="host" style={hidden ? style : undefined}>
            <ToggleGroup>
              <Toggle value="a" style={style}>
                A
              </Toggle>
              <Toggle value="b">B</Toggle>
              <Toggle value="c" disabled={disabled}>
                C
              </Toggle>
            </ToggleGroup>
          </div>
        );
      }

      const { setProps, user } = await render(<App hidden={false} disabled={false} />);
      expect(screen.getByText('B').tabIndex).toBe(0);
      await setProps({ hidden: true, disabled: false });
      expect(screen.getByTestId('host')).toHaveStyle(style);
      await setProps({ hidden: true, disabled: true });
      await setProps({ hidden: false, disabled: true });
      await user.tab();
      expect(screen.getByText('B')).toHaveFocus();
    },
  );

  it('renders a `group`', async () => {
    await render(<ToggleGroup aria-label="My Toggle Group" />);

    expect(screen.queryByRole('group', { name: 'My Toggle Group' })).not.toBe(null);
  });

  describe('uncontrolled', () => {
    it('pressed state', async ({ skip }) => {
      if (isJSDOM) {
        skip();
      }

      const { user } = await render(
        <ToggleGroup>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.pointer({ keys: '[MouseLeft]', target: button1 });

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button1).toHaveAttribute('data-pressed');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.pointer({ keys: '[MouseLeft]', target: button2 });

      expect(button2).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('data-pressed');
      expect(button1).toHaveAttribute('aria-pressed', 'false');
    });

    it('prop: defaultValue', async () => {
      const { user } = await render(
        <ToggleGroup defaultValue={['two']}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button2).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('data-pressed');
      expect(button1).toHaveAttribute('aria-pressed', 'false');

      await user.pointer({ keys: '[MouseLeft]', target: button1 });

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button1).toHaveAttribute('data-pressed');
      expect(button2).toHaveAttribute('aria-pressed', 'false');
    });

    it('when Toggles omit value', async () => {
      const { user } = await render(
        <ToggleGroup>
          <Toggle />
          <Toggle value="" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button2).toHaveAttribute('aria-pressed', 'false');
      expect(button1).toHaveAttribute('aria-pressed', 'false');

      await user.click(button1);
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.click(button2);
      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');
    });

    it('should warn if Toggle value is not set and ToggleGroup value is defined', async () => {
      vi.spyOn(console, 'error')
        .mockName('console.error')
        .mockImplementation(() => {});

      await render(
        <ToggleGroup defaultValue={['one']}>
          <Toggle />
          <Toggle />
        </ToggleGroup>,
      );

      expect(console.error).toHaveBeenCalledExactlyOnceWith(
        'Base UI: A `<Toggle>` component rendered in a `<ToggleGroup>` has no explicit `value` prop. This will cause issues between the Toggle Group and Toggle values. Provide the `<Toggle>` with a `value` prop matching the `<ToggleGroup>` values prop type.',
      );
    });
  });

  describe('controlled', () => {
    it('pressed state', async () => {
      const { setProps } = await render(
        <ToggleGroup value={['two']}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('data-pressed');

      await setProps({ value: ['one'] });

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button1).toHaveAttribute('data-pressed');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await setProps({ value: ['two'] });

      expect(button2).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('data-pressed');
      expect(button1).toHaveAttribute('aria-pressed', 'false');
    });

    it('prop: value', async () => {
      const { setProps } = await render(
        <ToggleGroup value={['two']}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button2).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('data-pressed');
      expect(button1).toHaveAttribute('aria-pressed', 'false');

      await setProps({ value: ['one'] });

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button1).toHaveAttribute('data-pressed');
      expect(button2).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('prop: disabled', () => {
    it('can disable the whole group', async () => {
      await render(
        <ToggleGroup disabled>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-disabled', 'true');
      expect(button1).toHaveAttribute('data-disabled');
      expect(button2).toHaveAttribute('aria-disabled', 'true');
      expect(button2).toHaveAttribute('data-disabled');
    });

    it('can disable individual items', async () => {
      await render(
        <ToggleGroup>
          <Toggle value="one" />
          <Toggle value="two" disabled />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-disabled', 'false');
      expect(button1).not.toHaveAttribute('data-disabled');
      expect(button2).toHaveAttribute('aria-disabled', 'true');
      expect(button2).toHaveAttribute('data-disabled');
    });
  });

  describe('prop: orientation', () => {
    it('vertical', async () => {
      await render(
        <ToggleGroup orientation="vertical">
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const group = screen.queryByRole('group');
      expect(group).toHaveAttribute('data-orientation', 'vertical');
    });

    it('does not render aria-orientation on role="group"', async () => {
      await render(
        <ToggleGroup orientation="horizontal">
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const group = screen.queryByRole('group');
      expect(group).not.toHaveAttribute('aria-orientation');
    });
  });

  describe('prop: multiple', () => {
    it('sets data-multiple only when true', async () => {
      const { setProps } = await render(
        <ToggleGroup>
          <Toggle value="one" />
        </ToggleGroup>,
      );

      const group = screen.getByRole('group');
      expect(group).not.toHaveAttribute('data-multiple');

      await setProps({ multiple: true });
      expect(group).toHaveAttribute('data-multiple');

      await setProps({ multiple: false });
      expect(group).not.toHaveAttribute('data-multiple');
    });

    it('multiple items can be pressed when true', async () => {
      const { user } = await render(
        <ToggleGroup multiple defaultValue={['one']}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.pointer({ keys: '[MouseLeft]', target: button2 });

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'true');
    });

    it('only one item can be pressed when false', async () => {
      const { user } = await render(
        <ToggleGroup defaultValue={['one']}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.pointer({ keys: '[MouseLeft]', target: button2 });

      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');
    });

    it('when Toggles omit value', async () => {
      const { user } = await render(
        <ToggleGroup multiple>
          <Toggle value="" />
          <Toggle />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(button2).toHaveAttribute('aria-pressed', 'false');
      expect(button1).toHaveAttribute('aria-pressed', 'false');

      await user.click(button1);
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.click(button2);
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'true');

      await user.click(button1);
      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe.skipIf(isJSDOM)('prop: multiple transitions', () => {
    it.each([
      ['standalone', false],
      ['nested in Toolbar.Group', true],
    ] as const)('preserves selection and roving focus when %s', async (_label, inToolbar) => {
      function TestToggleGroup({ multiple }: { multiple: boolean }) {
        const group = (
          <ToggleGroup data-testid="toggle-group" defaultValue={['one']} multiple={multiple}>
            <Toggle value="one">One</Toggle>
            <Toggle value="two">Two</Toggle>
          </ToggleGroup>
        );

        return inToolbar ? (
          <Toolbar.Root>
            <Toolbar.Group>{group}</Toolbar.Group>
          </Toolbar.Root>
        ) : (
          group
        );
      }

      const { user, setProps } = await render(<TestToggleGroup multiple={false} />);
      const group = screen.getByTestId('toggle-group');
      const [button1, button2] = screen.getAllByRole('button');

      expect(group).not.toHaveAttribute('data-multiple');
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await user.keyboard('[Tab][ArrowRight]');
      expect(button2).toHaveFocus();

      await user.click(button2);
      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');

      await setProps({ multiple: true });
      expect(group).toHaveAttribute('data-multiple');

      await user.click(button1);
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'true');

      await user.click(button2);
      expect(button1).toHaveAttribute('aria-pressed', 'true');
      expect(button2).toHaveAttribute('aria-pressed', 'false');

      await setProps({ multiple: false });
      expect(group).not.toHaveAttribute('data-multiple');

      await user.click(button2);
      expect(button1).toHaveAttribute('aria-pressed', 'false');
      expect(button2).toHaveAttribute('aria-pressed', 'true');

      await user.keyboard('[ArrowLeft]');
      expect(button1).toHaveFocus();
    });
  });

  describe.skipIf(isJSDOM)('keyboard interactions', () => {
    const arrowKeyCases: Array<{
      direction: TextDirection;
      orientation: Orientation;
      nextKey: string;
      prevKey: string;
      ignoredNextKey: string;
      ignoredPrevKey: string;
    }> = [
      {
        direction: 'ltr',
        orientation: 'horizontal',
        nextKey: 'ArrowRight',
        prevKey: 'ArrowLeft',
        ignoredNextKey: 'ArrowDown',
        ignoredPrevKey: 'ArrowUp',
      },
      {
        direction: 'ltr',
        orientation: 'vertical',
        nextKey: 'ArrowDown',
        prevKey: 'ArrowUp',
        ignoredNextKey: 'ArrowRight',
        ignoredPrevKey: 'ArrowLeft',
      },
      {
        direction: 'rtl',
        orientation: 'horizontal',
        nextKey: 'ArrowLeft',
        prevKey: 'ArrowRight',
        ignoredNextKey: 'ArrowDown',
        ignoredPrevKey: 'ArrowUp',
      },
      {
        direction: 'rtl',
        orientation: 'vertical',
        nextKey: 'ArrowDown',
        prevKey: 'ArrowUp',
        ignoredNextKey: 'ArrowLeft',
        ignoredPrevKey: 'ArrowRight',
      },
    ];

    it.each(arrowKeyCases)(
      '$direction, orientation: $orientation moves focus with arrow keys',
      async ({ direction, orientation, nextKey, prevKey, ignoredNextKey, ignoredPrevKey }) => {
        const { user } = await render(
          <DirectionProvider direction={direction}>
            <ToggleGroup orientation={orientation}>
              <Toggle value="one" />
              <Toggle value="two" />
              <Toggle value="three" />
            </ToggleGroup>
          </DirectionProvider>,
        );

        const [button1, button2, button3] = screen.getAllByRole('button');

        await user.keyboard('[Tab]');

        expect(button1).toHaveAttribute('tabindex', '0');
        expect(button1).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);

        expect(button2).toHaveAttribute('tabindex', '0');
        expect(button2).toHaveFocus();

        await user.keyboard(`[${nextKey}]`);

        expect(button3).toHaveAttribute('tabindex', '0');
        expect(button3).toHaveFocus();

        // loop to the beginning
        await user.keyboard(`[${nextKey}]`);

        expect(button1).toHaveAttribute('tabindex', '0');
        expect(button1).toHaveFocus();

        await user.keyboard(`[${prevKey}]`);

        expect(button3).toHaveAttribute('tabindex', '0');
        expect(button3).toHaveFocus();

        await user.keyboard(`[${prevKey}]`);

        expect(button2).toHaveAttribute('tabindex', '0');
        expect(button2).toHaveFocus();

        // keys from the other axis should not move focus
        await user.keyboard(`[${ignoredNextKey}]`);

        expect(button2).toHaveAttribute('tabindex', '0');
        expect(button2).toHaveFocus();

        await user.keyboard(`[${ignoredPrevKey}]`);

        expect(button2).toHaveAttribute('tabindex', '0');
        expect(button2).toHaveFocus();
      },
    );

    it('Home key moves focus to the first item', async () => {
      const { user } = await render(
        <ToggleGroup>
          <Toggle value="one" />
          <Toggle value="two" />
          <Toggle value="three" />
        </ToggleGroup>,
      );

      const [button1, button2, button3] = screen.getAllByRole('button');

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight][ArrowRight]');
      expect(button3).toHaveFocus();

      await user.keyboard('[Home]');
      expect(button1).toHaveAttribute('tabindex', '0');
      expect(button1).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      expect(button2).toHaveFocus();

      await user.keyboard('[Home]');
      expect(button1).toHaveAttribute('tabindex', '0');
      expect(button1).toHaveFocus();
    });

    it('End key moves focus to the last item', async () => {
      const { user } = await render(
        <ToggleGroup>
          <Toggle value="one" />
          <Toggle value="two" />
          <Toggle value="three" />
        </ToggleGroup>,
      );

      const [button1, button2, button3] = screen.getAllByRole('button');

      await user.keyboard('[Tab]');
      expect(button1).toHaveFocus();

      await user.keyboard('[End]');
      expect(button3).toHaveAttribute('tabindex', '0');
      expect(button3).toHaveFocus();

      await user.keyboard('[ArrowLeft]');
      expect(button2).toHaveFocus();

      await user.keyboard('[End]');
      expect(button3).toHaveAttribute('tabindex', '0');
      expect(button3).toHaveFocus();
    });

    it.each([{ key: 'Enter' }, { key: 'Space' }])(
      'key: $key toggles the pressed state',
      async ({ key }) => {
        const { user } = await render(
          <ToggleGroup>
            <Toggle value="one" />
            <Toggle value="two" />
          </ToggleGroup>,
        );

        const [button1] = screen.getAllByRole('button');

        expect(button1).toHaveAttribute('aria-pressed', 'false');

        await act(async () => {
          button1.focus();
        });

        await user.keyboard(`[${key}]`);

        expect(button1).toHaveAttribute('aria-pressed', 'true');

        await user.keyboard(`[${key}]`);

        expect(button1).toHaveAttribute('aria-pressed', 'false');
      },
    );
  });

  describe('prop: onValueChange', () => {
    it('fires when an Item is clicked', async () => {
      const onValueChange = vi.fn();

      const { user } = await render(
        <ToggleGroup onValueChange={onValueChange}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1, button2] = screen.getAllByRole('button');

      expect(onValueChange.mock.calls.length).toBe(0);

      await user.pointer({ keys: '[MouseLeft]', target: button1 });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(onValueChange.mock.calls[0][0]).toEqual(['one']);

      await user.pointer({ keys: '[MouseLeft]', target: button2 });

      expect(onValueChange.mock.calls.length).toBe(2);
      expect(onValueChange.mock.calls[1][0]).toEqual(['two']);
    });

    it('does not change the value when the event is canceled', async () => {
      const onValueChange = vi.fn((_value, eventDetails) => {
        eventDetails.cancel();
      });

      const { user } = await render(
        <ToggleGroup onValueChange={onValueChange}>
          <Toggle value="one" />
          <Toggle value="two" />
        </ToggleGroup>,
      );

      const [button1] = screen.getAllByRole('button');

      await user.pointer({ keys: '[MouseLeft]', target: button1 });

      expect(onValueChange.mock.calls.length).toBe(1);
      expect(button1).toHaveAttribute('aria-pressed', 'false');
    });

    it.skipIf(isJSDOM).each([{ key: 'Enter' }, { key: 'Space' }])(
      'fires when the $key is pressed',
      async ({ key }) => {
        const onValueChange = vi.fn();

        const { user } = await render(
          <ToggleGroup onValueChange={onValueChange}>
            <Toggle value="one" />
            <Toggle value="two" />
          </ToggleGroup>,
        );

        const [button1, button2] = screen.getAllByRole('button');

        expect(onValueChange.mock.calls.length).toBe(0);

        await act(async () => {
          button1.focus();
        });

        await user.keyboard(`[${key}]`);

        expect(onValueChange.mock.calls.length).toBe(1);
        expect(onValueChange.mock.calls[0][0]).toEqual(['one']);

        await act(async () => {
          button2.focus();
        });

        await user.keyboard(`[${key}]`);

        expect(onValueChange.mock.calls.length).toBe(2);
        expect(onValueChange.mock.calls[1][0]).toEqual(['two']);
      },
    );
  });
});
