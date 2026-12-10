'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { inertValue } from '@base-ui/utils/inertValue';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import { transitionStatusMapping } from '../../internals/stateAttributesMapping';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import type { TreeItemValue } from '../store/types';

import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeGroupTransitionContext } from './TreeGroupTransitionContext';
import type { TreeGroupTransitionAnimation } from './TreeGroupTransitionContext';
import * as TreeGroupTransitionCssVars from './TreeGroupTransitionCssVars';
import * as TreeGroupTransitionDataAttributes from './TreeGroupTransitionDataAttributes';

interface TreeGroupTransitionInternalState extends TreeGroupTransitionState {
  parentValue: TreeItemValue;
}

const groupTransitionStateAttributesMapping: StateAttributesMapping<TreeGroupTransitionInternalState> =
  {
    animation: (value) => ({
      [value === 'expanding'
        ? TreeGroupTransitionDataAttributes.expanding
        : TreeGroupTransitionDataAttributes.collapsing]: '',
    }),
    parentValue: (value) => ({ [TreeGroupTransitionDataAttributes.parentValue]: String(value) }),
    ...transitionStatusMapping,
  };

/**
 * A wrapper that animates the children of an item while the item expands or collapses.
 * Render it after each item, in a function passed as the children of `<Tree.List>`.
 * The item's children render inside it while they animate.
 * Renders a `<div>` element while the children animate, and nothing otherwise.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeGroupTransition = fastComponentRef(function TreeGroupTransition(
  componentProps: TreeGroupTransition.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const context = React.useContext(TreeGroupTransitionContext);
  const store = useTreeRootContext();

  let rowItemId: TreeItemValue | null = null;
  if (context != null) {
    rowItemId = typeof context === 'object' ? context.parentValue : context;
  }

  useIsoLayoutEffect(() => {
    if (rowItemId == null) {
      return undefined;
    }
    return store.expansion.registerGroupTransition(rowItemId);
  }, [store, rowItemId]);

  if (context == null || typeof context !== 'object') {
    return null;
  }

  return (
    <TreeGroupTransitionInner {...componentProps} context={context} forwardedRef={forwardedRef} />
  );
});

function TreeGroupTransitionInner(
  props: TreeGroupTransition.Props & {
    context: TreeGroupTransitionAnimation;
    forwardedRef: React.ForwardedRef<HTMLDivElement>;
  },
) {
  const { context, forwardedRef, ...componentProps } = props;
  const { parentValue, animation } = context;
  const { className, style, render, ...elementProps } = componentProps;
  const store = useTreeRootContext();

  const panelRef = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number | undefined>(undefined);
  const isExpanding = animation === 'expanding';

  // For collapsing: we start without data-ending-style (showing full height),
  // then add it after a frame to trigger height → 0 transition.
  // For expanding: we start with data-starting-style (height: 0),
  // then remove it after a frame to trigger 0 → height transition.
  const [transitionReady, setTransitionReady] = React.useState(false);

  // Batched, so groups that finish together complete in one commit.
  const runOnceAnimationsFinish = useAnimationsFinished(panelRef, false, true);

  // Re-measured when the group's rows change, not only on mount: lazily loaded
  // children arriving (or a nested expand) mid-animation would otherwise
  // animate to the height the group had before they existed.
  //
  // `transitionReady` is deliberately *not* reset when `animation` flips: the
  // reversal is driven by `useAnimationsFinished` cancelling the interrupted
  // animation and re-arming on the new one, and forcing the starting style back
  // mid-flight strands the group instead (see the reversal test in
  // `TreeRoot.animation.test.tsx`).
  useIsoLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) {
      return;
    }
    setHeight(panel.scrollHeight);
  }, [context.children, animation]);

  // Trigger the transition on the frame after the height is measured.
  useIsoLayoutEffect(() => {
    if (height === undefined) {
      return undefined;
    }

    const frame = AnimationFrame.request(() => {
      setTransitionReady(true);
    });

    return () => {
      AnimationFrame.cancel(frame);
    };
  }, [height]);

  useIsoLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !transitionReady) {
      return undefined;
    }

    const abortController = new AbortController();

    runOnceAnimationsFinish(() => {
      store.expansion.completeGroupTransition(parentValue);
    }, abortController.signal);

    return () => {
      abortController.abort();
    };
  }, [transitionReady, runOnceAnimationsFinish, parentValue, store, animation]);

  // Focus a press leaves in a row's control would fall back to the row once the rows
  // leave the wrapper, dropping what's typed meanwhile. Settle them now, as the
  // keyboard does, and focus the same element again.
  const handleClick = () => {
    const panel = panelRef.current;
    const itemValue = store.state.focusedItemValue;
    const row = itemValue == null ? null : store.items.getItemDOMElement(itemValue);
    if (panel == null || itemValue == null || row == null) {
      return;
    }
    const active = activeElement(ownerDocument(panel));
    if (active == null || active === row || !contains(row, active) || !contains(panel, row)) {
      return;
    }
    const grid = store.grid;
    if (grid != null) {
      grid.focusCellAt(itemValue, grid.getColumn(itemValue, active, row));
      return;
    }
    // A plain tree has no cells: find the element by its path from the row, which
    // renders the same elements again, through the shadow roots of their hosts.
    const path = getChildPath(row, active);
    store.expansion.settleItem(itemValue);
    const target = followChildPath(store.items.getItemDOMElement(itemValue), path);
    if (isHTMLElement(target) && target !== active) {
      target.focus();
    }
  };

  let transitionStatus: TransitionStatus;
  if (isExpanding && !transitionReady) {
    transitionStatus = 'starting';
  } else if (!isExpanding && transitionReady) {
    transitionStatus = 'ending';
  } else {
    transitionStatus = undefined;
  }

  const state: TreeGroupTransitionInternalState = { animation, parentValue, transitionStatus };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, panelRef],
    props: [
      {
        role: 'presentation',
        children: context.children,
        onClick: isExpanding ? handleClick : undefined,
        style: {
          overflow: 'hidden',
          ...((height !== undefined && {
            [TreeGroupTransitionCssVars.treeGroupTransitionHeight as string]: `${height}px`,
          }) as React.CSSProperties),
        },
      },
      elementProps,
      // Once the parent is collapsed, its exiting descendants must stop being
      // available to Tab and assistive technology immediately, rather than only
      // when the height animation finishes and this wrapper unmounts.
      isExpanding
        ? undefined
        : {
            'aria-hidden': true,
            inert: inertValue(true),
          },
    ],
    stateAttributesMapping: groupTransitionStateAttributesMapping,
  });

  return element;
}

/**
 * A step down from an element: to one of its children, or to one of the children of
 * its shadow root.
 */
