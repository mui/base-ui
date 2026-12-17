'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerWindow } from '@base-ui/utils/owner';
import { closest, getTarget } from '@base-ui/utils/shadowDom';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { inertValue } from '@base-ui/utils/inertValue';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import { transitionStatusMapping } from '../../internals/stateAttributesMapping';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import type { TreeItemValue } from '../store/types';

import { useTreeRootContext } from '../root/TreeRootContext';
import { getChildPath, followChildPath } from '../utils/childPath';
import { ITEM_KEY_ATTRIBUTE } from '../utils/itemKey';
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

  function handleClick(event: React.MouseEvent) {
    const target = getTarget(event.nativeEvent);
    const win = ownerWindow(event.currentTarget);
    if (
      !(target instanceof win.HTMLInputElement) ||
      (target.type !== 'checkbox' && target.type !== 'radio')
    ) {
      store.focus.settleFocusInRow();
      return;
    }

    // A press can toggle an input without focusing it. Remember where it is before
    // the rows move out of the group, even if the animation ends during the click.
    const row = closest(target, `[${ITEM_KEY_ATTRIBUTE}]`);
    const key = row?.getAttribute(ITEM_KEY_ATTRIBUTE);
    const itemValue = key == null ? null : store.state.itemMetaLookup[key]?.value;
    if (!row || itemValue == null || store.rows.getItemDOMElement(itemValue) !== row) {
      return;
    }
    const path = getChildPath(row, target);
    // Wait for a canceled click to roll back and for React to restore controlled inputs.
    store.timeoutManager.start(`group-toggle-${key}`, 0, () => {
      store.expansion.settleItem(itemValue);
      const currentRow = store.rows.getItemDOMElement(itemValue);
      const input = currentRow && followChildPath(currentRow, path);
      if (
        input instanceof win.HTMLInputElement &&
        input.type === target.type &&
        input.name === target.name &&
        input.defaultChecked === target.defaultChecked &&
        input.checked !== target.checked
      ) {
        input.checked = target.checked;
      }
    });
  }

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
