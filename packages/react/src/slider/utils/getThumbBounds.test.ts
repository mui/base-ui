import { describe, expect, it } from 'vitest';
import { getThumbBounds } from './getThumbBounds';

describe('getThumbBounds', () => {
  it.each([
    { name: 'the slider limits for a single value', values: [50], index: 0, expected: [0, 100] },
    { name: 'its neighbors', values: [20, 40, 80], index: 1, expected: [20, 80] },
  ])('bounds a thumb by $name', ({ values, index, expected }) => {
    expect(getThumbBounds(values, index, { min: 0, max: 100, minDistance: 0 })).toEqual(expected);
  });

  it.each([
    { name: 'next', values: [-10, 0], index: 0, expected: [-10, 0] },
    { name: 'previous', values: [0, 10], index: 1, expected: [0, 10] },
  ])('bounds a thumb by a $name neighbor at 0', ({ values, index, expected }) => {
    expect(getThumbBounds(values, index, { min: -10, max: 10, minDistance: 0 })).toEqual(expected);
  });

  it.each([
    { name: 'from both neighbors', values: [20, 40, 80], index: 1, expected: [25, 75] },
    { name: 'but not from the slider limits', values: [20, 80], index: 0, expected: [0, 75] },
    { name: 'without leaving the track', values: [98, 99], index: 1, expected: [99, 100] },
    {
      name: 'unless it is already closer to both',
      values: [48, 50, 52],
      index: 1,
      expected: [50, 50],
    },
  ])('keeps the minimum distance $name', ({ values, index, expected }) => {
    expect(getThumbBounds(values, index, { min: 0, max: 100, minDistance: 5 })).toEqual(expected);
  });
});
