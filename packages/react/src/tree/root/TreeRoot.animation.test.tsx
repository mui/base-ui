import * as React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, fireEvent, waitFor, within, act } from '@mui/internal-test-utils';
import { isJSDOM, waitSingleFrame } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { TreeStoreTap } from '#test-utils/TreeStoreTap';
import { Tree } from '..';
import type { TreeStore } from '../store/TreeStore';

const ITEMS = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      { value: 'cover-letter', label: 'Cover Letter.docx' },
    ],
  },
  { value: 'photos', label: 'Photos' },
  { value: 'music', label: 'Music' },
];

describeTree('Tree.List group transitions', ({ renderElement, parts }) => {
  function AnimatedTree(props: { expandedValue?: readonly string[] | undefined } = {}) {
    return (
      <parts.Root items={ITEMS} expandedValue={props.expandedValue}>
        <parts.List aria-label="Files">
          {(item: any) => (
            <React.Fragment>
              <parts.Item value={item.value} data-testid={`item-${item.value}`}>
                <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
                {item.label}
              </parts.Item>
              <Tree.GroupTransition
                className="TestGroupTransition"
                data-testid={`gt-${item.value}`}
              />
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>
    );
  }

  it('creates transition wrappers for bulk expansion and collapse', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<(typeof ITEMS)[number]>>();
    await renderElement(
      <parts.Root items={ITEMS} actionsRef={actionsRef}>
        <parts.List aria-label="Files">
          {(item) => (
            <React.Fragment>
              <parts.Item value={item.value} data-testid={`item-${item.value}`}>
                <Tree.ItemExpansionTrigger />
                {item.label}
              </parts.Item>
              <Tree.GroupTransition data-testid={`gt-${item.value}`} />
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>,
    );

    act(() => {
      void actionsRef.current!.expandAll();
    });
    expect(screen.getByTestId('gt-documents')).toHaveAttribute('data-starting-style');
    expect(screen.getByTestId('gt-documents')).toHaveAttribute('data-expanding');

    act(() => actionsRef.current!.collapseAll());
    expect(screen.getByTestId('gt-documents')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('gt-documents')).toHaveAttribute('data-collapsing');
    expect(screen.getByTestId('gt-documents')).not.toHaveAttribute('data-expanding');
  });

  it('creates only the top-level transition when nested items collapse together', async () => {
    const items = [
      {
        value: 'parent',
        label: 'Parent',
        children: [
          {
            value: 'child',
            label: 'Child',
            children: [{ value: 'grandchild', label: 'Grandchild' }],
          },
        ],
      },
    ];
    const actionsRef = React.createRef<Tree.Root.Actions<(typeof items)[number]>>();
    const storeRef = React.createRef<TreeStore | null>();

    await renderElement(
      <parts.Root items={items} actionsRef={actionsRef} defaultExpandedValue={['parent', 'child']}>
        <TreeStoreTap storeRef={storeRef} />
        <parts.List>
          {(item) => (
            <React.Fragment>
              <parts.Item value={item.value}>{item.label}</parts.Item>
              <Tree.GroupTransition />
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>,
    );

    const store = storeRef.current!;
    const completeGroupTransition = store.expansion.completeGroupTransition;
    store.expansion.completeGroupTransition = vi.fn();
    act(() => actionsRef.current!.collapseAll());

    expect(Object.values(store.state.animatingGroups).map((group) => group.parentValue)).toEqual([
      'parent',
    ]);
    store.expansion.completeGroupTransition = completeGroupTransition;
  });

  it('renders a row expanded while its ancestor group is still expanding', async () => {
    const items = [
      {
        value: 'a',
        label: 'A',
        children: [{ value: 'b', label: 'B', children: [{ value: 'c', label: 'C' }] }],
      },
    ];
    const actionsRef = React.createRef<Tree.Root.Actions<(typeof items)[number]>>();
    const view = await renderElement(
      <parts.Root items={items} actionsRef={actionsRef}>
        <parts.List aria-label="Files">
          {(item) => (
            <React.Fragment>
              <parts.Item value={item.value}>{item.label}</parts.Item>
              <Tree.GroupTransition data-testid={`gt-${item.value}`} />
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>,
    );

    act(() => actionsRef.current!.setItemExpansion('a', true));
    act(() => actionsRef.current!.setItemExpansion('b', true));

    const group = screen.getByTestId('gt-a');
    expect(view.getAllTreeItemIds().filter((id) => group.contains(view.getItemRoot(id)))).toEqual([
      'b',
      'c',
    ]);
    expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
  });

  function PartiallyAnimatedTree(props: {
    animatedItemIds: readonly string[];
    storeRef?: React.RefObject<TreeStore | null>;
  }) {
    return (
      <parts.Root items={ITEMS}>
        {props.storeRef && <TreeStoreTap storeRef={props.storeRef} />}
        <parts.List aria-label="Files">
          {(item: any) => (
            <React.Fragment>
              <parts.Item value={item.value} data-testid={`item-${item.value}`}>
                <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
                {item.label}
              </parts.Item>
              {props.animatedItemIds.includes(item.value) && (
                <Tree.GroupTransition data-testid={`gt-${item.value}`} />
              )}
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>
    );
  }

  it('passes the animation and its transition status to the state', async () => {
    await renderElement(
      <parts.Root items={ITEMS}>
        <parts.List aria-label="Files">
          {(item) => (
            <React.Fragment>
              <parts.Item value={item.value}>
                <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
              </parts.Item>
              <Tree.GroupTransition
                className={(state) => `${state.animation}-${state.transitionStatus}`}
                data-testid={`gt-${item.value}`}
              />
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>,
    );

    fireEvent.click(screen.getByTestId('trigger-documents'));

    expect(screen.getByTestId('gt-documents')).toHaveClass('expanding-starting');
  });

  it('shows the children of a row that renders no Tree.GroupTransition', async () => {
    await renderElement(<PartiallyAnimatedTree animatedItemIds={['photos']} />);

    fireEvent.click(screen.getByTestId('trigger-documents'));

    expect(document.querySelector('[data-parent-value]')).toBeNull();
    expect(screen.getByTestId('item-resume')).toBeInTheDocument();
    expect(screen.getByTestId('item-cover-letter')).toBeInTheDocument();
  });

  it('releases the children when a row stops rendering its Tree.GroupTransition mid-transition', async () => {
    const storeRef = React.createRef<TreeStore | null>();
    const view = await renderElement(
      <PartiallyAnimatedTree animatedItemIds={['documents']} storeRef={storeRef} />,
    );
    const store = storeRef.current!;
    const completeGroupTransition = store.expansion.completeGroupTransition;
    // Without a CSS transition, the group finishes on its own: skip that, so only the
    // row dropping its `Tree.GroupTransition` can release the children.
    const finishTransition = vi.fn();
    store.expansion.completeGroupTransition = finishTransition;

    fireEvent.click(screen.getByTestId('trigger-documents'));
    expect(screen.getByTestId('gt-documents')).toContainElement(screen.getByTestId('item-resume'));
    await waitFor(() => {
      expect(finishTransition).toHaveBeenCalledWith('documents');
    });
    store.expansion.completeGroupTransition = completeGroupTransition;

    await view.rerender(<PartiallyAnimatedTree animatedItemIds={[]} storeRef={storeRef} />);

    expect(document.querySelector('[data-parent-value]')).toBeNull();
    expect(screen.getByTestId('item-resume')).toBeInTheDocument();
  });

  // The transition lifecycle needs a real CSS transition and `Element.getAnimations`,
  // so it can only be exercised in Chromium.
  describe.skipIf(isJSDOM)('lifecycle', () => {
    let style: HTMLStyleElement;

    beforeEach(() => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      style = document.createElement('style');
      style.textContent = `
        .TestGroupTransition {
          overflow: hidden;
          height: var(--tree-group-transition-height);
          transition: height var(--test-duration, 200ms) linear;
        }
        .TestGroupTransition[data-starting-style],
        .TestGroupTransition[data-ending-style] {
          height: 0;
        }
      `;
      document.head.appendChild(style);
    });

    afterEach(() => {
      style.remove();
      document.documentElement.style.removeProperty('--test-duration');
    });

    it('retains children, sequences the transition attributes, and unmounts on completion when expanding', async () => {
      await renderElement(<AnimatedTree />);

      const documentsItem = screen.getByTestId('item-documents');
      expect(documentsItem).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(screen.getByTestId('trigger-documents'));

      // The wrapper mounts with the expanding children retained inside it.
      const wrapper = screen.getByTestId('gt-documents');
      expect(wrapper).toHaveAttribute('data-parent-value', 'documents');
      expect(within(wrapper).getByTestId('item-resume')).toBeInTheDocument();
      expect(within(wrapper).getByTestId('item-cover-letter')).toBeInTheDocument();

      // The `Tree.GroupTransition` rendered by rows inside the wrapper must not
      // consume the ancestor context and render the group again.
      expect(within(wrapper).queryByTestId('gt-resume')).toBeNull();
      expect(within(wrapper).queryByTestId('gt-cover-letter')).toBeNull();

      // `--tree-group-transition-height` is set from the measured height.
      expect(wrapper.style.getPropertyValue('--tree-group-transition-height')).not.toBe('');

      // Expanding starts at `data-starting-style` (height 0)...
      expect(wrapper).toHaveAttribute('data-starting-style');
      // ...which is removed on the next frame to kick off the 0 → height transition.
      await waitFor(() => expect(wrapper).not.toHaveAttribute('data-starting-style'));

      // On completion the wrapper unmounts and the children render as flat siblings.
      await waitFor(() => expect(screen.queryByTestId('gt-documents')).toBeNull());
      expect(screen.getByTestId('item-resume')).toBeInTheDocument();
      expect(documentsItem).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
      ['removed', null],
      ['moved', '1'],
      ['moved through actionsRef', '1'],
      // Still hidden only by the collapse, below a folder it did not hide before.
      ['moved below a new expanded folder', '3'],
    ] as const)('updates the rows of a collapsing group when one is %s', async (change, level) => {
      document.documentElement.style.setProperty('--test-duration', '10s');
      const actionsRef = React.createRef<Tree.Root.Actions>();
      const b = { value: 'b', label: 'B' };
      const c = { value: 'c', label: 'C' };
      const initial = [{ value: 'a', label: 'A', children: [b, c] }];
      function App(props: { items?: Tree.DefaultItem[] }) {
        const items =
          change === 'moved through actionsRef'
            ? { defaultItems: initial }
            : { items: props.items ?? initial };
        return (
          <parts.Root {...items} defaultExpandedValue={['a', 'd']} actionsRef={actionsRef}>
            <parts.List aria-label="Files">
              {(item) => (
                <React.Fragment>
                  <parts.Item value={item.value} data-testid={`item-${item.value}`}>
                    {item.label}
                  </parts.Item>
                  <Tree.GroupTransition
                    className="TestGroupTransition"
                    data-testid={`gt-${item.value}`}
                  />
                </React.Fragment>
              )}
            </parts.List>
          </parts.Root>
        );
      }
      const { setProps } = await renderElement(<App />);

      act(() => actionsRef.current!.setItemExpansion('a', false));
      const wrapper = screen.getByTestId('gt-a');
      if (change === 'removed') {
        await setProps({ items: [{ value: 'a', label: 'A', children: [c] }] });
      } else if (change === 'moved') {
        await setProps({ items: [{ value: 'a', label: 'A', children: [c] }, b] });
      } else if (change === 'moved through actionsRef') {
        await act(() =>
          actionsRef.current!.applyTransaction((transaction) =>
            transaction.move('b', { parentValue: null, index: 1 }),
          ),
        );
      } else {
        await setProps({
          items: [
            { value: 'a', label: 'A', children: [{ value: 'd', label: 'D', children: [b] }, c] },
          ],
        });
      }

      expect(screen.getByTestId('gt-a')).toBe(wrapper);
      expect(within(wrapper).getByTestId('item-c')).toBeInTheDocument();
      expect(within(wrapper).queryAllByTestId('item-b')).toHaveLength(level === '3' ? 1 : 0);
      expect(screen.queryByTestId('item-b')?.getAttribute('aria-level') ?? null).toBe(level);
      expect(screen.queryByTestId('item-d')).toBeNull();
    });

    it('completes an expanding group when the keyboard moves focus into it', async () => {
      document.documentElement.style.setProperty('--test-duration', '10s');
      await renderElement(<AnimatedTree />);
      const documentsItem = screen.getByTestId('item-documents');
      act(() => documentsItem.focus());
      fireEvent.keyDown(documentsItem, { key: 'ArrowRight' });
      expect(screen.getByTestId('gt-documents')).toHaveAttribute('data-expanding');

      fireEvent.keyDown(documentsItem, { key: 'ArrowDown' });

      // The row leaves the wrapper before it takes focus, so the wrapper unmounting can't take it.
      expect(screen.queryByTestId('gt-documents')).toBeNull();
      expect(screen.getByTestId('item-resume')).toHaveFocus();
    });

    it('animates expansion changes driven by the controlled prop', async () => {
      const { rerender } = await renderElement(<AnimatedTree expandedValue={[]} />);

      await rerender(<AnimatedTree expandedValue={['documents']} />);

      const expandingWrapper = screen.getByTestId('gt-documents');
      expect(expandingWrapper).not.toHaveAttribute('aria-hidden');
      expect(within(expandingWrapper).getByTestId('item-resume')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByTestId('gt-documents')).toBeNull());
      expect(screen.getByTestId('item-documents')).toHaveAttribute('aria-expanded', 'true');

      await rerender(<AnimatedTree expandedValue={[]} />);

      const collapsingWrapper = screen.getByTestId('gt-documents');
      expect(collapsingWrapper).toHaveAttribute('aria-hidden', 'true');
      expect(collapsingWrapper).toHaveAttribute('inert');
      expect(within(collapsingWrapper).getByTestId('item-resume')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByTestId('gt-documents')).toBeNull());
      expect(screen.getByTestId('item-documents')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('item-resume')).toBeNull();
    });

    it('reverses smoothly instead of snapping when the direction flips mid-transition', async () => {
      await renderElement(<AnimatedTree />);

      const documentsItem = screen.getByTestId('item-documents');
      const trigger = screen.getByTestId('trigger-documents');

      // Expand fully so we start from a settled expanded state.
      fireEvent.click(trigger);
      await waitFor(() => expect(screen.queryByTestId('gt-documents')).toBeNull());
      expect(documentsItem).toHaveAttribute('aria-expanded', 'true');

      // Start collapsing, then flip back to expanding before the transition ends.
      fireEvent.click(trigger);
      const wrapper = screen.getByTestId('gt-documents');

      let rejectCollapse!: () => void;
      const collapseFinished = new Promise<void>((_resolve, reject) => {
        rejectCollapse = reject;
      });
      let resolveExpand!: () => void;
      const expandFinished = new Promise<void>((resolve) => {
        resolveExpand = resolve;
      });
      const getAnimations = vi
        .fn()
        .mockReturnValueOnce([{ finished: collapseFinished, pending: false, playState: 'running' }])
        .mockReturnValue([{ finished: expandFinished, pending: false, playState: 'running' }]);
      Object.defineProperty(wrapper, 'getAnimations', { configurable: true, value: getAnimations });

      await act(async () => {
        await waitSingleFrame();
      });
      await waitFor(() => expect(getAnimations).toHaveBeenCalledOnce());

      fireEvent.click(trigger);
      rejectCollapse();

      // The interrupted collapse animation is cancelled by the flip. With
      // `treatAbortedAsFinished: true` this would fire the completion callback and
      // yank the group out of the DOM (a snap); the wrapper must instead survive
      // and wait for the new expand animation.
      await waitFor(() => expect(getAnimations.mock.calls.length).toBeGreaterThanOrEqual(2));
      expect(screen.getByTestId('gt-documents')).toBe(wrapper);

      resolveExpand();

      // The reversal settles back to the expanded state and unmounts the wrapper.
      await waitFor(() => expect(screen.queryByTestId('gt-documents')).toBeNull());
      expect(documentsItem).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('item-resume')).toBeInTheDocument();
    });
  });
});
