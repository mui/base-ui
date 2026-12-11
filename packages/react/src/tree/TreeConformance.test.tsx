import * as React from 'react';
import { describe } from 'vitest';
import { act } from '@mui/internal-test-utils';
import { createRenderer, describeConformance } from '#test-utils';
import { TreeStoreTap } from '#test-utils/TreeStoreTap';
import { Tree } from '.';
import type { TreeStore } from './store/TreeStore';

/**
 * Conformance for every rendering `Tree.*` part: `render`-prop merging, the
 * `className` callback, ref forwarding and prop spreading. One file rather than
 * one per part, because almost every part needs the same `Tree.Root` +
 * `Tree.List` + `Tree.Item` scaffolding around it.
 *
 * `Tree.Root`, `Tree.FilterProvider` and `Tree.ActionProvider` are absent on
 * purpose: they render no element of their own.
 */
// A single root row, so a part rendered through the list callback appears
// exactly once — conformance looks the element up by a shared test id.
const ITEMS = [{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }];

/** The list callback that renders `node` for the one root row and nothing else. */
function onlyRootRow(node: React.ReactNode) {
  return (item: { value: string }) => (item.value === 'a' ? node : null);
}

describe('Tree conformance', () => {
  const { render } = createRenderer();

  /** Render `node` as the only child of an item row. */
  function renderInItem(node: React.ReactNode, rootProps?: object) {
    return render(
      <Tree.Root items={ITEMS} {...rootProps}>
        <Tree.List>{onlyRootRow(<Tree.Item value="a">{node}</Tree.Item>)}</Tree.List>
      </Tree.Root>,
    );
  }

  /** Render `node` after the summary of an item row, in a root with controls. */
  function renderInRow(node: React.ReactNode) {
    return render(
      <Tree.ActionProvider>
        <Tree.Root items={ITEMS}>
          <Tree.List>
            {onlyRootRow(
              <Tree.Item value="a">
                <Tree.Summary>A</Tree.Summary>
                {node}
              </Tree.Item>,
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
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
  describe('<Tree.GroupLabel /> with Tree.ActionProvider', () => {
    describeConformance(<Tree.GroupLabel />, () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Tree.ActionProvider>
            <Tree.Root items={[]}>
              <Tree.List>
                <Tree.Group>{node}</Tree.Group>
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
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

  describe('<Tree.GroupTransition />', () => {
    describeConformance(<Tree.GroupTransition />, () => ({
      refInstanceof: window.HTMLDivElement,
      // Rendered only while its group animates, so the row expands and its group
      // stays mid-transition.
      async render(node) {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const storeRef = React.createRef<TreeStore | null>();
        const view = await render(
          <Tree.Root items={ITEMS} actionsRef={actionsRef}>
            <TreeStoreTap storeRef={storeRef} />
            <Tree.List>
              {onlyRootRow(
                <React.Fragment>
                  <Tree.Item value="a" />
                  {node}
                </React.Fragment>,
              )}
            </Tree.List>
          </Tree.Root>,
        );
        storeRef.current!.expansion.completeGroupTransition = () => {};
        act(() => actionsRef.current!.setItemExpansion('a', true));
        return view;
      },
    }));
  });

  describe('<Tree.Item />', () => {
    describeConformance(<Tree.Item value="a" />, () => ({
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
          <Tree.Root items={ITEMS} defaultExpandedValue={['a']}>
            <Tree.List>
              {(item: { value: string }) =>
                item.value === 'a1' ? <Tree.Item value="a1">{node}</Tree.Item> : null
              }
            </Tree.List>
          </Tree.Root>,
        );
      },
    }));
  });

  describe('<Tree.Checkbox />', () => {
    describeConformance(<Tree.Checkbox />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render: (node) => renderInItem(node, { multiple: 'opt-in' }),
    }));
  });

  describe('<Tree.CheckboxIndicator />', () => {
    describeConformance(<Tree.CheckboxIndicator keepMounted />, () => ({
      refInstanceof: window.HTMLSpanElement,
      testRenderPropWith: 'span',
      render: (node) => renderInItem(<Tree.Checkbox>{node}</Tree.Checkbox>, { multiple: 'opt-in' }),
    }));
  });

  describe('<Tree.Summary />', () => {
    describeConformance(<Tree.Summary />, () => ({
      refInstanceof: window.HTMLDivElement,
      testRenderPropWith: 'div',
      render: (node) => renderInItem(node),
    }));
  });

  describe('<Tree.Action />', () => {
    describeConformance(<Tree.Action />, () => ({
      refInstanceof: window.HTMLDivElement,
      testRenderPropWith: 'div',
      render: (node) => renderInRow(node),
    }));
  });

  describe('<Tree.LinkAction />', () => {
    describeConformance(<Tree.LinkAction href="#a" />, () => ({
      refInstanceof: window.HTMLAnchorElement,
      testRenderPropWith: 'a',
      render: (node) =>
        render(
          <Tree.ActionProvider>
            <Tree.Root items={ITEMS}>
              <Tree.List>
                {onlyRootRow(
                  <Tree.Item value="a">
                    <Tree.Summary>{node}</Tree.Summary>
                  </Tree.Item>,
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
        ),
    }));
  });
});
