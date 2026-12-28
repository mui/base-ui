import {
  computePosition as computeFloatingPosition,
  flip,
  limitShift,
  offset,
  shift,
  size,
} from '@floating-ui/dom';
import type { ElementRects } from '@floating-ui/dom';
import { ownerWindow } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import { clamp } from '@base-ui/utils/clamp';
import {
  getAlignment,
  getAlignmentAxis,
  getAxisLength,
  getOppositePlacement,
  getSide,
} from '@floating-ui/utils';
import { getComputedStyle } from '@floating-ui/utils/dom';
import type { UseAnchorPositioningParameters } from '../../../internals/useAnchorPositioning';
import { getCssDimensions } from '../../getCssDimensions';
import { getCssZoom } from '../../getCssZoom';
import * as CommonPositionerCssVars from './CommonPositionerCssVars';
import type {
  Align,
  PhysicalSide,
  Placement,
  PositionStyles,
  Rect,
  ReferenceType,
  Side,
} from './types';

/**
 * What the Positioner renders: everything here is compared by value to skip renders.
 */
export type ComputedPosition = [
  side: PhysicalSide,
  align: Align,
  anchorHidden: boolean,
  arrowLeft: number | undefined,
  arrowTop: number | undefined,
  arrowUncentered: boolean,
  ...styles: PositionStyles,
];

export function getPlacement(side: PhysicalSide, align: Align): Placement {
  return align === 'center' ? side : `${side}-${align}`;
}

function getAlign(placement: Placement): Align {
  return getAlignment(placement) || 'center';
}

export function getLogicalSide(sideParam: Side, side: PhysicalSide, isRtl: boolean): Side {
  return sideParam.startsWith('inline') && (side === 'left' || side === 'right')
    ? `inline-${(side === 'right') === isRtl ? 'start' : 'end'}`
    : side;
}

/**
 * Positions the positioner next to its anchor with Floating UI, and writes the CSS variables that
 * depend on the position.
 *
 * `initialSide` and `initialAlign` are the requested placement; the rest is read from the props.
 */
