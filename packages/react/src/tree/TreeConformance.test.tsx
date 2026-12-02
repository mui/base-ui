import * as React from 'react';
import { describe } from 'vitest';
import { createRenderer, describeConformance } from '#test-utils';
import { Tree } from '.';

/**
 * Conformance for every rendering `Tree.*` part: `render`-prop merging, the
 * `className` callback, ref forwarding and prop spreading. One file rather than
 * one per part, because almost every part needs the same `Tree.Root` +
 * `Tree.List` + `Tree.Item` scaffolding around it.
 *
 * `Tree.Root`, `Tree.FilterProvider` and `Tree.ControlProvider` are absent on
 * purpose: they render no element of their own.
 */
// A single root row, so a part rendered through the list callback appears
// exactly once — conformance looks the element up by a shared test id.
const ITEMS = [{ id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }] }];

/** The list callback that renders `node` for the one root row and nothing else. */
function onlyRootRow(node: React.ReactNode) {
  return (item: { id: string }) => (item.id === 'a' ? node : null);
}

describe('Tree conformance', () => {
  const { render } = createRenderer();

  /** Render `node` as the only child of an item row. */
  function renderInItem(node: React.ReactNode, rootProps?: object) {
    return render(
      <Tree.Root items={ITEMS} {...rootProps}>
        <Tree.List>{onlyRootRow(<Tree.Item itemId="a">{node}</Tree.Item>)}</Tree.List>
      </Tree.Root>,
    );
  }

  /** Render `node` as the only child of the cell of an item row, in a root with controls. */
  function renderInCell(node: React.ReactNode, rootProps?: object) {
    return render(
      <Tree.ControlProvider>
        <Tree.Root items={ITEMS} {...rootProps}>
          <Tree.List>
            {onlyRootRow(
              <Tree.Item itemId="a">
                <Tree.Cell>{node}</Tree.Cell>
              </Tree.Item>,
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );
  }

  describe('<Tree.List />', () => {
    describeConformance(<Tree.List>{() => null}</Tree.List>, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(<Tree.Root items={ITEMS}>{node}</Tree.Root>);
      },
    }));
  });

  describe('<Tree.Group />', () => {
    describeConformance(<Tree.Group />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.Root items={[]}>
            <Tree.List>{node}</Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.GroupLabel />', () => {
    describeConformance(<Tree.GroupLabel />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.Root items={[]}>
            <Tree.List>
              <Tree.Group>{node}</Tree.Group>
            </Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  // With controls, the label is a row with a header in it.
  describe('<Tree.GroupLabel /> with Tree.ControlProvider', () => {
    describeConformance(<Tree.GroupLabel />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.ControlProvider>
            <Tree.Root items={[]}>
              <Tree.List>
                <Tree.Group>{node}</Tree.Group>
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );
      },
    }));
  });

  describe('<Tree.Label />', () => {
    describeConformance(<Tree.Label />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.Root items={[]}>
            {node}
            <Tree.List>{() => null}</Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.Empty />', () => {
    describeConformance(<Tree.Empty />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        // Rendered only when the tree has no items.
        return render(
          <Tree.Root items={[]}>
            <Tree.List>{() => null}</Tree.List>
            {node}
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.Status />', () => {
    describeConformance(<Tree.Status />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(<Tree.Root items={ITEMS}>{node}</Tree.Root>);
      },
    }));
  });

  describe('<Tree.Input />', () => {
    describeConformance(<Tree.Input />, () => ({
      refInstanceof: window.HTMLInputElement,
      render(node) {
        return render(
          <Tree.FilterProvider>
            <Tree.Root items={ITEMS}>{node}</Tree.Root>
          </Tree.FilterProvider>,
        );
      },
    }));
  });

  describe('<Tree.Clear />', () => {
    describeConformance(<Tree.Clear />, () => ({
      refInstanceof: window.HTMLButtonElement,
      button: true,
      render(node) {
        // Rendered only while the query is not empty.
        return render(
          <Tree.FilterProvider defaultValue="a">
            <Tree.Root items={ITEMS}>{node}</Tree.Root>
          </Tree.FilterProvider>,
        );
      },
    }));
  });

  describe('<Tree.Item />', () => {
    describeConformance(<Tree.Item itemId="a" />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.Root items={ITEMS}>
            <Tree.List>{onlyRootRow(node)}</Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.ItemExpansionTrigger />', () => {
    describeConformance(<Tree.ItemExpansionTrigger />, () => ({
      refInstanceof: window.HTMLButtonElement,
      testRenderPropWith: 'button',
      button: true,
      render(node) {
        return renderInItem(node);
      },
    }));
  });

  describe('<Tree.ItemGroupIndicator />', () => {
    describeConformance(<Tree.ItemGroupIndicator />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render(node) {
        return renderInItem(node);
      },
    }));
  });

  describe('<Tree.ItemIndentGuide />', () => {
    describeConformance(<Tree.ItemIndentGuide />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      // One guide per ancestor level, so a root row renders none: put it on the
      // nested child instead.
      render(node) {
        return render(
          <Tree.Root items={ITEMS} defaultExpandedItems={['a']}>
            <Tree.List>
              {(item: { id: string }) =>
                item.id === 'a1' ? <Tree.Item itemId="a1">{node}</Tree.Item> : null
              }
            </Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.CheckboxItem />', () => {
    describeConformance(<Tree.CheckboxItem itemId="a" />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.Root items={ITEMS} multiple="opt-in">
            <Tree.List>{onlyRootRow(node)}</Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.CheckboxItemIndicator />', () => {
    describeConformance(<Tree.CheckboxItemIndicator keepMounted />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render(node) {
        return render(
          <Tree.Root items={ITEMS} multiple="opt-in">
            <Tree.List>
              {onlyRootRow(<Tree.CheckboxItem itemId="a">{node}</Tree.CheckboxItem>)}
            </Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.LinkItem />', () => {
    describeConformance(<Tree.LinkItem itemId="a" href="#a" />, () => ({
      refInstanceof: window.HTMLAnchorElement,
      testRenderPropWith: 'a',
      render(node) {
        return render(
          <Tree.Root items={ITEMS}>
            <Tree.List>{onlyRootRow(node)}</Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.Cell />', () => {
    describeConformance(<Tree.Cell />, () => ({
      refInstanceof: window.HTMLDivElement,
      testRenderPropWith: 'div',
      render(node) {
        return render(
          <Tree.ControlProvider>
            <Tree.Root items={ITEMS}>
              <Tree.List>{onlyRootRow(<Tree.Item itemId="a">{node}</Tree.Item>)}</Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );
      },
    }));
  });

  describe('<Tree.CellButton />', () => {
    describeConformance(<Tree.CellButton />, () => ({
      refInstanceof: window.HTMLButtonElement,
      testRenderPropWith: 'button',
      render: (node) => renderInCell(node),
    }));
  });

  describe('<Tree.CellInput />', () => {
    describeConformance(<Tree.CellInput />, () => ({
      refInstanceof: window.HTMLInputElement,
      testRenderPropWith: 'input',
      render: (node) => renderInCell(node),
    }));
  });

  describe('<Tree.CellLink />', () => {
    describeConformance(<Tree.CellLink />, () => ({
      refInstanceof: window.HTMLAnchorElement,
      testRenderPropWith: 'a',
      render: (node) => renderInCell(node),
    }));
  });

  describe('<Tree.CellControl />', () => {
    describeConformance(<Tree.CellControl />, () => ({
      refInstanceof: window.HTMLDivElement,
      render: (node) => renderInCell(node),
    }));
  });

  describe('<Tree.RowCheckbox />', () => {
    describeConformance(<Tree.RowCheckbox />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render: (node) => renderInCell(node, { multiple: 'opt-in' }),
    }));
  });

  describe('<Tree.RowCheckboxIndicator />', () => {
    describeConformance(<Tree.RowCheckboxIndicator keepMounted />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render: (node) =>
        renderInCell(<Tree.RowCheckbox>{node}</Tree.RowCheckbox>, { multiple: 'opt-in' }),
    }));
  });
});
