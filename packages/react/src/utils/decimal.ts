export function getDecimalPrecision(value: number) {
  if (Number.isInteger(value)) {
    return 0;
  }

  const [coefficient, exponent = '0'] = String(value).split('e');
  return Math.max(0, (coefficient.split('.')[1]?.length ?? 0) - Number(exponent));
}

/**
 * Adds two numbers and rounds the sum to the greater of their decimal precisions,
 * dropping floating-point noise such as `0.1 + 0.2 = 0.30000000000000004`.
 */
export function addDecimalValues(a: number, b: number) {
  const precision = Math.max(getDecimalPrecision(a), getDecimalPrecision(b));
  return Number((a + b).toFixed(precision));
}

export function shiftDecimal(value: number, exponentDelta: number) {
  if (exponentDelta === 0) {
    return value;
  }

  const [coefficient, exponent = '0'] = String(value).split('e');
  return Number(`${coefficient}e${Number(exponent) + exponentDelta}`);
}
