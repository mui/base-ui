'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { autoUpdate } from '@floating-ui/dom';
import type { Middleware } from '@floating-ui/dom';
import { isElement } from '@floating-ui/utils/dom';
import type { PositioningInteractionStore } from '../utils/popups/types';
import {
  computePosition,
  getLogicalSide,
  getPlacement,
} from '../utils/popups/positioning/computePosition';
import type { ComputedPosition } from '../utils/popups/positioning/computePosition';
import type {
  AdaptiveOrigin,
  Padding,
  PhysicalSide,
  Rect,
  ReferenceType,
  VirtualElement,
} from '../utils/popups/positioning/types';
import { useDirection } from './direction-context/DirectionContext';
import * as CommonPositionerCssVars from '../utils/popups/positioning/CommonPositionerCssVars';

export { useFloatingRootStore } from '../utils/popups/floating-root/useFloatingRootStore';
export type { UseFloatingRootStoreOptions } from '../utils/popups/floating-root/useFloatingRootStore';
export type { FloatingRootStore } from '../utils/popups/floating-root/FloatingRootStore';
export type { PositioningInteractionStore } from '../utils/popups/types';

export type Side = 'top' | 'bottom' | 'left' | 'right' | 'inline-end' | 'inline-start';
export type Align = 'start' | 'center' | 'end';
export type Boundary = 'clipping-ancestors' | Element | Element[] | Rect;
export type OffsetFunction = (data: {
  side: Side;
  align: Align;
  anchor: { width: number; height: number };
  positioner: { width: number; height: number };
}) => number;

interface SideFlipMode {
  /**
   * How to avoid collisions on the side axis.
   * - `'flip'`: If there is not enough space, place the popup on the opposite side.
   * - `'none'`: Keep the preferred side even if it overflows.
   */
  side?: 'flip' | 'none' | undefined;
  /**
   * How to avoid collisions on the align axis.
   * - `'flip'`: If there is not enough space, swap `'start'` and `'end'` alignment.
   * - `'shift'`: Keep the alignment and shift the popup to fit within the boundary.
   * - `'none'`: Keep the preferred alignment even if it overflows.
   */
  align?: 'flip' | 'shift' | 'none' | undefined;
  /**
   * If both sides on the preferred axis do not fit, determines whether to fallback
   * to a side on the perpendicular axis and which logical side to prefer.
   * - `'start'`: Prefer the logical start side on the perpendicular axis.
   * - `'end'`: Prefer the logical end side on the perpendicular axis.
   * - `'none'`: Do not fallback to the perpendicular axis.
   */
  fallbackAxisSide?: 'start' | 'end' | 'none' | undefined;
}

interface SideShiftMode {
  /**
   * How to avoid collisions on the side axis.
   * - `'shift'`: Keep the preferred side and shift the popup to fit within the boundary.
   * - `'none'`: Keep the preferred side even if it overflows.
   */
  side?: 'shift' | 'none' | undefined;
  /**
   * How to avoid collisions on the align axis.
   * - `'shift'`: Keep the alignment and shift the popup to fit within the boundary.
   * - `'none'`: Keep the preferred alignment even if it overflows.
   */
  align?: 'shift' | 'none' | undefined;
  /**
   * If both sides on the preferred axis do not fit, determines whether to fallback
   * to a side on the perpendicular axis and which logical side to prefer.
   * - `'start'`: Prefer the logical start side on the perpendicular axis.
   * - `'end'`: Prefer the logical end side on the perpendicular axis.
   * - `'none'`: Do not fallback to the perpendicular axis.
   */
  fallbackAxisSide?: 'start' | 'end' | 'none' | undefined;
}

export type CollisionAvoidance = SideFlipMode | SideShiftMode;

function getPhysicalSide(side: Side, isRtl: boolean): PhysicalSide {
  if (side === 'inline-start') {
    return isRtl ? 'right' : 'left';
  }
  if (side === 'inline-end') {
    return isRtl ? 'left' : 'right';
  }
  return side;
}

/**
 * Positions a popup against its anchor and keeps it there while either moves or resizes.
 */
