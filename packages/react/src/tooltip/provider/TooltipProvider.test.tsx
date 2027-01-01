import { expect, describe, beforeEach, it, vi } from 'vitest';
import * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { act, screen, fireEvent, flushMicrotasks, waitFor } from '@mui/internal-test-utils';
import {
  advanceReactClock,
  createRenderer,
  enterWithMouse,
  isJSDOM,
  resetBrowserPointer,
} from '#test-utils';
import { OPEN_DELAY } from '../utils/constants';

describe('<Tooltip.Provider />', () => {
  // These tests drive hover with synthetic events, so a real pointer left resting on a trigger by
  // an earlier test would open a tooltip the fake clock never accounts for.
  beforeEach(resetBrowserPointer);

  const { render, clock, renderToString } = createRenderer();

  async function tick(ms: number) {
    await advanceReactClock(clock, ms);
  }

  it.each([
    { name: 'moves from a standalone trigger', reopen: false },
    { name: 'reopens during the previous group timeout', reopen: true },
  ])('keeps the new group independent when a shared tooltip $name', async ({ reopen }) => {
    const handle = Tooltip.createHandle();
    const firstGroup = (
      <React.Fragment>
        <Tooltip.Trigger handle={handle}>First</Tooltip.Trigger>
        <Tooltip.Root>
          <Tooltip.Trigger delay={0}>Other</Tooltip.Trigger>
        </Tooltip.Root>
      </React.Fragment>
    );
    const { user } = await render(
      <React.Fragment>
        {reopen ? <Tooltip.Provider timeout={30000}>{firstGroup}</Tooltip.Provider> : firstGroup}
        <Tooltip.Provider>
          <Tooltip.Trigger handle={handle}>Second</Tooltip.Trigger>
        </Tooltip.Provider>
        <Tooltip.Root handle={handle} />
      </React.Fragment>,
    );
    const first = screen.getByRole('button', { name: 'First' });
    const second = screen.getByRole('button', { name: 'Second' });
    const other = screen.getByRole('button', { name: 'Other' });

    await act(() => first.focus());
    expect(first).toHaveAttribute('data-popup-open');
    if (reopen) {
      await act(() => handle.close());
    }
    expect(handle.isOpen).toBe(!reopen);

    await act(() => second.focus());
    expect(first).not.toHaveAttribute('data-popup-open');
    expect(second).toHaveAttribute('data-popup-open');

    await user.hover(other);
    expect(other).toHaveAttribute('data-popup-open');
    expect(second).toHaveAttribute('data-popup-open');
  });

  describe.skipIf(isJSDOM)('returning to a trigger', () => {
    clock.withFakeTimers();

    it('keeps its tooltip open after a sibling closed it', async () => {
      await render(
        <Tooltip.Provider delay={0}>
          {['One', 'Two'].map((name, index) => (
            <Tooltip.Root key={name}>
              <Tooltip.Trigger
                style={{
                  position: 'fixed',
                  left: 300,
                  top: 260 + index * 20,
                  width: 80,
                  height: 20,
                }}
              >
                {name}
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner side="right" align="start" sideOffset={24}>
                  <Tooltip.Popup style={{ width: 250, height: 150 }}>Content</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          ))}
        </Tooltip.Provider>,
        { strict: false },
      );
      const first = screen.getByRole('button', { name: 'One' });
      const second = screen.getByRole('button', { name: 'Two' });

      enterWithMouse(first, { clientX: 350, clientY: 274 });
      await tick(16);
      expect(first).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(first, { relatedTarget: second, clientX: 352, clientY: 281 });
      enterWithMouse(second, { clientX: 352, clientY: 281 });
      await tick(16);
      expect(first).not.toHaveAttribute('data-popup-open');
      expect(second).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(second, { relatedTarget: first, clientX: 352, clientY: 279 });
      enterWithMouse(first, { clientX: 352, clientY: 279 });
      await tick(16);
      expect(first).toHaveAttribute('data-popup-open');

      // Longer than the safe polygon waits for the pointer to reach the popup.
      await tick(100);
      expect(first).toHaveAttribute('data-popup-open');
      expect(second).not.toHaveAttribute('data-popup-open');
    });
  });

  it.skipIf(!isJSDOM)(
    'preserves the server trigger when a sibling opens during Suspense hydration',
    async () => {
      let pending = false;
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });

      function DelayedTooltip() {
        if (pending) {
          throw gate;
        }
        return (
          <Tooltip.Root>
            <Tooltip.Trigger>Two</Tooltip.Trigger>
          </Tooltip.Root>
        );
      }

      const { hydrate } = renderToString(
        <Tooltip.Provider delay={0}>
          <Tooltip.Root>
            <Tooltip.Trigger>One</Tooltip.Trigger>
          </Tooltip.Root>
          <React.Suspense fallback="Loading">
            <DelayedTooltip />
          </React.Suspense>
        </Tooltip.Provider>,
      );
      const second = screen.getByText('Two');
      pending = true;
      hydrate();
      const first = screen.getByText('One');
      try {
        fireEvent.mouseEnter(first);
        expect(first).toHaveAttribute('data-popup-open');
      } finally {
        pending = false;
        await act(async () => {
          resume();
          await gate;
        });
      }

      expect(screen.getByText('Two')).toBe(second);
      fireEvent.mouseEnter(second);
      await waitFor(() => expect(second).toHaveAttribute('data-popup-open'));
      expect(first).not.toHaveAttribute('data-popup-open');
    },
  );

  it('uses the latest close handler when another tooltip takes over', async () => {
    const first = vi.fn();
    const latest = vi.fn();
    function Group({ onOpenChange }: { onOpenChange: Tooltip.Root.Props['onOpenChange'] }) {
      return (
        <Tooltip.Provider delay={0}>
          <Tooltip.Root onOpenChange={onOpenChange}>
            <Tooltip.Trigger>One</Tooltip.Trigger>
          </Tooltip.Root>
          <Tooltip.Root>
            <Tooltip.Trigger>Two</Tooltip.Trigger>
          </Tooltip.Root>
        </Tooltip.Provider>
      );
    }

    const { setProps } = await render(<Group onOpenChange={first} />);
    const one = screen.getByText('One');
    const two = screen.getByText('Two');
    fireEvent.mouseEnter(one);
    expect(one).toHaveAttribute('data-popup-open');
    expect(first).toHaveBeenCalledTimes(1);

    await setProps({ onOpenChange: latest });
    fireEvent.mouseEnter(two);
    expect(two).toHaveAttribute('data-popup-open');
    expect(one).not.toHaveAttribute('data-popup-open');
    expect(first).toHaveBeenCalledTimes(1);
    expect(latest).toHaveBeenCalledExactlyOnceWith(false, expect.anything());
  });

  it('does not re-render an unrelated trigger when another tooltip takes over the group', async () => {
    const onRender = vi.fn();
    const { user } = await render(
      <Tooltip.Provider delay={0}>
        {['One', 'Two'].map((name) => (
          <Tooltip.Root key={name}>
            <Tooltip.Trigger>{name}</Tooltip.Trigger>
          </Tooltip.Root>
        ))}
        <Tooltip.Root>
          <Tooltip.Trigger
            render={(props) => {
              onRender();
              return <button {...props} />;
            }}
          >
            Three
          </Tooltip.Trigger>
        </Tooltip.Root>
      </Tooltip.Provider>,
    );
    const first = screen.getByRole('button', { name: 'One' });
    const second = screen.getByRole('button', { name: 'Two' });
    expect(onRender).toHaveBeenCalled();
    onRender.mockClear();

    await user.hover(first);
    expect(first).toHaveAttribute('data-popup-open');
    await user.hover(second);
    expect(second).toHaveAttribute('data-popup-open');
    expect(first).not.toHaveAttribute('data-popup-open');
    expect(onRender).not.toHaveBeenCalled();
  });

  describe('prop: delay', () => {
    clock.withFakeTimers();

    it('waits for the delay before showing the tooltip', async () => {
      await render(
        <Tooltip.Provider delay={10_000}>
          <Tooltip.Root>
            <Tooltip.Trigger />
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup>Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Provider>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      await flushMicrotasks();

      expect(screen.queryByText('Content')).toBe(null);

      await tick(1_000);

      expect(screen.queryByText('Content')).toBe(null);

      await tick(9_000);

      expect(screen.queryByText('Content')).not.toBe(null);
    });

    it('respects delay=0', async () => {
      await render(
        <Tooltip.Provider delay={0}>
          <Tooltip.Root>
            <Tooltip.Trigger />
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup>Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Provider>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      await flushMicrotasks();

      await tick(0);

      expect(screen.queryByText('Content')).not.toBe(null);
    });

    it('respects trigger delay prop over provider delay prop', async () => {
      await render(
        <Tooltip.Provider delay={10}>
          <Tooltip.Root>
            <Tooltip.Trigger delay={100} />
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup>Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Provider>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      await flushMicrotasks();

      expect(screen.queryByText('Content')).toBe(null);

      await tick(99);

      expect(screen.queryByText('Content')).toBe(null);

      await tick(1);

      expect(screen.queryByText('Content')).not.toBe(null);
    });
  });

  describe('prop: closeDelay', () => {
    clock.withFakeTimers();

    it('waits for the closeDelay before hiding the tooltip', async () => {
      await render(
        <Tooltip.Provider closeDelay={400}>
          <Tooltip.Root>
            <Tooltip.Trigger />
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup>Content</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Provider>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      await flushMicrotasks();

      await tick(OPEN_DELAY);

      expect(screen.queryByText('Content')).not.toBe(null);

      fireEvent.mouseLeave(trigger);

      await flushMicrotasks();

      await tick(300);

      expect(screen.queryByText('Content')).not.toBe(null);

      await tick(300);

      expect(screen.queryByText('Content')).toBe(null);
    });

    it('uses the latest closeDelay after the prop updates', async () => {
      function Test({ closeDelay }: { closeDelay: number }) {
        return (
          <Tooltip.Provider closeDelay={closeDelay}>
            <Tooltip.Root>
              <Tooltip.Trigger />
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup>Content</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Provider>
        );
      }

      const { rerender } = await render(<Test closeDelay={400} />);

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      await flushMicrotasks();

      await tick(OPEN_DELAY);

      expect(screen.queryByText('Content')).not.toBe(null);

      await rerender(<Test closeDelay={1000} />);

      fireEvent.mouseLeave(trigger);

      await flushMicrotasks();

      await tick(999);

      expect(screen.queryByText('Content')).not.toBe(null);

      await tick(1);

      expect(screen.queryByText('Content')).toBe(null);
    });
  });

  describe('prop: timeout', () => {
    clock.withFakeTimers();

    function TwoTooltips({
      timeout,
      providerDelay = 100,
      triggerDelay,
    }: {
      timeout: number;
      providerDelay?: number;
      triggerDelay?: number;
    }) {
      return (
        <Tooltip.Provider delay={providerDelay} timeout={timeout}>
          {['One', 'Two'].map((name) => (
            <Tooltip.Root key={name}>
              <Tooltip.Trigger delay={triggerDelay}>{name}</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup>{`Content ${name}`}</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          ))}
        </Tooltip.Provider>
      );
    }

    it('opens an adjacent tooltip instantly while the group is active', async () => {
      await render(<TwoTooltips timeout={400} />);

      const first = screen.getByRole('button', { name: 'One' });
      const second = screen.getByRole('button', { name: 'Two' });

      fireEvent.mouseEnter(first);
      fireEvent.mouseMove(first);
      await flushMicrotasks();
      await tick(100);

      expect(screen.queryByText('Content One')).not.toBe(null);

      fireEvent.mouseLeave(first);
      fireEvent.mouseEnter(second);
      fireEvent.mouseMove(second);
      await flushMicrotasks();
      await tick(0);

      expect(screen.queryByText('Content Two')).not.toBe(null);
      expect(screen.queryByText('Content One')).toBe(null);
    });

    it('respects a trigger delay over delay=0 outside the instant phase', async () => {
      await render(<TwoTooltips timeout={400} providerDelay={0} triggerDelay={100} />);

      const first = screen.getByRole('button', { name: 'One' });
      const second = screen.getByRole('button', { name: 'Two' });

      fireEvent.mouseEnter(first);
      fireEvent.mouseMove(first);
      await flushMicrotasks();

      await tick(99);
      expect(screen.queryByText('Content One')).toBe(null);

      await tick(1);
      expect(screen.queryByText('Content One')).not.toBe(null);

      fireEvent.mouseLeave(first);
      fireEvent.mouseEnter(second);
      fireEvent.mouseMove(second);
      await flushMicrotasks();
      await tick(0);

      expect(screen.queryByText('Content Two')).not.toBe(null);
      expect(screen.queryByText('Content One')).toBe(null);

      fireEvent.mouseLeave(second);
      await flushMicrotasks();
      await tick(400);

      fireEvent.mouseEnter(first);
      fireEvent.mouseMove(first);
      await flushMicrotasks();

      await tick(99);
      expect(screen.queryByText('Content One')).toBe(null);

      await tick(1);
      expect(screen.queryByText('Content One')).not.toBe(null);
    });

    function GroupedTooltips({ names }: { names: string[] }) {
      return (
        <Tooltip.Provider delay={100} timeout={400}>
          {names.map((name) => (
            <Tooltip.Root key={name}>
              <Tooltip.Trigger>{name}</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup data-testid={`popup-${name}`}>{`Content ${name}`}</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          ))}
        </Tooltip.Provider>
      );
    }

    async function hover(name: string) {
      const trigger = screen.getByRole('button', { name });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
      await flushMicrotasks();
    }

    async function unhover(name: string) {
      fireEvent.mouseLeave(screen.getByRole('button', { name }));
      await flushMicrotasks();
    }

    it.each([
      { name: 'zero', timeout: 0 },
      { name: 'a shorter duration', timeout: 100 },
    ])(
      'applies the updated timeout when it changes to $name after closing',
      async ({ timeout }) => {
        const { setProps } = await render(<TwoTooltips timeout={400} />);

        await hover('One');
        await tick(100);
        expect(screen.queryByText('Content One')).not.toBe(null);

        await unhover('One');
        await tick(0);
        expect(screen.queryByText('Content One')).toBe(null);

        await setProps({ timeout });
        await tick(timeout);
        await hover('Two');
        await tick(0);
        expect(screen.queryByText('Content Two')).toBe(null);

        await tick(100);
        expect(screen.queryByText('Content Two')).not.toBe(null);
      },
    );

    it('keeps the group active for the updated timeout after it increases', async () => {
      const { setProps } = await render(<TwoTooltips timeout={400} />);

      await hover('One');
      await tick(100);
      expect(screen.queryByText('Content One')).not.toBe(null);

      await unhover('One');
      await tick(0);
      expect(screen.queryByText('Content One')).toBe(null);

      await tick(200);
      await setProps({ timeout: 1000 });
      await tick(999);
      expect(screen.queryByText('Content Two')).toBe(null);

      await hover('Two');
      await tick(0);
      expect(screen.queryByText('Content Two')).not.toBe(null);
    });

    it('keeps the group active when a closed tooltip unmounts', async () => {
      const { setProps } = await render(<GroupedTooltips names={['One', 'Two', 'Three']} />);

      await hover('One');
      await tick(100);
      expect(screen.queryByText('Content One')).not.toBe(null);

      await setProps({ names: ['One', 'Three'] });

      await unhover('One');
      await hover('Three');
      await tick(0);

      expect(screen.queryByText('Content Three')).not.toBe(null);
      expect(screen.queryByText('Content One')).toBe(null);
    });

    it('waits for the opening delay when the active trigger unmounts', async () => {
      function Test({ showFirst }: { showFirst: boolean }) {
        return (
          <Tooltip.Provider delay={100} timeout={400}>
            <Tooltip.Root>{showFirst && <Tooltip.Trigger>One</Tooltip.Trigger>}</Tooltip.Root>
            <Tooltip.Root>
              <Tooltip.Trigger>Two</Tooltip.Trigger>
            </Tooltip.Root>
          </Tooltip.Provider>
        );
      }

      const { setProps } = await render(<Test showFirst />);
      await hover('One');
      await tick(100);
      expect(screen.getByRole('button', { name: 'One' })).toHaveAttribute('data-popup-open');

      await setProps({ showFirst: false });
      expect(screen.queryByRole('button', { name: 'One' })).toBe(null);
      const second = screen.getByRole('button', { name: 'Two' });
      await hover('Two');
      await tick(99);
      expect(second).not.toHaveAttribute('data-popup-open');
      await tick(1);
      expect(second).toHaveAttribute('data-popup-open');
    });

    it.each([
      { name: 'opens immediately', elapsed: 399, instant: true },
      { name: 'waits for the delay', elapsed: 400, instant: false },
    ])('$name $elapsed ms after the last closed tooltip unmounts', async ({ elapsed, instant }) => {
      const { setProps } = await render(<GroupedTooltips names={['One', 'Two']} />);

      await hover('One');
      await tick(100);
      expect(screen.getByText('Content One')).toBeInTheDocument();
      await unhover('One');
      await tick(0);
      expect(screen.queryByText('Content One')).toBe(null);

      await setProps({ names: ['Two'] });
      await tick(elapsed);
      await hover('Two');
      await tick(0);
      expect(screen.queryByText('Content Two') !== null).toBe(instant);
      await tick(100);
      expect(screen.getByText('Content Two')).toBeInTheDocument();
    });

    it.skipIf(!React.Activity)(
      'waits for the opening delay after an Activity hides the provider during its timeout',
      async () => {
        const { setProps } = await render(
          <React.Activity mode="visible">
            <TwoTooltips timeout={400} />
          </React.Activity>,
        );

        await hover('One');
        await tick(100);
        expect(screen.getByText('Content One')).toBeInTheDocument();
        await unhover('One');
        await tick(0);
        expect(screen.queryByText('Content One')).toBe(null);

        await setProps({ mode: 'hidden' });
        expect(screen.queryByRole('button', { name: 'Two' })).toBe(null);
        await tick(1);
        await setProps({ mode: 'visible' });

        await hover('Two');
        await tick(99);
        expect(screen.queryByText('Content Two')).toBe(null);
        await tick(1);
        expect(screen.getByText('Content Two')).toBeInTheDocument();
      },
    );

    it('marks a tooltip opened from an adjacent one as instant until the group resets in Strict Mode', async () => {
      await render(
        <React.StrictMode>
          <GroupedTooltips names={['One', 'Two']} />
        </React.StrictMode>,
      );

      await hover('One');
      await tick(100);
      expect(screen.getByTestId('popup-One')).not.toHaveAttribute('data-instant');

      await unhover('One');
      await hover('Two');
      await tick(0);
      expect(screen.getByTestId('popup-Two')).toHaveAttribute('data-instant', 'delay');

      await unhover('Two');
      await tick(400);

      await hover('Two');
      await tick(100);
      expect(screen.getByTestId('popup-Two')).not.toHaveAttribute('data-instant');
    });

    it('requires the full delay again once the timeout elapses', async () => {
      await render(<TwoTooltips timeout={400} />);

      const first = screen.getByRole('button', { name: 'One' });
      const second = screen.getByRole('button', { name: 'Two' });

      fireEvent.mouseEnter(first);
      fireEvent.mouseMove(first);
      await flushMicrotasks();
      await tick(100);

      expect(screen.queryByText('Content One')).not.toBe(null);

      fireEvent.mouseLeave(first);
      await flushMicrotasks();
      await tick(400);

      fireEvent.mouseEnter(second);
      fireEvent.mouseMove(second);
      await flushMicrotasks();

      expect(screen.queryByText('Content Two')).toBe(null);

      await tick(100);

      expect(screen.queryByText('Content Two')).not.toBe(null);
    });
  });
});