interface ChildPathStep {
  index: number;
  shadow: boolean;
}

/**
 * The steps leading from `ancestor` down to `element`, through open shadow roots.
 * `null` when `element` isn't inside `ancestor`.
 */
function getChildPath(ancestor: Element, element: Element): ChildPathStep[] | null {
  const path: ChildPathStep[] = [];
  let node: Element = element;
  while (node !== ancestor) {
    const parent = node.parentElement;
    const root = node.getRootNode();
    if (parent != null) {
      path.unshift({ index: Array.prototype.indexOf.call(parent.children, node), shadow: false });
      node = parent;
    } else if (isShadowRoot(root)) {
      // At the top of a shadow tree: step out to its host.
      path.unshift({ index: Array.prototype.indexOf.call(root.children, node), shadow: true });
      node = root.host;
    } else {
      return null;
    }
  }
  return path;
}

function followChildPath(root: Element | null, path: ChildPathStep[] | null): Element | null {
  if (path == null) {
    return null;
  }
  let node: Element | null = root;
  for (const step of path) {
    const parent = step.shadow ? node?.shadowRoot : node;
    node = parent?.children[step.index] ?? null;
  }
  return node;
}

export interface TreeGroupTransitionState {
  /**
   * The animation the group runs, as its parent expands or collapses.
   */
  animation: 'expanding' | 'collapsing';
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
}

export interface TreeGroupTransitionProps extends Omit<
  BaseUIComponentProps<'div', TreeGroupTransitionState>,
  'children'
> {}

export namespace TreeGroupTransition {
  export type State = TreeGroupTransitionState;
  export type Props = TreeGroupTransitionProps;
}
