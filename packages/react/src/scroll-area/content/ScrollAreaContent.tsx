'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useScrollAreaViewportContext } from '../viewport/ScrollAreaViewportContext';
import { useRenderElement } from '../../internals/useRenderElement';
import { useScrollAreaRootContext } from '../root/ScrollAreaRootContext';
import { scrollAreaStateAttributesMapping } from '../root/stateAttributes';
import type { ScrollAreaRootState } from '../root/ScrollAreaRoot';
import { SCROLL_AREA_CONTENT_CLASS_NAME } from '../../utils/styles';

/**
 * A container for the content of the scroll area.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Scroll Area](https://base-ui.com/react/components/scroll-area)
 */
export const ScrollAreaContent = React.forwardRef(function ScrollAreaContent(
  componentProps: ScrollAreaContent.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const observeResize = useScrollAreaViewportContext();
  const { viewportState } = useScrollAreaRootContext();

  const contentRef = React.useMemo(() => {
    let current: HTMLElement | null = null;
    let observed: HTMLElement | null = null;
    let disconnect: (() => void) | undefined;

    function syncObserver() {
      if (current !== observed) {
        disconnect?.();
        observed = current;
        disconnect = observeResize(current);
      }
    }

    return (node: HTMLElement | null) => {
      current = node;
      if (node) {
        syncObserver();
      } else {
        // A new forwarded ref detaches and reattaches the same node in one commit.
        queueMicrotask(syncObserver);
      }
    };
  }, [observeResize]);

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, contentRef],
    state: viewportState,
    stateAttributesMapping: scrollAreaStateAttributesMapping,
    props: [
      {
        role: 'presentation',
        className: SCROLL_AREA_CONTENT_CLASS_NAME,
        style: {
          minWidth: 'fit-content',
        },
      },
      componentProps,
    ],
  });

  return element;
});

export interface ScrollAreaContentState extends ScrollAreaRootState {}

export interface ScrollAreaContentProps extends BaseUIComponentProps<
  'div',
  ScrollAreaContentState
> {}

export namespace ScrollAreaContent {
  export type State = ScrollAreaContentState;
  export type Props = ScrollAreaContentProps;
}
