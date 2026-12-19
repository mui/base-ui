import { clamp } from '@base-ui/utils/clamp';
import { addDecimalValues } from '../../utils/decimal';
import { roundValueToStep } from './roundValueToStep';

/**
 * Moves every value by `delta`, keeping the distances between them, and keeps the range
 * within `[min, max]`. The offset snaps to whole steps, rounded like a thumb drag.
 * `delta` should be measured from the start of the drag so rounding can't build up.
 */
export function getDraggedRange(
  values: readonly number[],
  delta: number,
  min: number,
  max: number,
  step: number,
): number[] {
  const minOffset = addDecimalValues(min, -values[0]);
  const maxOffset = addDecimalValues(max, -values[values.length - 1]);

  let offset = roundValueToStep(clamp(delta, minOffset, maxOffset), step, 0);

  // Rounding to the nearest step can go up to half a step past a bound.
  if (offset > maxOffset) {
    offset = addDecimalValues(offset, -step);
  } else if (offset < minOffset) {
    offset = addDecimalValues(offset, step);
  }

  return values.map((value) => addDecimalValues(value, offset));
}
