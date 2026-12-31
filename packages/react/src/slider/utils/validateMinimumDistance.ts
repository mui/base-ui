export function validateMinimumDistance(
  values: number | readonly number[],
  step: number,
  minStepsBetweenValues: number,
) {
  if (!Array.isArray(values)) {
    return true;
  }

  const minDistance = step * minStepsBetweenValues;
  for (let i = 0; i < values.length - 1; i += 1) {
    const a = values[i];
    const b = values[i + 1];
    // Subtraction can leave a gap just below the minimum (e.g. 0.5 - 0.4 for a 0.1 step).
    const tolerance = Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), minDistance);
    if (!(Math.abs(a - b) + tolerance >= minDistance)) {
      return false;
    }
  }
  return true;
}
