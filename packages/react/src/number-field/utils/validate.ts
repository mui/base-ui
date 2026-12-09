import { clamp } from '@base-ui/utils/clamp';
import { getFormatter } from '@base-ui/utils/formatNumber';
import { getDecimalPrecision, shiftDecimal } from '../../utils/decimal';
import { parseNumber } from './parse';

// A relative factor scaled by the step size when snapping (`stepSize * STEP_EPSILON_FACTOR`).
const STEP_EPSILON_FACTOR = 1e-10;
// An absolute cap (in the value's own units) on how far floating-point cleanup may move a value.
// Equal to `STEP_EPSILON_FACTOR` only by coincidence — the two are independent and may diverge.
const MAX_FLOATING_POINT_CLEANUP_DELTA = 1e-10;

// The repo compiles against es2022 Intl types, so model NumberFormat v3 options locally.
// Delete this once tsconfig.base.json includes es2023.
type NumberFormatOptionsWithRounding = Intl.NumberFormatOptions & {
  roundingIncrement?: number | undefined;
  roundingMode?: string | undefined;
  roundingPriority?: string | undefined;
};

const roundingOptions = [
  'maximumFractionDigits',
  'minimumFractionDigits',
  'maximumSignificantDigits',
  'minimumSignificantDigits',
  'roundingIncrement',
  'roundingMode',
  'roundingPriority',
] as const;

export function hasNumberFormatRoundingOptions(
  format?: NumberFormatOptionsWithRounding,
): format is NumberFormatOptionsWithRounding {
  return format != null && roundingOptions.some((option) => format[option] != null);
}

function cleanWithinTolerance(
  value: number,
  tolerance: number,
  rounded = Number(value.toPrecision(15)),
) {
  return Math.abs(rounded - value) <= Math.min(tolerance, MAX_FLOATING_POINT_CLEANUP_DELTA)
    ? rounded
    : value;
}

export function removeFloatingPointErrors(value: number, format?: NumberFormatOptionsWithRounding) {
  if (!Number.isFinite(value)) {
    return value;
  }

  if (!hasNumberFormatRoundingOptions(format)) {
    // Cap cleanup at both the floating-point tolerance and an absolute delta, so rounding
    // a large number to 15 significant digits cannot erase a meaningful fraction.
    return cleanWithinTolerance(value, Number.EPSILON * Math.max(1, Math.abs(value)));
  }

  const formatter = getFormatter('en-US', {
    ...format,
    // These options alter only display decoration, not numeric rounding.
    signDisplay: 'auto',
    currencySign: 'standard',
    notation: format.notation === 'compact' ? 'standard' : format.notation,
    useGrouping: false,
  } as NumberFormatOptionsWithRounding);
  const roundedText = formatter.format(value);
  const roundedValue = parseNumber(roundedText, 'en-US', format);

  return roundedValue !== null && formatter.format(roundedValue) === roundedText
    ? roundedValue
    : value;
}

// The positive remainder gives a point's position within a tick, even below the grid origin.
function modulo(value: number, size: number) {
  const remainder = value % size;
  return remainder < 0 ? remainder + size : remainder;
}

// An app may supply 7 * 0.1 as 0.7000000000000001. Recover the shorter decimal only if
// the difference is within floating-point noise and negligible compared with the active step.
function stepOperand(value: number, step: number, places: number, snap = false) {
  if (getDecimalPrecision(value) <= places) {
    return value;
  }

  const tolerance = Math.abs(step) * STEP_EPSILON_FACTOR;
  if (snap) {
    // A price difference can lose several significant digits to cancellation. Recover the
    // nearby decimal at grid precision before the extra places force an unsafe integer scale.
    const rounded = shiftDecimal(Math.round(shiftDecimal(value, places)), -places);
    return cleanWithinTolerance(value, tolerance, rounded);
  }

  return cleanWithinTolerance(value, Math.min(Number.EPSILON * Math.abs(value), tolerance));
}

// Shift the decimal point before adding. A fractional scrub or an unsafe integer calculation
// uses the floating-point fallback. Only snapping needs the grid origin.
function stepExactly(
  previousValue: number,
  steps: number,
  step: number,
  base: number | undefined,
  nearest: boolean,
) {
  const stepPlaces = getDecimalPrecision(step);
  const gridBase = stepOperand(base ?? 0, step, stepPlaces);
  const gridPlaces = Math.max(stepPlaces, getDecimalPrecision(gridBase));
  const previous = stepOperand(previousValue, step, gridPlaces, base !== undefined && !nearest);
  const places = Math.max(getDecimalPrecision(previous), gridPlaces);

  const start = shiftDecimal(previous, places);
  const stride = shiftDecimal(step, places);
  const origin = shiftDecimal(gridBase, places);
  const delta = steps * stride;
  let result = start + delta;

  if (![start, stride, origin, delta, result].every(Number.isSafeInteger)) {
    return undefined;
  }

  if (base !== undefined) {
    const size = Math.abs(stride);
    // Reduce both coordinates first: the distance between two safe integers can be unsafe.
    const offset = modulo(result, size) - modulo(origin, size);
    result += snapDistance(offset, stride, nearest) - offset;
  }

  return Number.isSafeInteger(result) ? shiftDecimal(result, -places) : undefined;
}

// The signed divisor gives directional snapping and breaks nearest-tick ties in the step direction.
function snapDistance(distance: number, step: number, nearest: boolean) {
  return (nearest ? Math.round : Math.floor)(distance / step) * step;
}

export function toValidatedNumber(
  value: number | null,
  step: number | undefined,
  minWithDefault: number,
  maxWithDefault: number,
  base: number | undefined,
  format: NumberFormatOptionsWithRounding | undefined,
  small: boolean,
  shouldClamp: boolean,
  steps?: number,
) {
  if (value === null) {
    return value;
  }

  const target = step !== undefined && steps !== undefined ? value + step * steps : value;
  const wholeMove = steps !== undefined && Number.isInteger(steps);
  const exactValue = step && wholeMove ? stepExactly(value, steps, step, base, small) : undefined;

  // Small (alt-key) steps snap to the nearest tick; regular steps snap in the step direction.
  let nextValue =
    exactValue ??
    (step && base !== undefined
      ? base + snapDistance(target - base + step * STEP_EPSILON_FACTOR, step, small)
      : target);

  // Clamp before rounding so a value just outside a fractional boundary (e.g. `0.4` with
  // `min: 0.6`) is pulled in range first, then clamp again after rounding in case rounding
  // nudges it back out. Both passes are needed for non-integer bounds.
  if (shouldClamp) {
    nextValue = clamp(nextValue, minWithDefault, maxWithDefault);
  }

  // Only the floating-point step fallback can introduce arithmetic noise. Cleaning an exact
  // step can discard meaningful digits, for example the increment from 0.1 to 0.1000000000000001.
  const explicitRounding = hasNumberFormatRoundingOptions(format);
  if ((step == null || exactValue !== undefined) && !explicitRounding) {
    return nextValue;
  }

  nextValue = removeFloatingPointErrors(nextValue, format);

  // Beyond the safe integer scale, snapping or cleanup can erase or reverse a whole step.
  // Keep the representable movement in that case. Explicit rounding and bounds still win.
  if (
    wholeMove &&
    !explicitRounding &&
    Math.sign(nextValue - value) !== Math.sign(target - value)
  ) {
    nextValue = target;
  }

  return shouldClamp ? clamp(nextValue, minWithDefault, maxWithDefault) : nextValue;
}
