import type { Dimensions, Side as PhysicalSide } from '@floating-ui/react-dom';
import type { AnchorOptions } from '@floating-ui/react-dom/anchor';

export type {
  Align,
  Boundary,
  OffsetFunction,
  Side,
} from '../../../internals/useAnchorPositioning';

export type { Dimensions, PhysicalSide };
export type {
  Padding,
  Placement,
  Rect,
  ReferenceElement as ReferenceType,
  VirtualElement,
} from '@floating-ui/react-dom';

/**
 * The styles that place the positioner.
 */
export type PositionStyles = [
  left?: number | undefined,
  top?: number | undefined,
  right?: string | undefined,
  bottom?: string | undefined,
  transform?: string | undefined,
  willChange?: string | undefined,
];

/**
 * Replaces the styles that place the positioner at a point in its containing block.
 */
export type AdaptiveOrigin = (
  positioner: HTMLElement,
  side: PhysicalSide,
  left: number,
  top: number,
  dimensions: Dimensions,
) => PositionStyles;

export type GetAnchorRect = NonNullable<AnchorOptions['getAnchorRect']>;