export async function computePosition(
  reference: ReferenceType,
  positioner: HTMLElement,
  arrow: Element | null,
  initialSide: PhysicalSide,
  initialAlign: Align,
  isRtl: boolean,
  params: UseAnchorPositioningParameters,
  isCurrent: () => boolean,
): Promise<ComputedPosition> {
  const {
    side: sideParam = 'bottom',
    positionMethod,
    sideOffset = 0,
    alignOffset = 0,
    collisionBoundary,
    collisionPadding = 5,
    sticky,
    arrowPadding = 5,
    collisionAvoidance: {
      side: avoidSide = 'flip',
      align: avoidAlign = 'flip',
      fallbackAxisSide = 'end',
    },
    shift: shiftParam,
    inline,
    adaptiveOrigin,
  } = params;

  const { style } = positioner;
  const win = ownerWindow(positioner);
  const dpr = win.devicePixelRatio || 1;
  const round = (value: number) => Math.round(value * dpr) / dpr;

  const shiftsSide = avoidSide === 'shift';
  const isDetachable = sticky || shiftParam?.crossAxis;
  const canShift = avoidAlign !== 'none' || shiftsSide;
  const crossShift = canShift && !!(isDetachable || shiftsSide);

  const padding = { top: 0, right: 0, bottom: 0, left: 0 };
  // Give flip one extra pixel on every edge to let capped popups flip, and another on the opposite
  // edge to favor the requested side when the iOS keyboard centers the input in the viewport.
  const flipPadding = { ...padding };
  (Object.keys(padding) as PhysicalSide[]).forEach((edge) => {
    padding[edge] =
      (typeof collisionPadding === 'number' ? collisionPadding : collisionPadding[edge]) || 0;
    flipPadding[edge] = padding[edge] + (sideParam === getOppositePlacement(edge) ? 2 : 1);
  });

  // Older WebKit excludes CSS zoom from client rects. Convert the visual viewport
  // to the same units so Floating UI can detect collisions at the right and bottom edges.
  let rootBoundary: Rect | undefined;
  if (
    platform.engine.webkit &&
    !('currentCSSZoom' in positioner) &&
    win.visualViewport?.scale === 1
  ) {
    const zoom = getCssZoom(positioner);
    if (zoom !== 1) {
      rootBoundary = {
        x: 0,
        y: 0,
        width: win.visualViewport.width / zoom,
        height: win.visualViewport.height / zoom,
      };
    }
  }

  const collision = {
    boundary: (collisionBoundary !== 'clipping-ancestors' && collisionBoundary) || undefined,
    rootBoundary,
    padding,
  };

  let distance = 0;
  let arrowUncentered = false;
  let anchorHidden = false;
  let finalRects!: ElementRects;

  const flipMiddleware =
    avoidSide !== 'none' &&
    flip(({ middlewareData }) => ({
      ...collision,
      // Once the popup has been sized in this pass, accept its new cap.
      padding: middlewareData.size ? padding : flipPadding,
      mainAxis: !shiftParam?.crossAxis && !shiftsSide,
      crossAxis: avoidAlign === 'flip' && 'alignment',
      fallbackAxisSideDirection: fallbackAxisSide,
    }));

  const shiftMiddleware =
    canShift &&
    shift({
      ...collision,
      rootBoundary: shiftParam?.rootBoundary ?? rootBoundary,
      mainAxis: avoidAlign !== 'none',
      crossAxis: crossShift,
      limiter: isDetachable
        ? undefined
        : limitShift(({ placement }) => {
            if (!arrow) {
              return {};
            }
            const { width, height } = arrow.getBoundingClientRect();
            return {
              offset:
                (getAlignmentAxis(placement) === 'x'
                  ? width + padding.left + padding.right
                  : height + padding.top + padding.bottom) / 2,
            };
          }),
    });

  // https://floating-ui.com/docs/flip#combining-with-shift
  const shiftsFirst = shiftsSide || avoidAlign === 'shift' || initialAlign === 'center';

  const { x, y, placement, middlewareData } = await computeFloatingPosition(reference, positioner, {
    placement: getPlacement(initialSide, initialAlign),
    strategy: positionMethod,
    middleware: [
      inline,
      offset(({ placement: currentPlacement, rects }) => {
        const data = {
          side: getLogicalSide(sideParam, getSide(currentPlacement), isRtl),
          align: getAlign(currentPlacement),
          anchor: { width: rects.reference.width, height: rects.reference.height },
          positioner: { width: rects.floating.width, height: rects.floating.height },
        };
        const crossAxis = typeof alignOffset === 'function' ? alignOffset(data) : alignOffset;
        distance = typeof sideOffset === 'function' ? sideOffset(data) : sideOffset;
        return { mainAxis: distance, crossAxis, alignmentAxis: crossAxis };
      }),
      shiftsFirst && shiftMiddleware,
      flipMiddleware,
      !shiftsFirst && shiftMiddleware,
      size({
        ...collision,
        apply({ availableWidth, availableHeight, rects }) {
          // A slower pass can finish after a newer position has already been applied.
          if (!isCurrent()) {
            return;
          }
          const { x: left, y: top, width, height } = rects.reference;
          style.setProperty(CommonPositionerCssVars.availableWidth, `${availableWidth}px`);
          style.setProperty(CommonPositionerCssVars.availableHeight, `${availableHeight}px`);
          // Snap to device pixels so the popup's visual width matches the anchor's.
          style.setProperty(
            CommonPositionerCssVars.anchorWidth,
            `${round(left + width) - round(left)}px`,
          );
          style.setProperty(
            CommonPositionerCssVars.anchorHeight,
            `${round(top + height) - round(top)}px`,
          );
        },
      }),
      {
        // Based on Floating UI's arrow middleware. The floating element is always the offset
        // parent, and the padding is the same on both ends of the axis.
        // https://floating-ui.com/docs/arrow
        name: 'arrow',
        async fn(state) {
          const { rects, middlewareData: data } = state;
          const axis = getAlignmentAxis(state.placement);
          const length = getAxisLength(axis);
          const { [axis]: anchorStart, [length]: anchorLength } = rects.reference;

          // Transform origin still needs the arrow position when no arrow is rendered.
          // A zero-sized arrow without padding cannot displace a narrow anchor.
          const arrowSize = arrow ? getCssDimensions(arrow)[length] : 0;
          const clientSize =
            positioner[axis === 'y' ? 'clientHeight' : 'clientWidth'] || rects.floating[length];
          const half = clientSize / 2 - arrowSize / 2;
          // Limit the padding so the arrow can still be centered.
          const min = Math.min(arrow ? arrowPadding : 0, half - 1);
          const center =
            half + anchorStart - state[axis] + anchorLength / 2 - rects.floating[length] / 2;
          const arrowOffset = clamp(center, min, clientSize - arrowSize - min);

          // On an aligned placement, shift the popup if the arrow would miss a narrow anchor.
          // Reset once so shift() can still constrain the popup.
          const reset =
            !data.arrow &&
            !!getAlignment(state.placement) &&
            center !== arrowOffset &&
            anchorLength / 2 - min - arrowSize / 2 < 0;
          const alignmentOffset = reset ? center - arrowOffset : 0;

          // Tolerates floating-point noise.
          arrowUncentered = Math.abs(center - arrowOffset - alignmentOffset) > 0.01;
          finalRects = rects;

          // Floating UI's hide(), which would be another middleware.
          const { width, height } = rects.reference;
          const overflow = await state.platform.detectOverflow(state, {
            elementContext: 'reference',
            rootBoundary,
          });
          anchorHidden =
            overflow.top >= height ||
            overflow.right >= width ||
            overflow.bottom >= height ||
            overflow.left >= width;

          return {
            [axis]: state[axis] + alignmentOffset,
            // The other middleware skip a pass that realigns the popup.
            data: { [axis]: arrowOffset, ...(reset && { alignmentOffset }) },
            reset,
          };
        },
      },
    ],
  });

  const side = getSide(placement);
  const align = getAlign(placement);
  const crossAxis = getAlignmentAxis(placement);
  const isVertical = crossAxis === 'x';
  const { shift: shifted } = middlewareData;
  const arrowData = middlewareData.arrow!;

  // An aligned arrowless popup grows from its aligned edge, until a shift (beyond subpixel)
  // breaks its alignment with the anchor. Otherwise it grows from the arrow position.
  let crossOrigin: string;
  if (!arrow && align !== 'center' && Math.abs(shifted?.[crossAxis] || 0) <= 1) {
    // The layout direction, not `isRtl`: it must match what Floating UI placed with.
    crossOrigin =
      (align === 'start') === (isVertical && getComputedStyle(positioner).direction === 'rtl')
        ? '100%'
        : '0%';
  } else {
    crossOrigin = `${arrowData[crossAxis]! + (arrow?.[isVertical ? 'clientWidth' : 'clientHeight'] || 0) / 2}px`;
  }

  // Side axis: the anchor-facing edge, or the anchor's center when the popup overlaps it.
  let sideOrigin =
    side === 'top' || side === 'left' ? `calc(100% + ${distance}px)` : `${-distance}px`;
  if (crossShift && isVertical && Math.abs(shifted?.y || 0) > distance) {
    const { y: anchorY, height } = finalRects.reference;
    sideOrigin = `${anchorY + height / 2 - y}px`;
  }

  if (isCurrent()) {
    style.setProperty(
      CommonPositionerCssVars.transformOrigin,
      isVertical ? `${crossOrigin} ${sideOrigin}` : `${sideOrigin} ${crossOrigin}`,
    );
  }

  const left = round(x);
  const top = round(y);

  return [
    side,
    align,
    anchorHidden,
    arrowData.x,
    arrowData.y,
    arrowUncentered,
    ...(adaptiveOrigin
      ? adaptiveOrigin(positioner, side, left, top, finalRects.floating)
      : ([
          0,
          0,
          undefined,
          undefined,
          `translate(${left}px, ${top}px)`,
          dpr >= 1.5 ? 'transform' : undefined,
        ] satisfies PositionStyles)),
  ];
}