export function useAnchorPositioning(
  params: UseAnchorPositioningParameters,
): UseAnchorPositioningReturnValue {
  const {
    anchor: anchorParam,
    positionMethod = 'absolute',
    side: sideParam = 'bottom',
    sideOffset,
    align: alignParam = 'center',
    alignOffset,
    collisionBoundary,
    collisionPadding,
    sticky,
    arrowPadding,
    disableAnchorTracking = false,
    interactionStore: store,
    mounted,
    collisionAvoidance,
    shift,
    adaptiveOrigin,
    lazyFlip,
  } = params;

  const isRtl = useDirection() === 'rtl';
  const requestedSide = getPhysicalSide(sideParam, isRtl);

  const storeAnchor = store.useState('anchor');
  const anchorElement = store.useState('anchorElement');
  const positioner = store.useState('positionerElement');
  const open = store.useState('open');
  const tree = store.useState('popupTree');

  // The Positioner's anchor stays in state when the store also has one, so it takes precedence.
  const [anchor, setAnchor] = React.useState<ReferenceType | null>(null);
  const reference = anchor || storeAnchor;

  // Kept while the popup is closed, so a reopened popup starts from its last side.
  const [position, setPosition] = React.useState<ComputedPosition | null>(null);
  const [isPositioned, setIsPositioned] = React.useState(false);

  if (!mounted && isPositioned) {
    setIsPositioned(false);
  }

  const [arrow, setArrow] = React.useState<Element | null>(null);

  // The placement a lazily flipped popup stays on.
  const lockedRef = React.useRef<ComputedPosition | null>(null);

  const requestIdRef = React.useRef(0);

  const isActive = mounted && reference != null && positioner != null;

  const compute = useStableCallback(async (isCurrent: () => boolean) => {
    if (!isActive) {
      return;
    }

    const locked = lockedRef.current;
    const locksAlign = lazyFlip === 'placement';
    const side = locked ? locked[0] : requestedSide;
    const align = locked && locksAlign ? locked[1] : alignParam;
    const next = await computePosition(
      reference,
      positioner,
      arrow,
      side,
      align,
      isRtl,
      params,
      isCurrent,
    );

    // A newer request, or closing the popup, supersedes this one.
    if (!isCurrent()) {
      return;
    }

    // Locks the flipped side, and the alignment too when the consumer opts in, while filtering
    // resizes the popup.
    if (lazyFlip && (next[0] !== side || (locksAlign && next[1] !== align))) {
      lockedRef.current = next;
    }

    if (!isPositioned || !position || !areArraysEqual<unknown>(position, next)) {
      // Scroll events are batched otherwise, so the popup would lag behind by a frame.
      ReactDOM.flushSync(() => {
        setPosition(next);
        setIsPositioned(true);
      });
    }
  });

  // Everything that changes in the same task is positioned once.
  const update = React.useCallback(() => {
    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    const isCurrent = () => requestIdRef.current === requestId;
    queueMicrotask(() => {
      if (isCurrent()) {
        void compute(isCurrent);
      }
    });
  }, [compute]);

  useIsoLayoutEffect(() => {
    if (!mounted) {
      lockedRef.current = null;
      // Ensure positioning doesn't run for `keepMounted` elements that aren't open.
      store.clearPositioning();
    }
  }, [mounted, store]);

  // Compare inline objects by value. A new offset callback can change the position even when
  // the previous calculation is still in flight.
  const inputs: unknown[] = [
    isActive,
    reference,
    positioner,
    arrow,
    sideParam,
    alignParam,
    isRtl,
    positionMethod,
    sideOffset,
    alignOffset,
    sticky,
    arrowPadding,
    adaptiveOrigin,
    params.getRootBoundary,
    collisionAvoidance.side,
    collisionAvoidance.align,
    collisionAvoidance.fallbackAxisSide,
    shift?.crossAxis,
    shift?.rootBoundary,
    ...(typeof collisionPadding === 'object'
      ? [
          collisionPadding.top,
          collisionPadding.right,
          collisionPadding.bottom,
          collisionPadding.left,
        ]
      : [collisionPadding]),
    ...(collisionBoundary &&
    typeof collisionBoundary === 'object' &&
    'width' in collisionBoundary &&
    !isElement(collisionBoundary)
      ? [
          collisionBoundary.x,
          collisionBoundary.y,
          collisionBoundary.width,
          collisionBoundary.height,
        ]
      : ([] as unknown[]).concat(collisionBoundary)),
  ];
  const inputsRef = React.useRef<unknown[]>([]);

  useIsoLayoutEffect(() => {
    if (!areArraysEqual(inputsRef.current, inputs)) {
      inputsRef.current = inputs;
      update();
    }
  });

  useIsoLayoutEffect(() => {
    if (!isActive) {
      return undefined;
    }

    const tracksAnchor = !disableAnchorTracking;
    const stop = autoUpdate(reference!, positioner!, update, {
      ancestorScroll: tracksAnchor,
      elementResize: tracksAnchor && typeof ResizeObserver === 'function',
      layoutShift: tracksAnchor && typeof IntersectionObserver === 'function',
    });

    return () => {
      stop();
      requestIdRef.current += 1;
    };
  }, [isActive, reference, positioner, disableAnchorTracking, update]);

  const updateAnchor = useStableCallback(() => {
    if (mounted) {
      const value = typeof anchorParam === 'function' ? anchorParam() : anchorParam;
      setAnchor((value && 'current' in value ? value.current : value) || null);
    }
  });

  // A new function identity alone does not change the anchor. Track switches
  // between a getter, an element or ref, and the default anchor.
  const isAnchorFunction = typeof anchorParam === 'function';
  const anchorDep = isAnchorFunction || anchorParam;

  useIsoLayoutEffect(updateAnchor, [mounted, anchorDep, updateAnchor]);

  // Refs from parent components are set after layout effects run, but before effects do.
  React.useEffect(() => {
    if (!isAnchorFunction) {
      updateAnchor();
    }
  }, [mounted, anchorDep, isAnchorFunction, updateAnchor]);

  const physicalSide = position?.[0] || requestedSide;
  const align = position?.[1] || alignParam;

  useIsoLayoutEffect(() => {
    const context = {
      open,
      placement: getPlacement(physicalSide, align),
      elements: { floating: positioner, domReference: anchorElement },
      refs: { floating: { current: positioner } },
      rootStore: store,
    };
    store.context.positioning = context;

    const node = tree?.getNode(store.select('popupNodeId'));
    if (node) {
      node.context = context;
    }
  });

  const side = getLogicalSide(sideParam, physicalSide, isRtl);

  return React.useMemo(() => {
    const [, , anchorHidden, arrowLeft, arrowTop, arrowUncentered, ...insets] = position || [];

    // Default to `fixed` when not positioned to prevent `autoFocus` scroll jumps.
    // This ensures the popup is inside the viewport initially before it gets positioned.
    // Until a position for the current open is computed, ignore any coordinates retained from a
    // previous open. Rendering the full-size popup at such stale coordinates can overflow the
    // layout viewport, which makes mobile Chrome zoom the page out and reflow everything the
    // popup is anchored to.
    const [left, top, right, bottom, transform, willChange] = isPositioned ? insets : [0, 0];

    return {
      positionerStyles: {
        position: isPositioned ? positionMethod : 'fixed',
        left,
        top,
        right,
        bottom,
        transform,
        willChange,
        opacity: isPositioned ? undefined : 0,
        // Seed the available size vars so consumer `max-height: min(x, var(--available-height))`
        // rules resolve to a valid length on the first positioning pass. Without a fallback the
        // unresolved `var()` invalidates the whole declaration, so the popup is measured
        // unconstrained while picking its side. The values never change: React would otherwise
        // rewrite or remove the px values that positioning sets imperatively.
        [CommonPositionerCssVars.availableWidth]: '100vw',
        [CommonPositionerCssVars.availableHeight]: '100vh',
      } as React.CSSProperties,
      arrowStyles: { position: 'absolute' as const, top: arrowTop, left: arrowLeft },
      arrowRef: setArrow,
      arrowUncentered: arrowUncentered !== false,
      side,
      align,
      anchorHidden: Boolean(anchorHidden),
      isPositioned,
      update,
    };
  }, [position, isPositioned, positionMethod, side, align, update]);
}

