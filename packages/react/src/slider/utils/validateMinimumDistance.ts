export function validateMinimumDistance(
  values: number | readonly number[],
  step: number,
  minStepsBetweenValues: number,
) {
  if (!Array.isArray(values)) {
    return true;
  }

  const minDistance = Number((step * minStepsBetweenValues).toFixed(12));
  for (let i = 0; i < values.length - 1; i += 1) {
    if (!(Number(Math.abs(values[i] - values[i + 1]).toFixed(12)) >= minDistance)) {
      return false;
    }
  }
  return true;
}
