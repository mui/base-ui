import type { Align, PhysicalSide, Placement, Side } from './types';

export function getPlacement(side: PhysicalSide, align: Align): Placement {
  return align === 'center' ? side : `${side}-${align}`;
}

export function getLogicalSide(sideParam: Side, side: PhysicalSide, isRtl: boolean): Side {
  return sideParam.startsWith('inline') && (side === 'left' || side === 'right')
    ? `inline-${(side === 'right') === isRtl ? 'start' : 'end'}`
    : side;
}
