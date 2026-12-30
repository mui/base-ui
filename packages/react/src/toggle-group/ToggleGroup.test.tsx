import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle } from '@base-ui/react/toggle';
import { Popover } from '@base-ui/react/popover';
import { Toolbar } from '@base-ui/react/toolbar';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import type { Orientation } from '../internals/types';

describe('<ToggleGroup />', () => {
  const { render } = createRenderer();

  describeConformance(<ToggleGroup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render,
  }));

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

  describe('tab stop', () => {
    it.each([
      { name: 'disabled', props: { disabled: true } },
      { name: 'hidden', props: { hidden: true } },
      { name: 'hidden with styles', props: { style: { display: 'none' } } },
    ])('moves off a toggle that becomes $name', async ({ props }) => {
      function App({ first }: { first?: Toggle.Props<string> }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" {...first} />
            <Toggle value="two" data-testid="two" />
          </ToggleGroup>
        );
      }

      // Strict Mode runs the mount effects twice, which can hide a missing first sync.
      const { setProps, user } = await render(<App />, { strict: false });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ first: props });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByTestId('two')).toHaveFocus();
    });

    it('moves off a toggle that becomes disabled as a preceding toggle is removed', async () => {
      function App({ changed }: { changed: boolean }) {
        return (
          <ToggleGroup>
            {!changed && <Toggle value="one" data-testid="one" />}
            <Toggle value="two" data-testid="two" disabled={changed} />
            <Toggle value="three" data-testid="three" />
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App changed={false} />);
      await act(async () => screen.getByTestId('two').focus());
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ changed: true });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('three')).toHaveAttribute('tabindex', '0');
    });

    it('moves to a toggle added before one that becomes disabled as another is removed', async () => {
      function App({ changed }: { changed: boolean }) {
        return (
          <ToggleGroup>
            {changed && <Toggle key="three" value="three" data-testid="three" />}
            <Toggle key="one" value="one" data-testid="one" disabled={changed} />
            {!changed && <Toggle key="two" value="two" data-testid="two" />}
          </ToggleGroup>
        );
      }

      // Strict Mode runs the effects of the added toggle twice, which hides the stale index.
      const { setProps } = await render(<App changed={false} />, { strict: false });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ changed: true });
      expect(screen.getByTestId('three')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '-1');
    });

    it('moves to an added toggle as the one that gave up the tab stop is removed', async () => {
      function App({ step }: { step: number }) {
        return (
          <ToggleGroup>
            {step === 2 && <Toggle key="three" value="three" data-testid="three" />}
            <Toggle key="one" value="one" data-testid="one" disabled={step === 2} />
            {step < 2 && <Toggle key="two" value="two" data-testid="two" disabled={step === 1} />}
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App step={0} />, { strict: false });
      await act(async () => screen.getByTestId('two').focus());
      await act(async () => screen.getByTestId('two').blur());

      await setProps({ step: 1 });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ step: 2 });
      expect(screen.getByTestId('three')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '-1');
    });

    it.each([
      { name: 'has `display: contents`', props: { display: 'contents' } },
      { name: 'has an inline callback ref', props: { inlineRef: true } },
    ])('moves off a toggle hidden with styles when the group $name', async ({ props }) => {
      const { display, inlineRef } = props;
      function App({ hidden }: { hidden: boolean }) {
        return (
          <ToggleGroup style={{ display }} ref={inlineRef ? () => {} : undefined}>
            <Toggle
              value="one"
              data-testid="one"
              style={{ display: hidden ? 'none' : undefined }}
            />
            <Toggle value="two" data-testid="two" />
          </ToggleGroup>
        );
      }

      const { setProps, user } = await render(<App hidden={false} />);
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ hidden: true });
      await user.tab();
      expect(screen.getByTestId('two')).toHaveFocus();
    });

    it('moves to a toggle added as the only enabled toggle becomes disabled', async () => {
      function App({ changed }: { changed: boolean }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" disabled />
            <Toggle value="two" data-testid="two" disabled={changed} />
            {changed && <Toggle value="three" data-testid="three" />}
          </ToggleGroup>
        );
      }

      const { setProps, user } = await render(<App changed={false} />);
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ changed: true });
      await user.tab();
      expect(screen.getByTestId('three')).toHaveFocus();
    });

    it.each([
      { name: 'returns to a toggle that is enabled again', focusFallback: false, expected: 'two' },
      {
        name: 'stays on a toggle focused before the previous one is enabled again',
        focusFallback: true,
        expected: 'one',
      },
    ])('$name', async ({ focusFallback, expected }) => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" />
            <Toggle value="two" data-testid="two" disabled={disabled} />
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App disabled={false} />);
      await act(async () => screen.getByTestId('two').focus());
      await act(async () => screen.getByTestId('two').blur());

      await setProps({ disabled: true });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      if (focusFallback) {
        await act(async () => screen.getByTestId('one').focus());
        await act(async () => screen.getByTestId('one').blur());
      }

      await setProps({ disabled: false });
      expect(screen.getByTestId(expected)).toHaveAttribute('tabindex', '0');
    });

    it('moves to a toggle enabled on its own when no other toggle can take focus', async () => {
      const setters: Record<string, (disabled: boolean) => void> = {};
      function OwnToggle({ defaultDisabled = false, ...props }) {
        const [disabled, setDisabled] = React.useState(defaultDisabled);
        setters[props.value] = setDisabled;
        return <Toggle data-testid={props.value} disabled={disabled} {...props} />;
      }

      const { user } = await render(
        <ToggleGroup>
          <OwnToggle value="one" />
          <OwnToggle value="two" style={{ display: 'none' }} />
          <OwnToggle value="three" defaultDisabled />
        </ToggleGroup>,
      );
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await act(async () => setters.one(true));
      await act(async () => setters.three(false));
      expect(screen.getByTestId('three')).toHaveAttribute('tabindex', '0');

      await user.tab();
      expect(screen.getByTestId('three')).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'moves to a toggle enabled on its own while the first one is in a hidden wrapper',
      async () => {
        let enable = () => {};
        function OwnToggle() {
          const [disabled, setDisabled] = React.useState(true);
          enable = () => setDisabled(false);
          return <Toggle value="two" data-testid="two" disabled={disabled} />;
        }

        const { user } = await render(
          <ToggleGroup>
            <div hidden>
              <Toggle value="one" data-testid="one" />
            </div>
            <OwnToggle />
          </ToggleGroup>,
        );
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

        await act(async () => enable());
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      },
    );

    it.skipIf(isJSDOM)(
      'moves to a toggle enabled on its own while an ancestor has `visibility: hidden`',
      async () => {
        let enable = () => {};
        function OwnToggle() {
          const [disabled, setDisabled] = React.useState(true);
          enable = () => setDisabled(false);
          return <Toggle value="two" data-testid="two" disabled={disabled} />;
        }

        const { user } = await render(
          <div data-testid="ancestor" style={{ visibility: 'hidden' }}>
            <ToggleGroup>
              <Toggle value="one" data-testid="one" disabled />
              <OwnToggle />
            </ToggleGroup>
          </div>,
        );
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

        await act(async () => enable());
        // Set directly so that the toggles don't render when they are shown.
        screen.getByTestId('ancestor').style.visibility = '';
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      },
    );

    describe('when the group suspends and is shown again', () => {
      const pending = new Promise(() => {});
      function Suspender({ suspended }: { suspended?: boolean }) {
        if (suspended) {
          throw pending;
        }
        return null;
      }

      function App(props: { suspended?: boolean; children: React.ReactNode }) {
        return (
          <React.Suspense fallback={<div data-testid="fallback" />}>
            <Suspender suspended={props.suspended} />
            {props.children}
          </React.Suspense>
        );
      }

      function createGroup(disabledOne: boolean, disabledTwo: boolean) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" disabled={disabledOne} />
            <Toggle value="two" data-testid="two" disabled={disabledTwo} />
          </ToggleGroup>
        );
      }

      it('moves off a toggle that becomes disabled', async () => {
        const { setProps } = await render(<App>{createGroup(false, false)}</App>);
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

        await setProps({ suspended: true });
        expect(screen.getByTestId('fallback')).toBeInTheDocument();

        await setProps({ suspended: false, children: createGroup(true, false) });
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
      });

      it('returns to a toggle that is enabled again', async () => {
        const { setProps } = await render(<App>{createGroup(false, false)}</App>);
        const group = createGroup(true, false);
        await setProps({ children: group });
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

        await setProps({ suspended: true, children: group });
        expect(screen.getByTestId('fallback')).toBeInTheDocument();

        await setProps({ suspended: false, children: group });
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

        await setProps({ children: createGroup(false, false) });
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');
      });

      it('moves to a toggle enabled on its own', async () => {
        let enable = () => {};
        function OwnToggle() {
          const [disabled, setDisabled] = React.useState(true);
          enable = () => setDisabled(false);
          return <Toggle value="two" data-testid="two" disabled={disabled} />;
        }

        const group = (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" disabled />
            <OwnToggle />
          </ToggleGroup>
        );
        const { setProps, user } = await render(<App>{group}</App>, { strict: false });
        await setProps({ suspended: true, children: group });
        expect(screen.getByTestId('fallback')).toBeInTheDocument();
        await setProps({ suspended: false, children: group });

        await act(async () => enable());
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM)(
      'returns to a toggle disabled and enabled again while an ancestor hides the group',
      async () => {
        function App({ hidden, disabled }: { hidden: boolean; disabled: boolean }) {
          return (
            <div hidden={hidden}>
              <ToggleGroup>
                <Toggle value="one" data-testid="one" />
                <Toggle value="two" data-testid="two" disabled={disabled} />
              </ToggleGroup>
            </div>
          );
        }

        const { setProps } = await render(<App hidden={false} disabled={false} />);
        await act(async () => screen.getByTestId('two').focus());
        await act(async () => screen.getByTestId('two').blur());

        await setProps({ hidden: true, disabled: true });
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

        await setProps({ hidden: false, disabled: false });
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
      },
    );

    describe.skipIf(isJSDOM)('while a kept-mounted popup is closed', () => {
      const setters: Record<string, (disabled: boolean) => void> = {};
      function OwnToggle({ value, defaultDisabled }: { value: string; defaultDisabled: boolean }) {
        const [disabled, setDisabled] = React.useState(defaultDisabled);
        setters[value] = setDisabled;
        return <Toggle value={value} data-testid={value} disabled={disabled} />;
      }

      // Opening the popup doesn't render the toggles, as the group's element stays the same.
      function renderPopover(group: React.ReactElement) {
        return render(
          <Popover.Root>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal keepMounted>
              <Popover.Positioner>
                <Popover.Popup initialFocus={false}>
                  <button>before</button>
                  {group}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>,
        );
      }

      it('moves to a toggle that becomes enabled', async () => {
        const { user } = await renderPopover(
          <ToggleGroup>
            <OwnToggle value="one" defaultDisabled />
            <OwnToggle value="two" defaultDisabled />
          </ToggleGroup>,
        );
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

        await act(async () => setters.two(false));
        await user.click(screen.getByText('Open'));
        await act(async () => screen.getByText('before').focus());
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      });

      it.each([
        { name: 'display: none', style: { display: 'none' } },
        { name: 'visibility: hidden', style: { visibility: 'hidden' } },
      ] as const)('skips a toggle with `$name` on mount', async ({ style }) => {
        const { user } = await renderPopover(
          <ToggleGroup>
            <Toggle value="one" data-testid="one" style={style} />
            <Toggle value="two" data-testid="two" />
          </ToggleGroup>,
        );

        await user.click(screen.getByText('Open'));
        await act(async () => screen.getByText('before').focus());
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      });

      it('moves to a toggle that is added', async () => {
        let add = () => {};
        function AddedLater() {
          const [added, setAdded] = React.useState(false);
          add = () => setAdded(true);
          return added && <Toggle value="two" data-testid="two" />;
        }

        const { user } = await renderPopover(
          <ToggleGroup>
            <Toggle value="one" data-testid="one" disabled />
            <AddedLater />
          </ToggleGroup>,
        );

        await act(async () => add());
        await user.click(screen.getByText('Open'));
        await act(async () => screen.getByText('before').focus());
        await user.tab();
        expect(screen.getByTestId('two')).toHaveFocus();
      });

      it('returns to a toggle that is enabled again', async () => {
        const { user } = await renderPopover(
          <ToggleGroup>
            <OwnToggle value="one" defaultDisabled={false} />
            <OwnToggle value="two" defaultDisabled={false} />
          </ToggleGroup>,
        );

        await act(async () => setters.one(true));
        expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

        await act(async () => setters.one(false));
        await user.click(screen.getByText('Open'));
        expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');
      });
    });

    it.skipIf(isJSDOM)('skips a toggle with `visibility: hidden` in a hidden group', async () => {
      function App({ hidden }: { hidden: boolean }) {
        return (
          <ToggleGroup hidden={hidden}>
            <Toggle value="one" data-testid="one" style={{ visibility: 'hidden' }} />
            <Toggle value="two" data-testid="two" />
          </ToggleGroup>
        );
      }

      // Strict Mode runs the mount effects twice, which forgets that the first toggle was skipped.
      const { setProps } = await render(<App hidden={false} />, { strict: false });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ hidden: true });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
    });

    it('moves off a focused toggle that becomes disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" />
            <Toggle value="two" data-testid="two" disabled={disabled} />
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App disabled={false} />);
      await act(async () => screen.getByTestId('two').focus());
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ disabled: true });
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '-1');
    });

    it('stays on a focused non-native toggle that becomes disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" />
            <Toggle
              value="two"
              data-testid="two"
              nativeButton={false}
              render={<span />}
              disabled={disabled}
            />
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App disabled={false} />);
      await act(async () => screen.getByTestId('two').focus());
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ disabled: true });
      expect(screen.getByTestId('two')).toHaveFocus();
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
    });

    it('moves to the first toggle that becomes enabled in a disabled group', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <ToggleGroup>
            <Toggle value="one" data-testid="one" disabled />
            <Toggle value="two" data-testid="two" disabled={disabled} />
          </ToggleGroup>
        );
      }

      const { setProps, user } = await render(<App disabled />);
      expect(screen.getByTestId('one')).toHaveAttribute('tabindex', '0');

      await setProps({ disabled: false });
      await user.tab();
      expect(screen.getByTestId('two')).toHaveFocus();
    });

    // JSDOM can't tell that an ancestor hides the item.
    it.skipIf(isJSDOM)('is kept when the group re-renders while an ancestor hides it', async () => {
      function App({ hidden }: { hidden: boolean }) {
        return (
          <div hidden={hidden}>
            <ToggleGroup>
              <Toggle value="one" data-testid="one" />
              <Toggle value="two" data-testid="two" />
            </ToggleGroup>
          </div>
        );
      }

      const { setProps } = await render(<App hidden={false} />);
      await act(async () => screen.getByTestId('two').focus());
      await act(async () => screen.getByTestId('two').blur());
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');

      await setProps({ hidden: true });
      expect(screen.getByTestId('two')).toHaveAttribute('tabindex', '0');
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
