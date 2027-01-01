import * as React from 'react';
import { expect, vi, describe, beforeEach, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import {
  createRenderer,
  createDOMRect,
  setElementClientHeight,
  TestListItem,
  createVirtualizerItems as createItems,
} from '#test-utils';
import type { VirtualizerTestItem as TestItem } from '#test-utils';
import { Virtualizer } from './Virtualizer';
import { createVirtualizerRegistry, useVirtualizerItem, VirtualizerHostProvider } from './host';
import type {
  VirtualizerHost,
  VirtualizerHostState,
  VirtualizerRegistration,
  VirtualizerRegistry,
} from './host';
import type { VirtualizerItemMetadata } from './types';

/**
 * A host assembled from the public contract alone, so each test can place parts around the
 * virtualizer the way a host author would.
 */
function Host(props: {
  children: React.ReactNode;
  groups?: VirtualizerHostState['groups'];
  items: readonly TestItem[];
  registry?: VirtualizerRegistry;
  rendersItemPart?: boolean;
}) {
  const { children, groups, items, rendersItemPart = true } = props;
  const ownRegistry = React.useRef(createVirtualizerRegistry()).current;
  const registry = props.registry ?? ownRegistry;
  const host = React.useMemo<VirtualizerHost>(
    () => ({ componentName: 'TestList', registry, rendersItemPart }),
    [registry, rendersItemPart],
  );
  const state = React.useMemo<VirtualizerHostState>(
    () => ({ activeIndex: null, groups, items }),
    [groups, items],
  );

  return (
    <VirtualizerHostProvider host={host} state={state}>
      {children}
    </VirtualizerHostProvider>
  );
}

function renderVirtualizer(renderItem: (item: TestItem, index: number) => React.ReactElement) {
  return (
    <Virtualizer<TestItem>
      estimatedItemHeight={20}
      getItemKey={(item) => item.label}
      render={<div ref={setElementClientHeight(60)} />}
    >
      {renderItem}
    </Virtualizer>
  );
}

function collectWarnings(warnSpy: { mock: { calls: unknown[][] } }) {
  return warnSpy.mock.calls.map((args) => String(args[0])).join('\n');
}

describe('<Virtualizer /> host contract', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function mockRect(
      this: HTMLElement,
    ) {
      return createDOMRect({ height: this.hasAttribute('data-row-index') ? 20 : 60, width: 200 });
    });
  });

  it("keeps a row's metadata from an item part of a list nested in the row", async () => {
    const seen: Array<VirtualizerItemMetadata | undefined> = [];

    function NestedItemPart() {
      seen.push(useVirtualizerItem());
      return null;
    }

    await render(
      <Host items={createItems(3)}>
        {renderVirtualizer((item) => (
          <TestListItem>
            {item.label}
            <VirtualizerHostProvider host={undefined} state={undefined}>
              <NestedItemPart />
            </VirtualizerHostProvider>
          </TestListItem>
        ))}
      </Host>,
    );

    expect(await screen.findByText('Item 1')).not.toBe(null);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((metadata) => metadata === undefined)).toBe(true);
  });

  it('warns about an item part rendered outside the virtualizer', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await render(
        <Host items={createItems(3)}>
          <TestListItem>static</TestListItem>
          {renderVirtualizer((item) => (
            <TestListItem>{item.label}</TestListItem>
          ))}
        </Host>,
      );

      expect(collectWarnings(warnSpy)).toContain(
        'must not render static <TestList.Item> elements alongside',
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('warns about an item part rendered after the virtualizer mounted', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    function Test(props: { withStaticItem: boolean }) {
      return (
        <Host items={createItems(3)}>
          {renderVirtualizer((item) => (
            <TestListItem>{item.label}</TestListItem>
          ))}
          {props.withStaticItem && <TestListItem>static</TestListItem>}
        </Host>
      );
    }

    try {
      const { setProps } = await render(<Test withStaticItem={false} />);
      expect(collectWarnings(warnSpy)).not.toContain('must not render static');

      await setProps({ withStaticItem: true });

      expect(collectWarnings(warnSpy)).toContain(
        'must not render static <TestList.Item> elements alongside',
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('warns when an item renderer returns no item part', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await render(
        <Host items={createItems(3)}>
          {renderVirtualizer((item) => (
            <div>{item.label}</div>
          ))}
        </Host>,
      );

      expect(collectWarnings(warnSpy)).toContain('must render exactly one <TestList.Item>');
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('checks nothing for a host whose rows are plain elements', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await render(
        <Host items={createItems(3)} rendersItemPart={false}>
          <Virtualizer<TestItem>
            estimatedItemHeight={20}
            getItemKey={(item) => item.label}
            render={<div ref={setElementClientHeight(60)} />}
          >
            {(item, _index, itemProps) => <div {...itemProps}>{item.label}</div>}
          </Virtualizer>
        </Host>,
      );

      expect(await screen.findByText('Item 1')).toHaveAttribute('aria-posinset', '1');
      expect(collectWarnings(warnSpy)).not.toContain('must render exactly one');
    } finally {
      warnSpy.mockRestore();
    }
  });

  describe('registration', () => {
    it('tells the host whenever the registration changes, and what it is', async () => {
      const registry = createVirtualizerRegistry();
      const changes: Array<VirtualizerRegistration | null> = [];
      registry.onVirtualizerChange = (virtualizer) => changes.push(virtualizer);

      function Test(props: { enabled: boolean; mounted: boolean }) {
        return (
          <Host items={createItems(3)} registry={registry}>
            {props.mounted && (
              <Virtualizer<TestItem>
                enabled={props.enabled}
                estimatedItemHeight={20}
                getItemKey={(item) => item.label}
                render={<div data-testid="scrollport" ref={setElementClientHeight(60)} />}
              >
                {(item) => <TestListItem>{item.label}</TestListItem>}
              </Virtualizer>
            )}
          </Host>
        );
      }

      const { setProps } = await render(<Test enabled mounted />);

      expect(changes.at(-1)?.enabled).toBe(true);
      expect(registry.virtualizer).toBe(changes.at(-1));
      expect(registry.virtualizer?.getScrollElement()).toBe(screen.getByTestId('scrollport'));

      await setProps({ enabled: false });
      expect(changes.at(-1)?.enabled).toBe(false);

      await setProps({ mounted: false });
      expect(changes.at(-1)).toBe(null);
      expect(registry.virtualizer).toBe(null);
    });

    it.each([
      { name: 'an item', nestedInHeader: false },
      { name: 'a group header', nestedInHeader: true },
    ])('ignores a virtualizer with its own items nested in $name', async ({ nestedInHeader }) => {
      const registry = createVirtualizerRegistry();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const items = createItems(3);

      function Test(props: { withNested: boolean }) {
        const nested = props.withNested && (
          <Virtualizer<number> items={[1, 2, 3]} render={<div ref={setElementClientHeight(60)} />}>
            {(item, _index, itemProps) => <div {...itemProps}>{`Nested ${item}`}</div>}
          </Virtualizer>
        );

        return (
          <Host groups={nestedInHeader ? [{ items }] : undefined} items={items} registry={registry}>
            <Virtualizer<TestItem>
              estimatedItemHeight={20}
              getItemKey={(item) => item.label}
              render={<div data-testid="scrollport" ref={setElementClientHeight(60)} />}
              renderGroupHeader={nestedInHeader ? () => <div>Header {nested}</div> : undefined}
            >
              {(item, index) => (
                <TestListItem>
                  {item.label}
                  {!nestedInHeader && index === 0 && nested}
                </TestListItem>
              )}
            </Virtualizer>
          </Host>
        );
      }

      try {
        const { setProps } = await render(<Test withNested />);
        expect(await screen.findByText('Nested 1')).not.toBe(null);
        const scrollport = screen.getByTestId('scrollport');
        expect(registry.virtualizer?.getScrollElement()).toBe(scrollport);

        await setProps({ withNested: false });
        expect(screen.queryByText('Nested 1')).toBe(null);
        expect(registry.virtualizer?.getScrollElement()).toBe(scrollport);
        expect(collectWarnings(warnSpy)).toBe('');
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('keeps the collection ARIA in the table layout for a host that does not decline it', async () => {
      await render(
        <Host items={createItems(3)} rendersItemPart={false}>
          <div ref={setElementClientHeight(60)} style={{ height: 60, overflowY: 'auto' }}>
            <table>
              <Virtualizer<TestItem>
                estimatedItemHeight={20}
                getItemKey={(item) => item.label}
                layout="table"
              >
                {(item, _index, itemProps) => (
                  <tr {...itemProps}>
                    <td>{item.label}</td>
                  </tr>
                )}
              </Virtualizer>
            </table>
          </div>
        </Host>,
      );

      const row = (await screen.findByText('Item 2')).closest('tr');
      expect(row).toHaveAttribute('aria-posinset', '2');
      expect(row).toHaveAttribute('aria-setsize', '3');
    });

    it('does not claim the scroll position for a table it cannot window', async () => {
      const registry = createVirtualizerRegistry();
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      try {
        await render(
          <Host items={createItems(3)} registry={registry}>
            {/* No element around the table scrolls, so there is nothing to window against. */}
            <table>
              <Virtualizer<TestItem>
                estimatedItemHeight={20}
                getItemKey={(item) => item.label}
                layout="table"
              >
                {(item, _index, itemProps) => (
                  <tr {...itemProps}>
                    <td>{item.label}</td>
                  </tr>
                )}
              </Virtualizer>
            </table>
          </Host>,
        );

        expect(await screen.findByText('Item 3')).not.toBe(null);
        expect(registry.virtualizer?.enabled).toBe(false);
      } finally {
        warnSpy.mockRestore();
      }
    });
  });
});
