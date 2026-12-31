import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Link, MemoryRouter } from 'react-router';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { Tabs } from '@base-ui/react/tabs';
import { createRenderer, describeConformance, isJSDOM, mergeRefs } from '#test-utils';

const UnstableRefTab = React.forwardRef(function UnstableRefTab(
  props: React.ComponentPropsWithoutRef<'a'>,
  forwardedRef: React.ForwardedRef<HTMLAnchorElement>,
) {
  const internalRef = React.useRef<HTMLAnchorElement>(null);

  // Deliberately recreate the merged host ref on every render.
  return <a {...props} ref={mergeRefs(forwardedRef, internalRef)} />;
});

describe('<Tabs.Tab />', () => {
  const { render } = createRenderer();

  describeConformance(<Tabs.Tab value="1" />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render: (node) =>
      render(
        <Tabs.Root>
          <Tabs.List>{node}</Tabs.List>
        </Tabs.Root>,
      ),
  }));

  describe('prop: nativeButton', () => {
    it('renders as an anchor and toggles selection when `nativeButton` is false', async () => {
      const { user } = await render(
        <Tabs.Root defaultValue="overview">
          <Tabs.List>
            <Tabs.Tab nativeButton={false} render={<a href="#overview" />} value="overview">
              Overview
            </Tabs.Tab>
            <Tabs.Tab nativeButton={false} render={<a href="#details" />} value="details">
              Details
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const tabs = screen.getAllByRole('tab');
      expect(tabs[0].tagName).toBe('A');
      expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
      expect(tabs[1]).toHaveAttribute('aria-selected', 'false');

      await user.click(tabs[1]);

      expect(tabs[0]).toHaveAttribute('aria-selected', 'false');
      expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    });

    describe.each([{ activateOnFocus: false }, { activateOnFocus: true }])(
      'link clicks with activateOnFocus=$activateOnFocus',
      ({ activateOnFocus }) => {
        it.each(['Control', 'Meta', 'Shift', 'Alt'])(
          'keeps the selected tab when a link is clicked with %s held',
          async (key) => {
            const handleValueChange = vi.fn();
            const { user } = await render(
              // Keep the browser from opening the link during the test.
              <div onClickCapture={(event) => event.preventDefault()}>
                <Tabs.Root defaultValue="overview" onValueChange={handleValueChange}>
                  <Tabs.List activateOnFocus={activateOnFocus}>
                    <Tabs.Tab nativeButton={false} render={<a href="#overview" />} value="overview">
                      Overview
                    </Tabs.Tab>
                    <Tabs.Tab nativeButton={false} render={<a href="#details" />} value="details">
                      Details
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.Root>
              </div>,
            );

            const [overview, details] = screen.getAllByRole('tab');

            await user.keyboard(`{${key}>}`);
            await user.click(details);
            await user.keyboard(`{/${key}}`);

            expect(details).toHaveFocus();
            expect(handleValueChange).not.toHaveBeenCalled();
            expect(overview).toHaveAttribute('aria-selected', 'true');

            await user.click(details);

            expect(handleValueChange).toHaveBeenCalledTimes(1);
            expect(details).toHaveAttribute('aria-selected', 'true');
          },
        );
      },
    );

    it('activates a native button tab clicked with a modifier key held', async () => {
      const { user } = await render(
        <Tabs.Root defaultValue="overview">
          <Tabs.List>
            <Tabs.Tab value="overview">Overview</Tabs.Tab>
            <Tabs.Tab value="details">Details</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const details = screen.getByRole('tab', { name: 'Details' });
      expect(details).toHaveAttribute('aria-selected', 'false');

      await user.keyboard('{Control>}');
      await user.click(details);
      await user.keyboard('{/Control}');

      expect(details).toHaveAttribute('aria-selected', 'true');
    });

    it('renders a react-router Link', async () => {
      await render(
        <MemoryRouter>
          <Tabs.Root defaultValue="overview">
            <Tabs.List>
              <Tabs.Tab nativeButton={false} render={<Link to="/overview" />} value="overview">
                Overview
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        </MemoryRouter>,
      );

      expect(screen.getByRole('tab')).toHaveAttribute('href', '/overview');
    });

    it('settles when the rendered component recreates its merged ref', async () => {
      await render(
        <Tabs.Root defaultValue="overview">
          <Tabs.List>
            <Tabs.Tab
              nativeButton={false}
              render={<UnstableRefTab href="#overview" />}
              value="overview"
            >
              Overview
            </Tabs.Tab>
            <Tabs.Tab
              nativeButton={false}
              render={<UnstableRefTab href="#details" />}
              value="details"
            >
              Details
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      expect(screen.getAllByRole('tab').map((tab) => tab.tabIndex)).toEqual([0, -1]);
    });
  });

  it('throws a descriptive error when rendered outside <Tabs.List>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Tabs.Root>
            <Tabs.Tab value="1" />
          </Tabs.Root>,
        ),
      ).rejects.toThrow(
        'TabsListContext is missing. TabsList parts must be placed within <Tabs.List>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describe('pointer interaction', () => {
    function TwoTabs(props: {
      onValueChange?: Tabs.Root.Props['onValueChange'];
      disabledSecond?: boolean;
    }) {
      return (
        <Tabs.Root defaultValue={0} onValueChange={props.onValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1} disabled={props.disabledSecond}>
              Two
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      );
    }

    it('does not re-commit the value when the active tab is pressed', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TwoTabs onValueChange={handleValueChange} />);

      const [firstTab] = screen.getAllByRole('tab');
      await user.pointer({ keys: '[MouseLeft]', target: firstTab });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(firstTab).toHaveAttribute('aria-selected', 'true');
    });

    it('does not activate a disabled tab that is pressed and focused', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TwoTabs onValueChange={handleValueChange} disabledSecond />);

      const [firstTab, secondTab] = screen.getAllByRole('tab');
      await user.pointer({ keys: '[MouseLeft]', target: secondTab });
      // Disabled tabs stay focusable, and `activateOnFocus` must not select them.
      await act(async () => {
        secondTab.focus();
      });

      expect(secondTab).toHaveFocus();
      expect(handleValueChange).not.toHaveBeenCalled();
      expect(firstTab).toHaveAttribute('aria-selected', 'true');
      expect(secondTab).toHaveAttribute('aria-selected', 'false');
    });

    it('does not activate a tab focused by a held secondary-button press', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TwoTabs onValueChange={handleValueChange} />);

      const [, secondTab] = screen.getAllByRole('tab');
      await user.pointer({ keys: '[MouseRight>]', target: secondTab });
      await act(async () => {
        secondTab.focus();
      });

      expect(handleValueChange).not.toHaveBeenCalled();
      expect(secondTab).toHaveAttribute('aria-selected', 'false');
    });

    it('activates on focus again once a secondary-button press has ended', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TwoTabs onValueChange={handleValueChange} />);

      const [firstTab, secondTab] = screen.getAllByRole('tab');
      await user.pointer({ keys: '[MouseRight]', target: secondTab });

      expect(handleValueChange).not.toHaveBeenCalled();

      await act(async () => {
        firstTab.focus();
      });
      await user.keyboard('{ArrowRight}');

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(secondTab).toHaveAttribute('aria-selected', 'true');
    });

    it('activates on focus again once a secondary-button press is cancelled', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TwoTabs onValueChange={handleValueChange} />);

      const [firstTab, secondTab] = screen.getAllByRole('tab');
      fireEvent.pointerDown(secondTab, { button: 2 });
      fireEvent.pointerCancel(secondTab);

      await act(async () => {
        firstTab.focus();
      });
      await user.keyboard('{ArrowRight}');

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(secondTab).toHaveAttribute('aria-selected', 'true');
    });

    it('calls onValueChange only once when clicking an inactive tab with activateOnFocus and controlled value', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [, secondTab] = screen.getAllByRole('tab');

      await user.click(secondTab);

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(1);

      // Clicking the already-focused inactive tab again should request activation again.
      await user.click(secondTab);

      expect(handleValueChange).toHaveBeenCalledTimes(2);
    });

    it('still activates on click after a press that focused the tab was released outside', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, secondTab] = screen.getAllByRole('tab');

      await user.pointer({ keys: '[MouseLeft>]', target: secondTab });
      expect(handleValueChange).toHaveBeenCalledTimes(1);

      await user.pointer({ keys: '[/MouseLeft]', target: firstTab });

      await user.click(secondTab);
      expect(handleValueChange).toHaveBeenCalledTimes(2);
    });

    it('still activates on keyboard Enter after a press that focused the tab was released outside', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, secondTab] = screen.getAllByRole('tab');

      await user.pointer({ keys: '[MouseLeft>]', target: secondTab });
      expect(handleValueChange).toHaveBeenCalledTimes(1);

      await user.pointer({ keys: '[/MouseLeft]', target: firstTab });

      await user.keyboard('{Enter}');
      expect(handleValueChange).toHaveBeenCalledTimes(2);
    });

    it('calls onValueChange only once on touch tap sequence with activateOnFocus and controlled value', async () => {
      const handleValueChange = vi.fn();
      await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [, secondTab] = screen.getAllByRole('tab');

      fireEvent.pointerDown(secondTab, { button: 0, pointerType: 'touch' });
      fireEvent.pointerUp(secondTab, { button: 0, pointerType: 'touch' });
      fireEvent.mouseDown(secondTab, { button: 0 });
      fireEvent.focus(secondTab);
      fireEvent.mouseUp(secondTab, { button: 0 });
      fireEvent.click(secondTab, { detail: 1 });

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(1);
    });

    it('still activates on programmatic click after a press that focused the tab was released outside', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, secondTab] = screen.getAllByRole('tab');

      await user.pointer({ keys: '[MouseLeft>]', target: secondTab });
      expect(handleValueChange).toHaveBeenCalledTimes(1);

      await user.pointer({ keys: '[/MouseLeft]', target: firstTab });

      fireEvent.click(secondTab, { detail: 0 });
      expect(handleValueChange).toHaveBeenCalledTimes(2);
    });

    it('calls onValueChange only once when onValueChange moves focus away during press', async () => {
      let outsideButton: HTMLButtonElement | null = null;
      const handleValueChange = vi.fn((_value: unknown) => {
        outsideButton?.focus();
      });

      const { user } = await render(
        <div>
          <Tabs.Root value={0} onValueChange={handleValueChange}>
            <Tabs.List activateOnFocus>
              <Tabs.Tab value={0}>One</Tabs.Tab>
              <Tabs.Tab value={1}>Two</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
          <button
            type="button"
            ref={(node) => {
              outsideButton = node;
            }}
          >
            Outside
          </button>
        </div>,
      );

      const [, secondTab] = screen.getAllByRole('tab');

      await user.click(secondTab);

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(1);
    });

    it('calls onValueChange only once when a consumer onMouseDown handler focuses the tab', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Tabs.Root value={0} onValueChange={handleValueChange}>
          <Tabs.List activateOnFocus>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab
              value={1}
              onMouseDown={(event) => {
                event.currentTarget.focus();
              }}
            >
              Two
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [, secondTab] = screen.getAllByRole('tab');

      await user.click(secondTab);

      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toBe(1);
    });
  });

  describe('keyboard activation', () => {
    it.each([
      ['Enter', '{Enter}'],
      ['Space', ' '],
    ])('activates the focused tab with %s when `activateOnFocus` is false', async (_label, key) => {
      const { user } = await render(
        <Tabs.Root defaultValue={0}>
          <Tabs.List>
            <Tabs.Tab value={0}>One</Tabs.Tab>
            <Tabs.Tab value={1}>Two</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, secondTab] = screen.getAllByRole('tab');
      await act(async () => {
        firstTab.focus();
      });
      await user.keyboard('{ArrowRight}');

      expect(secondTab).toHaveFocus();
      expect(secondTab).toHaveAttribute('aria-selected', 'false');

      await user.keyboard(key);

      expect(secondTab).toHaveAttribute('aria-selected', 'true');
      expect(firstTab).toHaveAttribute('aria-selected', 'false');
    });
  });

  describe('state', () => {
    it.skipIf(isJSDOM)('exposes tab activation direction through the render prop', async () => {
      const tabRenderMock = vi.fn();

      const { setProps } = await render(
        <Tabs.Root value={0}>
          <Tabs.List>
            <Tabs.Tab
              value={0}
              render={(props, state) => {
                tabRenderMock({ value: 0, ...state });
                return <button {...props} />;
              }}
            >
              Tab 0
            </Tabs.Tab>
            <Tabs.Tab
              value={1}
              render={(props, state) => {
                tabRenderMock({ value: 1, ...state });
                return <button {...props} />;
              }}
            >
              Tab 1
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      tabRenderMock.mockClear();

      await setProps({ value: 1 });

      expect(
        tabRenderMock.mock.calls.some(
          ([state]) =>
            state.value === 1 && state.active === true && state.tabActivationDirection === 'right',
        ),
      ).toBe(true);
    });
  });

  describe('prop: render', () => {
    it('labels the panel with the id of the render element', async () => {
      await render(
        <Tabs.Root defaultValue="one">
          <Tabs.List>
            <Tabs.Tab value="one" render={<button id="custom" />}>
              Tab
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="one">Panel</Tabs.Panel>
        </Tabs.Root>,
      );

      expect(screen.getByRole('tab')).toHaveAttribute('id', 'custom');
      expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'custom');
    });

    it('does not reference a missing id when the render element removes it', async () => {
      await render(
        <Tabs.Root defaultValue="one">
          <Tabs.List>
            <Tabs.Tab value="one" render={<button id={undefined} />}>
              Tab
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="one">Panel</Tabs.Panel>
        </Tabs.Root>,
      );

      expect(screen.getByRole('tab')).not.toHaveAttribute('id');
      expect(screen.getByRole('tabpanel')).not.toHaveAttribute('aria-labelledby');
    });
  });
});
