'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { useInitialLiveRegionTextMutation } from '../../internals/useInitialLiveRegionTextMutation';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useIsTreeEmpty } from '../utils/useIsTreeEmpty';

// Keeps the layout of the children of `Tree.Empty`, which it wraps.
const MESSAGE_STYLE: React.CSSProperties = { display: 'contents' };

/**
 * Renders its children only when the tree has no visible rows, or when no item
 * matches the filter.
 * Announces changes politely to screen readers, and describes the list while the tree is
 * empty, since focus can then land on the list itself.
 * This component's root element must remain mounted in the DOM to announce
 * changes consistently across screen readers. Avoid hiding or removing the
 * component itself with `display: none`, `hidden`, `aria-hidden`, or conditional
 * rendering. Prefer updating or conditionally rendering its children instead.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeEmpty = React.forwardRef(function TreeEmpty(
  componentProps: TreeEmpty.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, children: childrenProp, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  // `Tree.Status` leaves the announcement that nothing matches to this part.
  useIsoLayoutEffect(() => {
    store.set('emptyCount', (store.state.emptyCount ?? 0) + 1);
    return () => {
      store.set('emptyCount', (store.state.emptyCount ?? 1) - 1);
    };
  }, [store]);

  // While the tree is empty, focus can land on the list itself, which reads this message.
  const messageId = useBaseUiId();
  store.useSyncedValueWithCleanup('emptyId', messageId);

  // Firefox drops a description taken from an element with the status role, so the list
  // references an element inside it, which keeps the layout of the children.
  const children = useIsTreeEmpty() ? (
    <div id={messageId} style={MESSAGE_STYLE}>
      {childrenProp}
    </div>
  ) : null;

  const emptyRef = useInitialLiveRegionTextMutation<HTMLDivElement>();

  return useRenderElement('div', componentProps, {
    ref: [forwardedRef, emptyRef],
    props: [
      {
        children,
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': true,
      },
      elementProps,
    ],
  });
});

export interface TreeEmptyState {}

export interface TreeEmptyProps extends BaseUIComponentProps<'div', TreeEmpty.State> {}

export namespace TreeEmpty {
  export type State = TreeEmptyState;
  export type Props = TreeEmptyProps;
}