export interface UseAnchorPositioningSharedParameters {
  /**
   * An element to position the popup against.
   * By default, the popup will be positioned against the trigger.
   */
  anchor?:
    | Element
    | null
    | VirtualElement
    | React.RefObject<Element | null>
    | (() => Element | VirtualElement | null)
    | undefined;
  /**
   * Determines which CSS `position` property to use.
   * @default 'absolute'
   */
  positionMethod?: 'absolute' | 'fixed' | undefined;
  /**
   * Which side of the anchor element to align the popup against.
   * May automatically change to avoid collisions.
   * @default 'bottom'
   */
  side?: Side | undefined;
  /**
   * Distance between the anchor and the popup in pixels.
   * Also accepts a function that returns the distance to read the dimensions of the anchor
   * and positioner elements, along with its side and alignment.
   *
   * The function takes a `data` object parameter with the following properties:
   * - `data.anchor`: the dimensions of the anchor element with properties `width` and `height`.
   * - `data.positioner`: the dimensions of the positioner element with properties `width` and `height`.
   * - `data.side`: which side of the anchor element the positioner is aligned against.
   * - `data.align`: how the positioner is aligned relative to the specified side.
   *
   * @example
   * ```jsx
   * <Positioner
   *   sideOffset={({ side, align, anchor, positioner }) => {
   *     return side === 'top' || side === 'bottom'
   *       ? anchor.height
   *       : anchor.width;
   *   }}
   * />
   * ```
   *
   * @default 0
   */
  sideOffset?: number | OffsetFunction | undefined;
  /**
   * How to align the popup relative to the specified side.
   * @default 'center'
   */
  align?: Align | undefined;
  /**
   * Additional offset along the alignment axis in pixels.
   * Also accepts a function that returns the offset to read the dimensions of the anchor
   * and positioner elements, along with its side and alignment.
   *
   * The function takes a `data` object parameter with the following properties:
   * - `data.anchor`: the dimensions of the anchor element with properties `width` and `height`.
   * - `data.positioner`: the dimensions of the positioner element with properties `width` and `height`.
   * - `data.side`: which side of the anchor element the positioner is aligned against.
   * - `data.align`: how the positioner is aligned relative to the specified side.
   *
   * @example
   * ```jsx
   * <Positioner
   *   alignOffset={({ side, align, anchor, positioner }) => {
   *     return side === 'top' || side === 'bottom'
   *       ? anchor.width
   *       : anchor.height;
   *   }}
   * />
   * ```
   *
   * @default 0
   */
  alignOffset?: number | OffsetFunction | undefined;
  /**
   * An element or a rectangle that delimits the area that the popup is confined to.
   * @default 'clipping-ancestors'
   */
  collisionBoundary?: Boundary | undefined;
  /**
   * Additional space to maintain from the edge of the collision boundary.
   * @default 5
   */
  collisionPadding?: Padding | undefined;
  /**
   * Whether to maintain the popup in the viewport after
   * the anchor element was scrolled out of view.
   * @default false
   */
  sticky?: boolean | undefined;
  /**
   * Minimum distance to maintain between the arrow and the edges of the popup.
   *
   * Use it to prevent the arrow element from hanging out of the rounded corners of a popup.
   * @default 5
   */
  arrowPadding?: number | undefined;
  /**
   * Whether to disable the popup from tracking any layout shift of its positioning anchor.
   * @default false
   */
  disableAnchorTracking?: boolean | undefined;
  /**
   * Determines how to handle collisions when positioning the popup.
   *
   * `side` controls overflow on the preferred placement axis (`top`/`bottom` or `left`/`right`):
   * - `'flip'`: keep the requested side when it fits; otherwise try the opposite side
   *   (`top` and `bottom`, or `left` and `right`).
   * - `'shift'`: never change side; keep the requested side and move the popup within
   *   the clipping boundary so it stays visible.
   * - `'none'`: do not correct side-axis overflow.
   *
   * `align` controls overflow on the alignment axis (`start`/`center`/`end`):
   * - `'flip'`: keep side, but swap `start` and `end` when the requested alignment overflows.
   * - `'shift'`: keep side and requested alignment, then nudge the popup along the
   *   alignment axis to fit.
   * - `'none'`: do not correct alignment-axis overflow.
   *
   * `fallbackAxisSide` controls fallback behavior on the perpendicular axis when the
   * preferred axis cannot fit:
   * - `'start'`: allow perpendicular fallback and try the logical start side first
   *   (`top` before `bottom`, or `left` before `right` in LTR).
   * - `'end'`: allow perpendicular fallback and try the logical end side first
   *   (`bottom` before `top`, or `right` before `left` in LTR).
   * - `'none'`: do not fallback to the perpendicular axis.
   *
   * When `side` is `'shift'`, explicitly setting `align` only supports `'shift'` or `'none'`.
   * If `align` is omitted, it defaults to `'flip'`.
   *
   * @example
   * ```jsx
   * <Positioner
   *   collisionAvoidance={{
   *     side: 'shift',
   *     align: 'shift',
   *     fallbackAxisSide: 'none',
   *   }}
   * />
   * ```
   *
   */
  collisionAvoidance?: CollisionAvoidance | undefined;
}

