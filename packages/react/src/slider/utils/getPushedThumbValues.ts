import { clamp } from '@base-ui/utils/clamp';
import { roundFloatNoise } from './getThumbBounds';

/**
 * Returns a new array of slider values where attempting to move the thumb at `index`
 * beyond its neighbours "pushes" them while respecting `minStepsBetweenValues`.
 *
 * Positional arguments are deliberate: property names of an options object don't
 * minify, so passing them positionally keeps this internal helper smaller in the bundle.
 */
export function getPushedThumbValues(
  values: readonly number[],
  index: number,
  nextValue: number,
  min: number,
  max: number,
  step: number,
  minStepsBetweenValues: number,
  initialValues?: readonly number[] | undefined,
): number[] {
  const nextValues = values.slice();
  const minValueDifference = step * minStepsBetweenValues;
  const lastIndex = nextValues.length - 1;
  const baseInitialValues = initialValues ?? values;

  // The track is too short for every gap, so no push can satisfy them.
  const requiredLength = roundFloatNoise(lastIndex * minValueDifference);
  const trackLength = roundFloatNoise(max - min);
  if (requiredLength > trackLength) {
    return nextValues;
  }

  // The bounds that leave room for the other thumbs on each side.
  const getLowerBound = (i: number) => min + i * minValueDifference;
  const getUpperBound = (i: number) => max - (lastIndex - i) * minValueDifference;

  nextValues[index] = clamp(nextValue, getLowerBound(index), getUpperBound(index));

  for (let i = index + 1; i <= lastIndex; i += 1) {
    // `initialValues` can be shorter than `values`, so a missing entry must not win.
    nextValues[i] = clamp(
      baseInitialValues[i] < values[i] ? baseInitialValues[i] : values[i],
      nextValues[i - 1] + minValueDifference,
      getUpperBound(i),
    );
  }

  for (let i = index - 1; i >= 0; i -= 1) {
    nextValues[i] = clamp(
      baseInitialValues[i] > values[i] ? baseInitialValues[i] : values[i],
      getLowerBound(i),
      nextValues[i + 1] - minValueDifference,
    );
  }

  for (let i = 0; i <= lastIndex; i += 1) {
    nextValues[i] = Number(nextValues[i].toFixed(12));
  }

  return nextValues;
}
