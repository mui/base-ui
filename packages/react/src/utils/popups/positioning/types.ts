export type {
  Align,
  Boundary,
  OffsetFunction,
  Side,
} from '../../../internals/useAnchorPositioning';

export type PhysicalSide = 'top' | 'right' | 'bottom' | 'left';
export type Placement = PhysicalSide | `${PhysicalSide}-${'start' | 'end'}`;
export type Padding = number | Partial<Record<PhysicalSide, number | undefined>>;

export interface Dimensions {
  width: number;
  height: number;
}

export interface Rect extends Dimensions {
  x: number;
  y: number;
}

export interface ClientRectObject extends Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

/**
 * An anchor that isn't an element, such as the cursor position.
 */
export interface VirtualElement {
  getBoundingClientRect(): ClientRectObject;
  getClientRects?: (() => Array<ClientRectObject> | DOMRectList) | undefined;
  /**
   * The element the rect belongs to. Positioning tracks its scroll containers and clipping.
   */
  contextElement?: Element | undefined;
}

export type ReferenceType = Element | VirtualElement;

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
