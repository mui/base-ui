import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import { platform } from '@base-ui/utils/platform';
import { isJSDOM } from '@base-ui/utils/testUtils';
import type { createRenderer } from './createRenderer';

interface Config {
  render: ReturnType<typeof createRenderer>['render'];
  group: (children: React.ReactNode, style?: React.CSSProperties) => React.ReactElement;
  item: (
    id: string,
    props: {
      'data-testid': string;
      autoFocus: boolean;
      disabled: boolean;
      hidden: boolean;
    },
  ) => React.ReactElement;
  focusableWhenDisabled?: boolean;
}

const states = ['available', 'disabled', 'hidden', 'removed'] as const;
type State = (typeof states)[number];
const ids = ['a', 'b', 'c'];

function tabStops() {
  return ids.filter((id) => screen.queryByTestId(id)?.tabIndex === 0);
}

export function compositeTabStopTests({
  render,
  group,
  item,
  focusableWhenDisabled = false,
}: Config) {
  function renderItem(id: string, state: State, autoFocus = false) {
    if (state === 'removed') {
      return null;
    }
    return (
      <React.Fragment key={id}>
        {item(id, {
          'data-testid': id,
          autoFocus,
          disabled: state === 'disabled',
          hidden: state === 'hidden',
        })}
      </React.Fragment>
    );
  }

  describe.skipIf(isJSDOM)('composite tab stop', () => {
    const tab = platform.engine.webkit ? '{Alt>}{Tab}{/Alt}' : '{Tab}';
    async function press(keys: string) {
      const { userEvent } = await import('vitest/browser');
      // eslint-disable-next-line testing-library/no-unnecessary-act
      await act(async () => {
        await userEvent.keyboard(keys);
      });
    }

    function Group({
      items,
      order = ids,
      style,
    }: {
      items: State[];
      order?: string[];
      style?: React.CSSProperties;
    }) {
      return group(
        order.map((id) => renderItem(id, items[ids.indexOf(id)])),
        style,
      );
    }

    function eligibleItems(items: State[]) {
      return ids.filter(
        (_, i) => items[i] === 'available' || (focusableWhenDisabled && items[i] === 'disabled'),
      );
    }

    // Exercise both directions of every pair of three-item configurations. Keep the same
    // instance for the whole row so removing everything also tests recovery on repopulation.
    const combinations = states.flatMap((a) => states.flatMap((b) => states.map((c) => [a, b, c])));
    it.each(combinations.map((items, index) => ({ name: items.join(', '), items, index })))(
      'maintains a single tab stop when possible from and back to [$name]',
      async ({ items, index }) => {
        const { setProps } = await render(<Group items={items} />, { strict: false });
        // Earlier rows already tested this pair in both directions.
        for (const next of combinations.slice(index)) {
          for (const [from, target] of [
            [items, next],
            [next, items],
          ]) {
            const step = `[${from.join(', ')}] → [${target.join(', ')}]`;
            // Each update has to commit before the next one.
            // eslint-disable-next-line no-await-in-loop
            await setProps({ items: target });
            const stops = tabStops();
            const eligible = eligibleItems(target);
            // If nothing is available, a single item may retain tabIndex=0.
            expect(stops.length, step).toBeLessThanOrEqual(1);
            expect(
              eligible.length === 0 || eligible.includes(stops[0]),
              `${step}, tab stops [${stops}]`,
            ).toBe(true);
          }
        }
      },
    );

    it.each([
      { name: 'visible group', hidden: false, display: 'block' },
      { name: 'visible boxless group', hidden: false, display: 'contents' },
      { name: 'hidden group', hidden: true, display: 'block' },
      { name: 'hidden boxless group', hidden: true, display: 'contents' },
    ])(
      'keeps a usable tab stop through successive reorders and availability changes in a $name',
      async ({ hidden, display }) => {
        function App({ items, order }: { items: State[]; order: string[] }) {
          return (
            <React.Fragment>
              <button>Before</button>
              <div data-testid="wrapper" hidden={hidden}>
                <Group items={items} order={order} style={{ display }} />
              </div>
              <button>After</button>
            </React.Fragment>
          );
        }
        const { setProps } = await render(
          <App items={['available', 'available', 'available']} order={ids} />,
          {
            strict: false,
          },
        );
        expect(tabStops()).toEqual(['a']);
        // Keep the same group mounted throughout. Rotate the keyed items so that DOM
        // positions change independently of which items are available.
        const wrapper = screen.getByTestId('wrapper');
        const before = screen.getByText('Before');
        const after = screen.getByText('After');
        let order = ids;
        for (const items of combinations) {
          // eslint-disable-next-line no-await-in-loop
          await act(async () => before.focus());
          order = [order[1], order[2], order[0]];
          // eslint-disable-next-line no-await-in-loop
          await setProps({ items, order });
          // Reveal without rendering the items again, like a kept-mounted popup.
          wrapper.hidden = false;
          const eligible = eligibleItems(items);
          const stops = tabStops();
          const step = `order ${order.join(', ')} with [${items.join(', ')}]`;
          expect(stops.length, step).toBeLessThanOrEqual(1);
          expect(
            eligible.length === 0 || eligible.includes(stops[0]),
            `${step}, tab stops [${stops}]`,
          ).toBe(true);
          const destination = eligible.length ? screen.getByTestId(stops[0]) : after;
          // eslint-disable-next-line no-await-in-loop
          await press(tab);
          expect(destination, step).toHaveFocus();
          wrapper.hidden = hidden;
        }
      },
    );

    it('keeps focus and the tab stop when a sibling becomes disabled', async () => {
      function App({ disabled }: { disabled: boolean }) {
        return (
          <React.Fragment>
            <button>Before</button>
            <Group items={['available', 'available', disabled ? 'disabled' : 'available']} />
            <button>After</button>
          </React.Fragment>
        );
      }

      const { setProps } = await render(<App disabled={false} />, { strict: false });
      await act(async () => screen.getByText('Before').focus());
      await press(tab);
      await press('{ArrowRight}');
      const focused = screen.getByTestId('b');
      expect(focused).toHaveFocus();
      expect(tabStops()).toEqual(['b']);

      await setProps({ disabled: true });
      expect(focused).toHaveFocus();
      expect(tabStops()).toEqual(['b']);
      await press(tab);
      expect(screen.getByText('After')).toHaveFocus();
      await press(`{Shift>}${tab}{/Shift}`);
      expect(focused).toHaveFocus();
    });

    it.each([
      { name: 'visibility: hidden', visibility: true, display: 'block' },
      { name: 'display: none', visibility: false, display: 'block' },
      {
        name: 'display: contents inside a hidden ancestor',
        visibility: false,
        display: 'contents',
      },
    ])('preserves manual navigation across $name', async ({ visibility, display }) => {
      function App({ hidden }: { hidden: boolean }) {
        return (
          <React.Fragment>
            <button>Before</button>
            <div
              hidden={hidden && !visibility}
              style={{ visibility: hidden && visibility ? 'hidden' : undefined }}
            >
              <Group items={['available', 'available', 'available']} style={{ display }} />
            </div>
            <button>After</button>
          </React.Fragment>
        );
      }

      const { setProps } = await render(<App hidden={false} />, { strict: false });
      await act(async () => screen.getByText('Before').focus());
      await press(tab);
      expect(screen.getByTestId('a')).toHaveFocus();
      await press('{ArrowRight}');
      expect(screen.getByTestId('b')).toHaveFocus();
      await press(tab);
      expect(screen.getByText('After')).toHaveFocus();
      expect(tabStops()).toEqual(['b']);

      await setProps({ hidden: true });
      expect(screen.getByTestId('b').tabIndex).toBe(0);
      expect(screen.getByText('After')).toHaveFocus();
      await setProps({ hidden: false });
      expect(tabStops()).toEqual(['b']);
      await press(`{Shift>}${tab}{/Shift}`);
      expect(screen.getByTestId('b')).toHaveFocus();
      await press('{ArrowLeft}');
      expect(screen.getByTestId('a')).toHaveFocus();
    });

    it.each([
      { name: 'visible', visibility: 'visible' },
      { name: 'hidden', visibility: 'hidden' },
    ] as const)(
      'recovers when only one item at a time renders under visibility: $name',
      async ({ visibility }) => {
        const setVisible: Record<string, (visible: boolean) => void> = {};
        function Item({ id }: { id: string }) {
          const [visible, set] = React.useState(id === 'a');
          setVisible[id] = set;
          return (
            <div style={{ visibility: visible ? 'visible' : 'hidden' }}>
              {renderItem(id, 'available')}
            </div>
          );
        }
        await render(
          <React.Fragment>
            <button>Before</button>
            {group(
              ids.map((id) => <Item key={id} id={id} />),
              { visibility },
            )}
            <button>After</button>
          </React.Fragment>,
          { strict: false },
        );
        const before = screen.getByText('Before');
        await act(async () => before.focus());
        await press(tab);
        expect(screen.getByTestId('a')).toHaveFocus();
        await act(async () => before.focus());
        await act(async () => setVisible.a(false));
        await press(tab);
        expect(screen.getByText('After')).toHaveFocus();

        for (const id of ['c', 'b', 'a']) {
          // Only the revealed item renders. The old tab stop can't correct itself.
          // eslint-disable-next-line no-await-in-loop
          await act(async () => setVisible[id](true));
          expect(tabStops()).toEqual([id]);
          // eslint-disable-next-line no-await-in-loop
          await press(`{Shift>}${tab}{/Shift}`);
          expect(screen.getByTestId(id)).toHaveFocus();
          // eslint-disable-next-line no-await-in-loop
          await press(tab);
          expect(screen.getByText('After')).toHaveFocus();
          // eslint-disable-next-line no-await-in-loop
          await act(async () => setVisible[id](false));
        }
      },
    );

    it.each([
      { name: 'hidden', state: 'hidden' },
      { name: 'disabled', state: 'disabled' },
    ] as const)(
      'navigates from a newly focused item when the previous tab stop becomes $name',
      async ({ state }) => {
        function AutoFocusGroup({ changed }: { changed: boolean }) {
          return (
            <React.Fragment>
              <button>Before</button>
              {group([
                changed && renderItem('c', 'available', true),
                renderItem('a', changed ? state : 'available'),
                renderItem('b', 'available'),
              ])}
              <button>After</button>
            </React.Fragment>
          );
        }

        const { setProps } = await render(<AutoFocusGroup changed={false} />, { strict: false });
        await act(async () => screen.getByText('Before').focus());
        await press(tab);
        expect(screen.getByTestId('a')).toHaveFocus();
        await press(tab);
        expect(screen.getByText('After')).toHaveFocus();

        await setProps({ changed: true });
        const added = screen.getByTestId('c');
        expect(added).toHaveFocus();
        expect(added.tabIndex).toBe(0);

        await press('{ArrowRight}');
        const next = screen.getByTestId(state === 'disabled' && focusableWhenDisabled ? 'a' : 'b');
        expect(next).toHaveFocus();
        expect(next.tabIndex).toBe(0);
        await press(tab);
        expect(screen.getByText('After')).toHaveFocus();
        await press(`{Shift>}${tab}{/Shift}`);
        expect(next).toHaveFocus();
        await press('{ArrowLeft}');
        expect(added).toHaveFocus();
      },
    );
  });
}
