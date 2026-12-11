'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useFloating as usePosition } from '@floating-ui/react-dom';
import type { VirtualElement } from '@floating-ui/react-dom';
import { isElement } from '@floating-ui/utils/dom';
import type {
  PopupPositioningContext,
  PopupInteractionStore,
  ReferenceType,
  UseFloatingOptions,
  UseFloatingReturn,
} from '../types';

/**
 * Provides data to position a floating element and context to add interactions.
 * The caller supplies the root store, which owns the reference and floating elements.
 * @see https://floating-ui.com/docs/useFloating
 */
export function useBaseUIFloating(
  options: UseFloatingOptions & { rootStore: PopupInteractionStore },
): UseFloatingReturn {
  const { rootStore: store } = options;

  const anchor = store.useState('anchor');
  const positionerElement = store.useState('positionerElement');
  const anchorElement = store.useState('anchorElement');
  const open = store.useState('open');

  const [positionerAnchor, setPositionerAnchor] = React.useState<ReferenceType | null>(null);

  const tree = store.useState('popupTree');

  const storeElements = React.useMemo(
    () => ({
      reference: anchor,
      floating: positionerElement,
    }),
    [anchor, positionerElement],
  );

  const position = usePosition({
    ...options,
    elements: {
      ...storeElements,
      ...(positionerAnchor && { reference: positionerAnchor }),
    },
  });

  const setPositionReference = React.useCallback(
    (node: ReferenceType | null) => {
      const computedPositionReference = isElement(node)
        ? ({
            getBoundingClientRect: () => node.getBoundingClientRect(),
            getClientRects: () => node.getClientRects(),
            contextElement: node,
          } satisfies VirtualElement)
        : node;
      // Keep the Positioner's anchor in state when the store also has an anchor, so the store's
      // doesn't replace it on future renders.
      setPositionerAnchor(computedPositionReference);
      position.refs.setReference(computedPositionReference);
    },
    [position.refs],
  );

  const refs = React.useMemo(
    () => ({
      ...position.refs,
      setPositionReference,
    }),
    [position.refs, setPositionReference],
  );

  const elements = React.useMemo(
    () => ({
      ...position.elements,
      domReference: anchorElement,
    }),
    [position.elements, anchorElement],
  );

  const context = React.useMemo<PopupPositioningContext>(
    () => ({
      ...position,
      open,
      refs,
      elements,
      rootStore: store,
    }),
    [position, refs, elements, store, open],
  );

  const publishedContextRef = React.useRef<PopupPositioningContext | undefined>(undefined);

  useIsoLayoutEffect(() => {
    publishedContextRef.current = context;
    store.context.positioning = context;

    const node = tree?.getNode(store.select('popupNodeId'));
    if (node) {
      node.context = context;
    }
  });

  // Release on unmount only: a cleanup on every commit would clear the context before the
  // descendants' layout effects in that commit read it. A root and its tree can outlive the
  // positioner or already point at its replacement.
  useIsoLayoutEffect(
    () => () => {
      const published = publishedContextRef.current;
      if (store.context.positioning === published) {
        store.context.positioning = undefined;
      }
      const node = tree?.getNode(store.select('popupNodeId'));
      if (node && node.context === published) {
        node.context = undefined;
      }
    },
    [store, tree],
  );

  return React.useMemo(
    () => ({
      ...position,
      context,
      refs,
      elements,
    }),
    [position, refs, elements, context],
  ) as UseFloatingReturn;
}
