import { expect, describe, it, vi } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import * as ReactDOM from 'react-dom';
import { Popover } from '@base-ui/react/popover';
import { Tabs } from '@base-ui/react/tabs';
import { platform } from '@base-ui/utils/platform';
import { compositeTabStopTests, createRenderer, describeConformance, isJSDOM } from '#test-utils';

describe('<Tabs.List />', () => {
  const { render } = createRenderer();

  compositeTabStopTests({
    render,
    group: (children, style) => (
      <Tabs.Root value="a">
        <Tabs.List style={style}>{children}</Tabs.List>
      </Tabs.Root>
    ),
    item: (id, props) => <Tabs.Tab value={id} {...props} />,
    focusableWhenDisabled: true,
  });

  describeConformance(<Tabs.List />, () => ({
    render: (node) => render(<Tabs.Root>{node}</Tabs.Root>),
    refInstanceof: window.HTMLDivElement,
  }));

  describe('accessibility attributes', () => {
    it('sets the aria-selected attribute on the active tab', async () => {
      await render(
        <Tabs.Root defaultValue={1}>
          <Tabs.List>
            <Tabs.Tab value={1}>Tab 1</Tabs.Tab>
            <Tabs.Tab value={2}>Tab 2</Tabs.Tab>
            <Tabs.Tab value={3}>Tab 3</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );

      const tab1 = screen.getByText('Tab 1');
      const tab2 = screen.getByText('Tab 2');
      const tab3 = screen.getByText('Tab 3');

      expect(tab1).toHaveAttribute('aria-selected', 'true');
      expect(tab2).toHaveAttribute('aria-selected', 'false');
      expect(tab3).toHaveAttribute('aria-selected', 'false');

      await act(async () => {
        tab2.click();
      });

      expect(tab1).toHaveAttribute('aria-selected', 'false');
      expect(tab2).toHaveAttribute('aria-selected', 'true');
      expect(tab3).toHaveAttribute('aria-selected', 'false');

      await act(async () => {
        tab3.click();
      });

      expect(tab1).toHaveAttribute('aria-selected', 'false');
      expect(tab2).toHaveAttribute('aria-selected', 'false');
      expect(tab3).toHaveAttribute('aria-selected', 'true');

      await act(async () => {
        tab1.click();
      });

      expect(tab1).toHaveAttribute('aria-selected', 'true');
      expect(tab2).toHaveAttribute('aria-selected', 'false');
      expect(tab3).toHaveAttribute('aria-selected', 'false');
    });
  });

  describe('prop: loopFocus', () => {
    it('does not wrap focus past the first tab when `loopFocus` is false', async () => {
      await render(
        <Tabs.Root value={0}>
          <Tabs.List loopFocus={false}>
            <Tabs.Tab value={0} />
            <Tabs.Tab value={1} />
            <Tabs.Tab value={2} />
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, , lastTab] = screen.getAllByRole('tab');
      await act(async () => {
        firstTab.focus();
      });

      fireEvent.keyDown(firstTab, { key: 'ArrowLeft' });
      await flushMicrotasks();

      expect(firstTab).toHaveFocus();
      expect(lastTab).not.toHaveFocus();
    });

    it('does not wrap focus past the last tab when `loopFocus` is false', async () => {
      await render(
        <Tabs.Root value={2}>
          <Tabs.List loopFocus={false}>
            <Tabs.Tab value={0} />
            <Tabs.Tab value={1} />
            <Tabs.Tab value={2} />
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, , lastTab] = screen.getAllByRole('tab');
      await act(async () => {
        lastTab.focus();
      });

      fireEvent.keyDown(lastTab, { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(lastTab).toHaveFocus();
      expect(firstTab).not.toHaveFocus();
    });
  });

  describe('keyboard navigation', () => {
    it('moves focus to a tab disabled with the `disabled` prop', async () => {
      await render(
        <Tabs.Root value={0}>
          <Tabs.List>
            <Tabs.Tab value={0} />
            <Tabs.Tab value={1} disabled />
            <Tabs.Tab value={2} />
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, disabledTab] = screen.getAllByRole('tab');
      await act(async () => {
        firstTab.focus();
      });

      fireEvent.keyDown(firstTab, { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(disabledTab).toHaveFocus();
    });

    it('skips a natively disabled tab in a single keypress', async () => {
      await render(
        <Tabs.Root value={0}>
          <Tabs.List>
            <Tabs.Tab value={0} />
            <Tabs.Tab value={1} render={<button type="button" disabled />} />
            <Tabs.Tab value={2} />
          </Tabs.List>
        </Tabs.Root>,
      );

      const [firstTab, , lastTab] = screen.getAllByRole('tab');
      await act(async () => {
        firstTab.focus();
      });

      fireEvent.keyDown(firstTab, { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(lastTab).toHaveFocus();

      fireEvent.keyDown(lastTab, { key: 'ArrowLeft' });
      await flushMicrotasks();

      expect(firstTab).toHaveFocus();
    });
  });

  it('preserves manual keyboard navigation when a label changes after focus leaves the list', async () => {
    function App({ label }: { label: string }) {
      return (
        <React.Fragment>
          <Tabs.Root value="a">
            <Tabs.List>
              <Tabs.Tab value="a">Alpha</Tabs.Tab>
              <Tabs.Tab value="b">{label}</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
          <button>After</button>
        </React.Fragment>
      );
    }
    const { user, setProps } = await render(<App label="Beta" />);
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Beta')).toHaveFocus();
    await user.tab();
    expect(screen.getByText('After')).toHaveFocus();
    expect(screen.getByText('Alpha')).toHaveAttribute('aria-selected', 'true');
    await setProps({ label: 'Updated' });
    await user.tab({ shift: true });
    expect(screen.getByText('Updated')).toHaveFocus();
  });

  describe.skipIf(isJSDOM).each([
    { name: 'visibility: hidden', visibility: true, display: 'block' },
    { name: 'display: none', visibility: false, display: 'block' },
    { name: 'display: contents inside a hidden ancestor', visibility: false, display: 'contents' },
  ])('selection after $name', ({ visibility, display }) => {
    it.each([
      { name: 'restores a tab hidden before its list', hideAt: 0, select: 'a', reorder: false },
      { name: 'restores a tab hidden with its list', hideAt: 1, select: 'a', reorder: false },
      { name: 'restores a tab hidden after its list', hideAt: 2, select: 'a', reorder: false },
      { name: 'follows a new selection while hidden', hideAt: null, select: 'c', reorder: false },
      { name: 'follows the selection after reordering', hideAt: null, select: 'a', reorder: true },
    ])('$name', async ({ hideAt, select, reorder }) => {
      const onValueChange = vi.fn();
      function App({ step }: { step: number }) {
        const closed = step === 1 || step === 2;
        const order = reorder && step >= 2 ? ['c', 'a', 'b'] : ['a', 'b', 'c'];
        return (
          <React.Fragment>
            <div
              hidden={closed && !visibility}
              style={{ visibility: closed && visibility ? 'hidden' : undefined }}
            >
              <Tabs.Root value={step >= 2 ? select : 'a'} onValueChange={onValueChange}>
                <Tabs.List activateOnFocus={hideAt !== null} style={{ display }}>
                  {order.map((id) => (
                    <Tabs.Tab
                      key={id}
                      value={id}
                      hidden={id === 'a' && hideAt !== null && step >= hideAt && step < 3}
                    >
                      {id}
                    </Tabs.Tab>
                  ))}
                </Tabs.List>
              </Tabs.Root>
            </div>
            <button>After</button>
          </React.Fragment>
        );
      }

      const { setProps, user } = await render(<App step={0} />, { strict: false });
      if (hideAt === null) {
        await user.tab();
        await user.keyboard('{ArrowRight}');
      }
      await act(async () => screen.getByText('After').focus());
      expect(screen.getByText('After')).toHaveFocus();
      expect(screen.getByText('a')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText(hideAt === null || hideAt === 0 ? 'b' : 'a').tabIndex).toBe(0);

      await setProps({ step: 1 });
      expect(screen.queryByRole('tablist')).toBeNull();
      await setProps({ step: 2 });
      expect(screen.getByText(select)).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText('a').hidden).toBe(hideAt !== null);
      await setProps({ step: 3 });
      await user.tab({ shift: true });
      expect(screen.getByText(select)).toHaveFocus();
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  it.skipIf(isJSDOM)(
    'keeps a disabled initial selection visible and selected on keyboard entry',
    async () => {
      const { user } = await render(
        <Tabs.Root defaultValue="b">
          <Tabs.List activateOnFocus style={{ display: 'flex', overflow: 'auto', width: 100 }}>
            <Tabs.Tab value="a" style={{ flex: 'none', width: 100 }}>
              Alpha
            </Tabs.Tab>
            <Tabs.Tab value="b" disabled style={{ flex: 'none', width: 100 }}>
              Beta
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>,
      );
      const tab = screen.getByText('Beta');
      const list = screen.getByRole('tablist');
      expect(tab).toHaveAttribute('aria-selected', 'true');
      expect(list.scrollLeft).toBeGreaterThan(0);
      expect(tab.getBoundingClientRect().right).toBeLessThanOrEqual(
        list.getBoundingClientRect().right,
      );
      await user.tab();
      expect(tab).toHaveFocus();
      expect(tab).toHaveAttribute('aria-selected', 'true');
    },
  );

  describe('hidden selected tab', () => {
    function TestComponent({ hidden, value = 1 }: { hidden: boolean; value?: number }) {
      return (
        <Tabs.Root value={value}>
          <Tabs.List>
            <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
            <Tabs.Tab value={1} hidden={hidden}>
              Tab 1
            </Tabs.Tab>
            <Tabs.Tab value={2}>Tab 2</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      );
    }

    it.skipIf(isJSDOM)(
      'keeps the enabled tab tabbable when revealed with a disabled selection',
      async () => {
        function App({ hidden }: { hidden: boolean }) {
          return (
            <div hidden={hidden}>
              <Tabs.Root value={hidden ? 'b' : 'a'}>
                <Tabs.List>
                  <Tabs.Tab value="a" disabled>
                    Alpha
                  </Tabs.Tab>
                  <Tabs.Tab value="b">Beta</Tabs.Tab>
                </Tabs.List>
              </Tabs.Root>
            </div>
          );
        }

        const { user, setProps } = await render(<App hidden />);
        const beta = screen.getByText('Beta');
        expect(beta.tabIndex).toBe(0);

        await setProps({ hidden: false });
        expect(screen.getByText('Alpha')).toHaveAttribute('aria-selected', 'true');
        await user.tab();
        expect(beta).toHaveFocus();
      },
    );

    it('does not hold the tab stop on mount', async () => {
      const { user } = await render(<TestComponent hidden />);

      await user.tab();
      expect(screen.getByText('Tab 0')).toHaveFocus();
    });

    it('gives up the tab stop when it becomes hidden', async () => {
      const { setProps, user } = await render(<TestComponent hidden={false} />);
      expect(screen.getByText('Tab 1')).toHaveAttribute('tabindex', '0');

      await setProps({ hidden: true });
      await user.tab();
      expect(screen.getByText('Tab 0')).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'restores the selected tab while a kept-mounted popup is closed',
      async () => {
        let setHidden: React.Dispatch<React.SetStateAction<boolean>>;
        function SelectedTab() {
          const [hidden, set] = React.useState(false);
          setHidden = set;
          return (
            <Tabs.Tab value="b" hidden={hidden}>
              Beta
            </Tabs.Tab>
          );
        }

        const { user } = await render(
          <Popover.Root defaultOpen>
            <Popover.Trigger>Toggle</Popover.Trigger>
            <Popover.Portal keepMounted>
              <Popover.Positioner>
                <Popover.Popup initialFocus={false}>
                  <button>Before</button>
                  <Tabs.Root defaultValue="b">
                    <Tabs.List activateOnFocus>
                      <Tabs.Tab value="a">Alpha</Tabs.Tab>
                      <SelectedTab />
                    </Tabs.List>
                  </Tabs.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>,
        );
        const selected = screen.getByText('Beta');
        expect(selected.tabIndex).toBe(0);
        await act(async () => setHidden(true));
        expect(screen.getByText('Alpha').tabIndex).toBe(0);
        await user.click(screen.getByText('Toggle'));
        expect(screen.queryByRole('tablist')).toBeNull();
        await act(async () => setHidden(false));
        await user.click(screen.getByText('Toggle'));
        await act(async () => screen.getByText('Before').focus());
        await user.tab();
        expect(selected).toHaveFocus();
        expect(selected).toHaveAttribute('aria-selected', 'true');
      },
    );

    it('takes the tab stop back when it is shown again', async () => {
      function App({ hidden }: { hidden: boolean }) {
        return (
          <Tabs.Root defaultValue={1}>
            <Tabs.List activateOnFocus>
              <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
              <Tabs.Tab value={1} hidden={hidden}>
                Tab 1
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps, user } = await render(<App hidden={false} />);
      await setProps({ hidden: true });
      expect(screen.getByText('Tab 0')).toHaveAttribute('tabindex', '0');

      await setProps({ hidden: false });
      await user.tab();
      expect(screen.getByText('Tab 1')).toHaveFocus();
      expect(screen.getByText('Tab 1')).toHaveAttribute('aria-selected', 'true');
    });

    it('does not take the tab stop when it is selected', async () => {
      const { setProps, user } = await render(<TestComponent hidden value={2} />);
      expect(screen.getByText('Tab 2')).toHaveAttribute('tabindex', '0');

      await setProps({ value: 1 });
      expect(screen.getByText('Tab 1')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByText('Tab 0')).toHaveFocus();
    });
  });

  describe('roving focus after tab removal', () => {
    it('moves the tab stop off a hidden successor when the highlighted tab is removed', async () => {
      function TestComponent({ showMiddleTab }: { showMiddleTab: boolean }) {
        return (
          <Tabs.Root defaultValue={0}>
            <Tabs.List>
              <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
              {showMiddleTab && <Tabs.Tab value={1}>Tab 1</Tabs.Tab>}
              <Tabs.Tab value={2} hidden>
                Tab 2
              </Tabs.Tab>
              <Tabs.Tab value={3}>Tab 3</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<TestComponent showMiddleTab />);

      const selectedTab = screen.getByText('Tab 0');
      await act(async () => selectedTab.focus());
      fireEvent.keyDown(selectedTab, { key: 'ArrowRight' });
      await flushMicrotasks();

      await setProps({ showMiddleTab: false });

      const tabs = screen.getAllByRole('tab', { hidden: true });
      expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
    });

    it('moves the tab stop to a preceding tab selected as the highlighted tab is removed', async () => {
      function TestComponent({ value, showMiddleTab }: { value: number; showMiddleTab: boolean }) {
        return (
          <Tabs.Root value={value}>
            <Tabs.List>
              <Tabs.Tab value={0}>Tab 0</Tabs.Tab>
              {showMiddleTab && <Tabs.Tab value={1}>Tab 1</Tabs.Tab>}
              <Tabs.Tab value={2}>Tab 2</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<TestComponent value={1} showMiddleTab />);
      expect(screen.getByText('Tab 1')).toHaveAttribute('tabindex', '0');

      await setProps({ value: 0, showMiddleTab: false });
      expect(screen.getByText('Tab 0')).toHaveAttribute('tabindex', '0');
      expect(screen.getByText('Tab 2')).toHaveAttribute('tabindex', '-1');
    });

    it('can fall back to a tab that is focusable when disabled', async () => {
      function TestComponent({ showSelectedTab }: { showSelectedTab: boolean }) {
        return (
          <Tabs.Root value={2}>
            <Tabs.List>
              <Tabs.Tab value={0} disabled>
                Tab 0
              </Tabs.Tab>
              <Tabs.Tab value={1}>Tab 1</Tabs.Tab>
              {showSelectedTab && <Tabs.Tab value={2}>Tab 2</Tabs.Tab>}
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<TestComponent showSelectedTab />);

      await setProps({ showSelectedTab: false });

      expect(screen.getByText('Tab 0')).toHaveAttribute('tabindex', '0');
      expect(screen.getByText('Tab 1')).toHaveAttribute('tabindex', '-1');
    });

    it('keeps the tab stop on the selected tab when focus is inside the list', async () => {
      function TestComponent({ showFirstTab }: { showFirstTab: boolean }) {
        return (
          <Tabs.Root value={2}>
            <Tabs.List>
              {showFirstTab && <Tabs.Tab value={0}>Tab 0</Tabs.Tab>}
              <Tabs.Tab value={1}>Tab 1</Tabs.Tab>
              <Tabs.Tab value={2}>Tab 2</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<TestComponent showFirstTab />);

      const selectedTab = screen.getByText('Tab 2');
      await act(async () => {
        selectedTab.focus();
      });

      await setProps({ showFirstTab: false });

      const [unselectedTab] = screen.getAllByRole('tab');

      expect([unselectedTab.tabIndex, selectedTab.tabIndex]).toEqual([-1, 0]);
    });

    it('keeps tracking a successor through subsequent removals', async () => {
      function TestComponent(props: { showFirstTab: boolean; showSelectedTab: boolean }) {
        return (
          <Tabs.Root value={1}>
            <Tabs.List>
              {props.showFirstTab && <Tabs.Tab value={0}>Tab 0</Tabs.Tab>}
              {props.showSelectedTab && <Tabs.Tab value={1}>Tab 1</Tabs.Tab>}
              <Tabs.Tab value={2}>Tab 2</Tabs.Tab>
              <Tabs.Tab value={3}>Tab 3</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<TestComponent showFirstTab showSelectedTab />);

      await setProps({ showFirstTab: true, showSelectedTab: false });

      expect(screen.getByText('Tab 2')).toHaveAttribute('tabindex', '0');

      await setProps({ showFirstTab: false, showSelectedTab: false });

      expect(screen.getByText('Tab 2')).toHaveAttribute('tabindex', '0');
      expect(screen.getByText('Tab 3')).toHaveAttribute('tabindex', '-1');
    });
  });

  // WebKit scrolls to a focused element asynchronously, and a `scrollTo` call in between cancels it.
  describe.skipIf(isJSDOM)('page scroll to a focused element', () => {
    it.each([
      { name: 'does not overflow', listStyle: {} },
      {
        name: 'is asked to scroll less than a pixel',
        listStyle: { width: 100, scrollPaddingRight: '0.25px' },
      },
      {
        name: 'is asked to scroll past its start',
        listStyle: { width: 100, scrollPaddingLeft: '10px' },
      },
    ])('is not canceled by mounting a list that $name', async ({ listStyle }) => {
      function App() {
        const [mounted, setMounted] = React.useState(false);

        return (
          <div>
            <div style={{ height: 100, overflow: 'hidden' }}>
              {mounted && (
                <Tabs.Root defaultValue={0}>
                  <Tabs.List style={{ display: 'flex', overflow: 'auto', ...listStyle }}>
                    <Tabs.Tab
                      value={0}
                      style={{ flex: 'none', boxSizing: 'border-box', width: 100 }}
                    />
                    <Tabs.Tab
                      value={1}
                      style={{ flex: 'none', boxSizing: 'border-box', width: 100 }}
                    />
                  </Tabs.List>
                </Tabs.Root>
              )}
            </div>
            <div style={{ height: 3000 }} />
            <button
              data-testid="target"
              onFocus={() => {
                // Mount after the focus event but before WebKit scrolls to the button.
                setTimeout(() => ReactDOM.flushSync(() => setMounted(true)));
              }}
            />
            <div style={{ height: 200 }} />
            <button data-testid="initial" />
            <div style={{ height: 3000 }} />
          </div>
        );
      }

      await render(<App />);

      const target = screen.getByTestId('target');
      await act(async () => screen.getByTestId('initial').focus({ preventScroll: true }));
      window.scrollTo(0, target.getBoundingClientRect().bottom + window.scrollY + 40);
      expect(target.getBoundingClientRect().bottom).toBeLessThan(0);

      const { userEvent } = await import('vitest/browser');
      // eslint-disable-next-line testing-library/no-unnecessary-act
      await act(async () => {
        await userEvent.keyboard(
          platform.engine.webkit ? '{Alt>}{Shift>}{Tab}{/Shift}{/Alt}' : '{Shift>}{Tab}{/Shift}',
        );
        await screen.findByRole('tablist');
      });

      expect(target).toHaveFocus();
      await waitFor(() => {
        expect(target.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      });
      expect(target.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
      expect(screen.getByRole('tablist').scrollLeft).toBeLessThan(1);
    });
  });

  it('can be named via `aria-label`', async () => {
    await render(
      <Tabs.Root defaultValue={0}>
        <Tabs.List aria-label="string label">
          <Tabs.Tab value={0} />
        </Tabs.List>
      </Tabs.Root>,
    );

    expect(screen.getByRole('tablist')).toHaveAccessibleName('string label');
  });

  it('can be named via `aria-labelledby`', async () => {
    await render(
      <React.Fragment>
        <h3 id="label-id">complex name</h3>
        <Tabs.Root defaultValue={0}>
          <Tabs.List aria-labelledby="label-id">
            <Tabs.Tab value={0} />
          </Tabs.List>
        </Tabs.Root>
      </React.Fragment>,
    );

    expect(screen.getByRole('tablist')).toHaveAccessibleName('complex name');
  });
});
