import * as React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, within, act } from '@mui/internal-test-utils';
import { getTarget } from '@base-ui/utils/shadowDom';
import { isJSDOM, waitSingleFrame } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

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

const NESTED_ITEMS = [
  {
    value: 'a',
    label: 'A',
    children: [{ value: 'b', label: 'B', children: [{ value: 'c', label: 'C' }] }],
  },
];

describeTree('Tree.List group transitions', ({ renderElement, parts }) => {
  function AnimatedTree(props: Tree.Root.Props & { animatedItemIds?: readonly Tree.ItemValue[] }) {
    const { animatedItemIds, ...rootProps } = props;
    const items = props.defaultItems === undefined ? ITEMS : undefined;
    return (
      <parts.Root items={items} {...rootProps}>
        <parts.List aria-label="Files">
          {(item: Tree.DefaultItem) => (
            <React.Fragment>
              <parts.Item value={item.value} data-testid={`item-${item.value}`}>
                <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
                {item.label}
              </parts.Item>
              {(animatedItemIds === undefined || animatedItemIds.includes(item.value)) && (
                <Tree.GroupTransition
                  className="TestGroupTransition"
                  data-testid={`gt-${item.value}`}
                />
              )}
            </React.Fragment>
          )}
        </parts.List>
      </parts.Root>
    );
  }

  it('creates transition wrappers for bulk expansion and collapse', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    await renderElement(<AnimatedTree actionsRef={actionsRef} />);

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

  it('keeps all descendants in one outer wrapper when nested items collapse together', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    const view = await renderElement(
      <AnimatedTree
        items={NESTED_ITEMS}
        defaultExpandedValue={['a', 'b']}
        actionsRef={actionsRef}
      />,
    );
    expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
    expect(view.isItemExpanded('b')).toBe(true);

    act(() => actionsRef.current!.collapseAll());

    const group = screen.getByTestId('gt-a');
    expect(group).toHaveAttribute('data-collapsing');
    expect(view.getItemRoot('b')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByTestId(/^gt-/)).toHaveLength(1);
    expect(group).toContainElement(view.getItemRoot('b'));
    expect(group).toContainElement(view.getItemRoot('c'));
    expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
  });

  it('renders a row expanded while its ancestor group is still expanding', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    const view = await renderElement(<AnimatedTree items={NESTED_ITEMS} actionsRef={actionsRef} />);

    act(() => actionsRef.current!.setItemExpansion('a', true));
    const group = screen.getByTestId('gt-a');
    expect(group).toContainElement(view.getItemRoot('b'));
    expect(view.getAllTreeItemIds()).toEqual(['a', 'b']);

    act(() => actionsRef.current!.setItemExpansion('b', true));

    expect(screen.getByTestId('gt-a')).toBe(group);
    expect(group).toContainElement(view.getItemRoot('b'));
    expect(group).toContainElement(view.getItemRoot('c'));
    expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
  });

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
    await renderElement(<AnimatedTree animatedItemIds={['photos']} />);

    fireEvent.click(screen.getByTestId('trigger-documents'));

    expect(document.querySelector('[data-parent-value]')).toBeNull();
    expect(screen.getByTestId('item-resume')).toBeInTheDocument();
    expect(screen.getByTestId('item-cover-letter')).toBeInTheDocument();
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

    it('releases the children when a row stops rendering Tree.GroupTransition mid-expansion', async () => {
      document.documentElement.style.setProperty('--test-duration', '10s');
      const view = await renderElement(<AnimatedTree animatedItemIds={['documents']} />);
      fireEvent.click(screen.getByTestId('trigger-documents'));
      const wrapper = screen.getByTestId('gt-documents');
      await waitFor(() => expect(wrapper.getAnimations()).toHaveLength(1));
      expect(wrapper).toContainElement(view.getItemRoot('resume'));

      await view.setProps({ animatedItemIds: [] });

      expect(wrapper).not.toBeInTheDocument();
      expect(view.getAllTreeItemIds()).toEqual([
        'documents',
        'resume',
        'cover-letter',
        'photos',
        'music',
      ]);
    });

    it('retains children, sequences the transition attributes, and unmounts on completion when expanding', async () => {
      const view = await renderElement(<AnimatedTree />);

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
      await act(waitSingleFrame);
      expect(wrapper).not.toHaveAttribute('data-starting-style');

      // On completion the wrapper unmounts and the children render as flat siblings.
      await waitFor(() => expect(view.getItemRoot('resume').parentElement).toBe(view.getRoot()));
      expect(wrapper).not.toBeInTheDocument();
      expect(documentsItem).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
      { name: 'removed', level: null, exiting: ['c'] },
      { name: 'moved', level: '1', exiting: ['c'] },
      { name: 'moved through actionsRef', level: '1', exiting: ['c'] },
      // Still hidden only by the collapse, below a folder it did not hide before.
      { name: 'moved below a new expanded folder', level: '3', exiting: ['c', 'b'] },
    ])(
      'updates the rows of a collapsing group when one is $name',
      async ({ name: change, level, exiting }) => {
        document.documentElement.style.setProperty('--test-duration', '10s');
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const b = { value: 'b', label: 'B' };
        const c = { value: 'c', label: 'C' };
        const initial = [{ value: 'a', label: 'A', children: [b, c] }];
        const items =
          change === 'moved through actionsRef' ? { defaultItems: initial } : { items: initial };
        const { setProps } = await renderElement(
          <AnimatedTree {...items} defaultExpandedValue={['a', 'd']} actionsRef={actionsRef} />,
        );

        act(() => actionsRef.current!.setItemExpansion('a', false));
        const wrapper = screen.getByTestId('gt-a');
        expect(wrapper).toHaveAttribute('data-collapsing');
        const exitingRows = () =>
          within(wrapper)
            .getAllByTestId(/^item-/)
            .map((item) => item.dataset.itemValue);
        expect(exitingRows()).toEqual(['b', 'c']);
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
              { value: 'a', label: 'A', children: [c, { value: 'd', label: 'D', children: [b] }] },
            ],
          });
        }

        expect(screen.getByTestId('gt-a')).toBe(wrapper);
        expect(exitingRows()).toEqual(exiting);
        expect(screen.queryByTestId('item-b')?.getAttribute('aria-level') ?? null).toBe(level);
        expect(screen.queryByTestId('item-d')).toBeNull();
      },
    );

    it('moves keyboard focus directly to the final row when entering an expanding group', async () => {
      document.documentElement.style.setProperty('--test-duration', '10s');
      const view = await renderElement(<AnimatedTree />);
      const parent = view.getItemRoot('documents');
      act(() => parent.focus());
      fireEvent.keyDown(parent, { key: 'ArrowRight' });
      expect(screen.getByTestId('gt-documents')).toContainElement(view.getItemRoot('resume'));
      const focused: (EventTarget | null)[] = [];
      view.getRoot().addEventListener('focusin', (event) => focused.push(getTarget(event)));

      fireEvent.keyDown(parent, { key: 'ArrowDown' });

      const child = view.getItemRoot('resume');
      expect(screen.queryByTestId('gt-documents')).toBeNull();
      expect(child).toHaveFocus();
      expect(focused).toHaveLength(1);
      expect(focused[0]).toBe(child);
    });

    it('animates expansion changes driven by the controlled prop', async () => {
      const view = await renderElement(<AnimatedTree expandedValue={[]} />);

      await view.setProps({ expandedValue: ['documents'] });

      const expandingWrapper = screen.getByTestId('gt-documents');
      expect(expandingWrapper).not.toHaveAttribute('aria-hidden');
      expect(within(expandingWrapper).getByTestId('item-resume')).toBeInTheDocument();
      await waitFor(() => expect(view.getItemRoot('resume').parentElement).toBe(view.getRoot()));
      expect(expandingWrapper).not.toBeInTheDocument();
      expect(view.isItemExpanded('documents')).toBe(true);

      await view.setProps({ expandedValue: [] });

      const collapsingWrapper = screen.getByTestId('gt-documents');
      expect(collapsingWrapper).toHaveAttribute('aria-hidden', 'true');
      expect(collapsingWrapper).toHaveAttribute('inert');
      expect(within(collapsingWrapper).getByTestId('item-resume')).toBeInTheDocument();
      await waitFor(() =>
        expect(view.getAllTreeItemIds()).toEqual(['documents', 'photos', 'music']),
      );
      expect(collapsingWrapper).not.toBeInTheDocument();
      expect(view.getItemRoot('documents')).toHaveAttribute('aria-expanded', 'false');
    });

    it('reverses a collapse from its current height and releases the rows after expansion', async () => {
      document.documentElement.style.setProperty('--test-duration', '10s');
      const view = await renderElement(<AnimatedTree defaultExpandedValue={['documents']} />);
      const trigger = screen.getByTestId('trigger-documents');
      fireEvent.click(trigger);
      const wrapper = screen.getByTestId('gt-documents');
      const fullHeight = wrapper.getBoundingClientRect().height;
      await waitFor(() => expect(wrapper.getAnimations()).toHaveLength(1));

      // Seek halfway through the collapse without depending on the frame rate.
      const [collapse] = wrapper.getAnimations();
      collapse.pause();
      collapse.currentTime = 5000;
      // Let the group start listening for completion before interrupting the collapse.
      await act(waitSingleFrame);
      const halfway = wrapper.getBoundingClientRect().height;
      expect(halfway).toBeGreaterThan(0);
      expect(halfway).toBeLessThan(fullHeight);

      fireEvent.click(trigger);

      expect(screen.getByTestId('gt-documents')).toBe(wrapper);
      expect(wrapper).toHaveAttribute('data-expanding');
      expect(wrapper.getBoundingClientRect().height).toBeCloseTo(halfway, 0);
      await act(waitSingleFrame);
      const [expand] = wrapper.getAnimations();
      // Advancing the reversed transition should bring more of the group into view.
      expect(expand).toBeDefined();
      expand.currentTime = Number(expand.currentTime) + 1000;
      expect(wrapper.getBoundingClientRect().height).toBeGreaterThan(halfway);
      expect(wrapper.getBoundingClientRect().height).toBeLessThan(fullHeight);
      expect(wrapper).toContainElement(view.getItemRoot('resume'));

      act(() => expand.finish());
      await waitFor(() => expect(view.getItemRoot('resume').parentElement).toBe(view.getRoot()));
      expect(view.isItemExpanded('documents')).toBe(true);
      expect(wrapper).not.toBeInTheDocument();
    });
  });
});
