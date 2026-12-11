export function getDecimalPrecision(value: number) {
  if (Number.isInteger(value)) {
    return 0;
  }

  const [coefficient, exponent = '0'] = String(value).split('e');
  return Math.max(0, (coefficient.split('.')[1]?.length ?? 0) - Number(exponent));
}

export function shiftDecimal(value: number, exponentDelta: number) {
  if (exponentDelta === 0) {
    return value;
  }

  const [coefficient, exponent = '0'] = String(value).split('e');
  return Number(`${coefficient}e${Number(exponent) + exponentDelta}`);
}