export interface UseAnchorPositioningParameters extends UseAnchorPositioningSharedParameters {
  /**
   * The interaction store the popup is positioned with. Components without a popup store create
   * one with `useFloatingRootStore`.
   */
  interactionStore: PositioningInteractionStore;
  mounted: boolean;
  adaptiveOrigin?: AdaptiveOrigin | undefined;
  /** Resolves the viewport for this positioning pass, independently of clipping ancestors. */
  getRootBoundary?:
    ((positioner: HTMLElement, reference: ReferenceType) => Rect | undefined) | undefined;
  collisionAvoidance: CollisionAvoidance;
  shift?:
    | {
        crossAxis?: boolean | undefined;
        rootBoundary?: 'layoutViewport' | undefined;
      }
    | undefined;
  /**
   * Locks a flipped placement so it doesn't flip back eagerly while filtering resizes the
   * popup. `true` locks the side only; `'placement'` also locks the alignment.
   */
  lazyFlip?: boolean | 'placement' | undefined;
  /**
   * Optional middleware that can replace the measured reference rect before offsets and collision
   * middleware run. Used by Preview Card to position against a specific inline line box.
   */
  inline?: Middleware | undefined;
}

export interface UseAnchorPositioningReturnValue {
  positionerStyles: React.CSSProperties;
  arrowStyles: React.CSSProperties;
  arrowRef: React.RefCallback<Element>;
  arrowUncentered: boolean;
  side: Side;
  align: Align;
  anchorHidden: boolean;
  isPositioned: boolean;
  update: () => void;
}
