import { describe, expect, it } from 'vitest';
import { getDraggedRange } from './getDraggedRange';

describe('getDraggedRange', () => {
  it('moves the range by delta and keeps its width', () => {
    expect(getDraggedRange([20, 60], 10, 0, 100, 1)).toEqual([30, 70]);
    expect(getDraggedRange([20, 60], -10, 0, 100, 1)).toEqual([10, 50]);
  });

  it('snaps delta to the nearest whole step', () => {
    expect(getDraggedRange([20, 60], 7, 0, 100, 5)).toEqual([25, 65]);
    expect(getDraggedRange([20, 60], 8, 0, 100, 5)).toEqual([30, 70]);
  });

  it('rounds half steps the same way as a thumb drag', () => {
    expect(getDraggedRange([20, 60], 5, 0, 100, 10)).toEqual([30, 70]);
    expect(getDraggedRange([20, 60], -5, 0, 100, 10)).toEqual([20, 60]);
  });

  it('keeps an off-grid range off the grid', () => {
    expect(getDraggedRange([12, 32], 10, 0, 100, 5)).toEqual([22, 42]);
  });

  it('stops at max and min without shrinking', () => {
    expect(getDraggedRange([20, 60], 100, 0, 100, 1)).toEqual([60, 100]);
    expect(getDraggedRange([20, 60], -100, 0, 100, 1)).toEqual([0, 40]);
  });

  it('does not move past a bound the range already touches', () => {
    expect(getDraggedRange([60, 100], 20, 0, 100, 1)).toEqual([60, 100]);
    expect(getDraggedRange([0, 40], -20, 0, 100, 1)).toEqual([0, 40]);
  });

  it('steps back inside max when rounding goes past it', () => {
    // 43 units of room rounds to 45 with a step of 5.
    expect(getDraggedRange([20, 57], 50, 0, 100, 5)).toEqual([60, 97]);
  });

  it('steps back inside min when rounding goes past it', () => {
    // 3 units of room rounds to -5 with a step of 5.
    expect(getDraggedRange([3, 40], -10, 0, 100, 5)).toEqual([3, 40]);
  });

  it('removes floating-point noise with decimal steps', () => {
    // 0.7 - 0.5 === 0.19999999999999996
    expect(getDraggedRange([0.1, 0.3], 0.7 - 0.5, 0, 1, 0.1)).toEqual([0.3, 0.5]);
  });

  it('moves every value when given more than two', () => {
    expect(getDraggedRange([10, 30, 50], 10, 0, 100, 1)).toEqual([20, 40, 60]);
  });
});
