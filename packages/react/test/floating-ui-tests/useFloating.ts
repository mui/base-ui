'use client';
import * as React from 'react';
import { useSyncedValues } from '@base-ui/utils/store';
import { isElement } from '@floating-ui/utils/dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useFloatingRootStore } from '../../src/utils/popups/floating-root/useFloatingRootStore';
import type { FloatingRootStore } from '../../src/utils/popups/floating-root/FloatingRootStore';
import { useBaseUIFloating } from './useBaseUIFloating';
import type {
  NarrowedElement,
  ReferenceType,
  UseFloatingOptions,
  UseFloatingReturn,
} from './types';

type TestFloatingRefs = UseFloatingReturn['refs'] & {
  /**
   * The last DOM element that was the reference.
   */
  domReference: React.RefObject<NarrowedElement<ReferenceType> | null>;
};

type TestFloatingContext = Omit<UseFloatingReturn['context'], 'refs'> & {
  refs: TestFloatingRefs;
  defaultPopupId: string | undefined;
};

export type UseTestFloatingReturn = Omit<UseFloatingReturn, 'refs' | 'context'> & {
  refs: TestFloatingRefs;
  context: TestFloatingContext;
};

/**
 * Floating UI's public `useFloating`: `refs.setReference` and `refs.setFloating` also register the
 * elements in the root store, and `refs.domReference` and `context.defaultPopupId` are exposed.
 * Base UI components hand their elements to the store directly and read both from it, so only the
 * ported Floating UI tests use this.
 */
export function useFloating(
  options: UseFloatingOptions & { nodeId?: string | undefined } = {},
): UseTestFloatingReturn {
  const internalStore = useFloatingRootStore({
    ...options,
    elements: {
      anchor: options.elements?.reference as Element | null | undefined,
      positionerElement: options.elements?.floating,
    },
  });
  // The ported Floating UI tests only pass stores created by `useFloatingRootStore`.
  const store = (options.rootStore as FloatingRootStore | undefined) || internalStore;
  const anchorElement = store.useState('anchorElement');
  const defaultPopupId = store.useState('defaultPopupId');
  const domReferenceRef = React.useRef<NarrowedElement<ReferenceType> | null>(null);

  const [localDomReference, setLocalDomReference] = React.useState<
    NarrowedElement<ReferenceType> | null | undefined
  >(undefined);
  const [localFloatingElement, setLocalFloatingElement] = React.useState<
    HTMLElement | null | undefined
  >(undefined);

  const localDomReferenceElement = isElement(localDomReference)
    ? (localDomReference as Element)
    : null;

  const syncedFloatingElement =
    localFloatingElement === undefined ? store.state.positionerElement : localFloatingElement;

  // Synced separately, so that a new positioner doesn't write back an outdated anchor.
  useSyncedValues(store, {
    anchorElement: localDomReference === undefined ? anchorElement : localDomReferenceElement,
  });
  useSyncedValues(store, { positionerElement: syncedFloatingElement });

  const floating = useBaseUIFloating({ ...options, rootStore: store });
  const baseRefs = floating.refs;

  useIsoLayoutEffect(() => {
    if (anchorElement) {
      domReferenceRef.current = anchorElement;
    }
  }, [anchorElement]);

  const setReference = React.useCallback(
    (node: ReferenceType | null) => {
      if (isElement(node) || node === null) {
        domReferenceRef.current = node;
        setLocalDomReference(node as NarrowedElement<ReferenceType> | null);
      }

      // Backwards-compatibility for passing a virtual element to `reference`
      // after it has set the DOM reference.
      if (
        isElement(baseRefs.reference.current) ||
        baseRefs.reference.current === null ||
        // Don't allow setting virtual elements using the old technique back to
        // `null` to support `anchorOverride` + an unstable `reference`
        // callback ref.
        (node !== null && !isElement(node))
      ) {
        baseRefs.setReference(node);
      }
    },
    [baseRefs],
  );

  const setFloating = React.useCallback(
    (node: HTMLElement | null) => {
      setLocalFloatingElement(node);
      baseRefs.setFloating(node);
    },
    [baseRefs],
  );

  const refs = React.useMemo(
    () => ({ ...baseRefs, setReference, setFloating, domReference: domReferenceRef }),
    [baseRefs, setReference, setFloating],
  );

  const context = React.useMemo(
    () => ({ ...floating.context, refs, defaultPopupId }),
    [floating.context, refs, defaultPopupId],
  );

  return React.useMemo(() => ({ ...floating, refs, context }), [floating, refs, context]);
}
