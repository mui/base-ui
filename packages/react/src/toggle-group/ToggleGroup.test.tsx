import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import { platform } from '@base-ui/utils/platform';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import type { TextDirection } from '@base-ui/react/direction-provider';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toggle } from '@base-ui/react/toggle';
import { Popover } from '@base-ui/react/popover';
import { Toolbar } from '@base-ui/react/toolbar';
import { compositeTabStopTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';
import type { Orientation } from '../internals/types';

describe('<ToggleGroup />', () => {
  const { render } = createRenderer();

  compositeTabStopTests({
    render,
    group: (children, style) => <ToggleGroup style={style}>{children}</ToggleGroup>,
    item: (id, props) => <Toggle value={id} {...props} />,
  });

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
    it('keeps the same toggle when a disabled sibling is inserted while hidden', async () => {
      function App({ hidden, insert }: { hidden: boolean; insert: boolean }) {
        return (
          <div hidden={hidden}>
            <ToggleGroup>
              <Toggle value="a">A</Toggle>
              {insert && (
                <Toggle value="x" disabled>
                  X
                </Toggle>
              )}
              <Toggle value="b">B</Toggle>
            </ToggleGroup>
          </div>
        );
      }
      const { user, setProps } = await render(<App hidden={false} insert={false} />, {
        strict: false,
      });
      const b = screen.getByText('B');
      await act(async () => b.focus());
      await act(async () => b.blur());
      await setProps({ hidden: true, insert: false });
      expect(b.tabIndex).toBe(0);
      await setProps({ hidden: true, insert: true });
      await setProps({ hidden: false, insert: true });
      await user.tab();
      expect(b).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'prefers a visible toggle when the group has hidden visibility',
      async () => {
        await render(
          <React.Fragment>
            <button>Before</button>
            <ToggleGroup style={{ visibility: 'hidden' }}>
              <Toggle value="a">A</Toggle>
              <Toggle value="b" style={{ visibility: 'visible' }}>
                B
              </Toggle>
            </ToggleGroup>
            <button>After</button>
          </React.Fragment>,
        );
        await act(async () => screen.getByText('Before').focus());
        expect(screen.getByText('Before')).toHaveFocus();
        // Testing Library skips the entire subtree under visibility: hidden.
        const { userEvent } = await import('vitest/browser');
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => {
          await userEvent.keyboard(platform.engine.webkit ? '{Alt>}{Tab}{/Alt}' : '{Tab}');
        });
        expect(screen.getByText('B')).toHaveFocus();
      },
    );

    it.skipIf(isJSDOM).each([
      { name: 'closed details', wrapper: 'details', boxless: true, initiallyHidden: true },
      { name: 'closing details', wrapper: 'details', boxless: true, initiallyHidden: false },
      { name: 'content-visibility: hidden', wrapper: 'div', boxless: true, initiallyHidden: true },
      {
        name: 'closing details with an inline ref',
        wrapper: 'details',
        boxless: false,
        initiallyHidden: false,
      },
    ])('skips a toggle inside $name', async ({ wrapper, boxless, initiallyHidden }) => {
      function App({ hidden }: { hidden: boolean }) {
        const first = <Toggle value="a">A</Toggle>;
        return (
          <React.Fragment>
            <button>Before</button>
            <ToggleGroup
              style={{ display: boxless ? 'contents' : undefined }}
              ref={boxless ? undefined : () => {}}
            >
              {wrapper === 'details' ? (
                <details open={!hidden}>
                  <summary tabIndex={-1}>More</summary>
                  {first}
                </details>
              ) : (
                <div style={{ contentVisibility: 'hidden' }}>{first}</div>
              )}
              <Toggle value="b">B</Toggle>
            </ToggleGroup>
            <button>After</button>
          </React.Fragment>
        );
      }
      const { setProps } = await render(<App hidden={initiallyHidden} />, { strict: false });
      expect(screen.getByText('A').tabIndex).toBe(initiallyHidden ? -1 : 0);
      await setProps({ hidden: true });
      await act(async () => screen.getByText('Before').focus());
      const { userEvent } = await import('vitest/browser');
      // eslint-disable-next-line testing-library/no-unnecessary-act
      await act(async () => {
        await userEvent.keyboard(platform.engine.webkit ? '{Alt>}{Tab}{/Alt}' : '{Tab}');
      });
      expect(screen.getByText('B')).toHaveFocus();
    });

    it.each([
      { name: 'without checkVisibility', boxlessRoot: false },
      { name: 'in a boxless group', boxlessRoot: true },
    ])('skips a toggle with display: contents $name', async ({ boxlessRoot }) => {
      const { user } = await render(
        <ToggleGroup style={{ display: boxlessRoot ? 'contents' : undefined }}>
          <Toggle
            value="a"
            nativeButton={false}
            render={<span />}
            style={{ display: 'contents' }}
            ref={(element) => {
              if (element && !boxlessRoot) {
                Object.defineProperty(element, 'checkVisibility', {
                  configurable: true,
                  value: undefined,
                });
              }
            }}
          >
            A
          </Toggle>
          <Toggle value="b">B</Toggle>
        </ToggleGroup>,
      );
      expect(screen.getByText('A').tabIndex).toBe(-1);
      await user.tab();
      expect(screen.getByText('B')).toHaveFocus();
    });

    it('skips a toggle in a hidden wrapper without checkVisibility', async () => {
      function App({ hidden }: { hidden: boolean }) {
        return (
          <ToggleGroup>
            <div hidden={hidden}>
              <Toggle value="a">A</Toggle>
            </div>
            <Toggle value="b">B</Toggle>
          </ToggleGroup>
        );
      }
      const { user, setProps } = await render(<App hidden={false} />);
      const first = screen.getByText('A');
      Object.defineProperty(first, 'checkVisibility', { value: undefined });
      expect(first.tabIndex).toBe(0);
      await setProps({ hidden: true });
      await user.tab();
      expect(screen.getByText('B')).toHaveFocus();
    });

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

    it('keeps the tab stop on a newly focused toggle when another is re-enabled', async () => {
      function App({ disabled, added }: { disabled: boolean; added: boolean }) {
        return (
          <ToggleGroup>
            <Toggle disabled={disabled} value="a">
              A
            </Toggle>
            <Toggle value="b">B</Toggle>
            {added && (
              <Toggle value="c" autoFocus>
                C
              </Toggle>
            )}
          </ToggleGroup>
        );
      }

      const { setProps } = await render(<App disabled added={false} />);
      expect(screen.getByText('B')).toHaveAttribute('tabindex', '0');
      await setProps({ disabled: true, added: true });
      const added = screen.getByText('C');
      expect(added).toHaveFocus();
      await act(async () => added.blur());
      await setProps({ disabled: false, added: true });
      expect(added).toHaveAttribute('tabindex', '0');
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

    describe.skipIf(isJSDOM).each([
      { name: 'block', display: 'block' },
      { name: 'contents', display: 'contents' },
    ])('while a kept-mounted popup is closed (display: $name)', ({ display }) => {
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
          <ToggleGroup style={{ display }}>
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
        { name: 'disabled', props: { disabled: true } },
        { name: 'display: none', props: { style: { display: 'none' } } },
        { name: 'visibility: hidden', props: { style: { visibility: 'hidden' } } },
      ] as const)('skips a toggle with `$name` on mount', async ({ props }) => {
        const { user } = await renderPopover(
          <ToggleGroup style={{ display }}>
            <Toggle value="one" data-testid="one" {...props} />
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
          <ToggleGroup style={{ display }}>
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
