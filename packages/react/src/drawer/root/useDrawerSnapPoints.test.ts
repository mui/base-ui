import { expect, describe, it } from 'vitest';
import { closestSnapPointIndex, getSnapPointSwipeMovement } from './useDrawerSnapPoints';

describe('getSnapPointSwipeMovement', () => {
  it('returns the raw movement when the drag does not overshoot the open edge', () => {
    expect(getSnapPointSwipeMovement(100, -50)).toBe(-50);
    expect(getSnapPointSwipeMovement(0, 20)).toBe(20);
  });

  it('returns the raw movement at the open edge (nextOffset === 0)', () => {
    expect(getSnapPointSwipeMovement(100, -100)).toBe(-100);
  });

  it('damps the movement with a square root once the drag overshoots the open edge', () => {
    expect(getSnapPointSwipeMovement(0, -150)).toBeCloseTo(-Math.sqrt(150));
    expect(getSnapPointSwipeMovement(100, -250)).toBeCloseTo(-Math.sqrt(150) - 100);
  });
});

describe('closestSnapPointIndex', () => {
  const points = [
    { value: '300px', height: 300, offset: 100 },
    { value: '200px', height: 200, offset: 200 },
    { value: '100px', height: 100, offset: 300 },
  ];

  it('uses offsets by default and keeps the first point on ties', () => {
    expect(closestSnapPointIndex(points, 280)).toBe(2);
    expect(closestSnapPointIndex(points, 150)).toBe(0);
  });

  it('can match the active height instead of the offset', () => {
    expect(closestSnapPointIndex(points, 120, 'height')).toBe(2);
  });

  it('returns -1 when there are no points', () => {
    expect(closestSnapPointIndex([], 100)).toBe(-1);
  });
});
