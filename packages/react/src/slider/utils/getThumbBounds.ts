import { clamp } from '@base-ui/utils/clamp';

/**
 * Returns the lowest and highest value the thumb at `index` can move to while its neighbors stay
 * put. Clamping to these bounds keeps the values sorted and never brings them closer together
 * than `minDistance`.
 */
export function getThumbBounds(
  values: readonly number[],
  index: number,
  limits: ThumbLimits,
): [lowerBound: number, upperBound: number] {
  const { min, max, minDistance } = limits;
  const value = values[index];
  const previous = values[index - 1];
  const next = values[index + 1];
  const neighborLowerBound = previous === undefined ? min : offsetValue(previous, minDistance);
  const neighborUpperBound = next === undefined ? max : offsetValue(next, -minDistance);
  const lowerBound = clamp(neighborLowerBound, min, max);
  const upperBound = clamp(neighborUpperBound, min, max);

  // Values can start closer together than `minDistance`. Including the current value lets that
  // thumb move away from its neighbor, and never moves it against the direction of the input.
  return [Math.min(value, lowerBound), Math.max(value, upperBound)];
}

interface ThumbLimits {
  min: number;
  max: number;
  /** The smallest gap to a neighboring value: `step * minStepsBetweenValues`. */
  minDistance: number;
}

function offsetValue(value: number, distance: number) {
  // Rounding a value such as 100 / 3 without moving it could put a bound past the neighbor.
  return distance === 0 ? value : roundFloatNoise(value + distance);
}

/** Removes the noise that adding steps leaves, such as 0.30000000000000004. */
export function roundFloatNoise(value: number) {
  const fixedValue = value.toFixed(12);
  return Number(fixedValue);
}
