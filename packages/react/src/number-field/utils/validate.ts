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

export function hasNumberFormatRoundingOptions(
  format?: NumberFormatOptionsWithRounding,
): format is NumberFormatOptionsWithRounding {
  return (
    format?.maximumFractionDigits != null ||
    format?.minimumFractionDigits != null ||
    format?.maximumSignificantDigits != null ||
    format?.minimumSignificantDigits != null ||
    format?.roundingIncrement != null ||
    format?.roundingMode != null ||
    format?.roundingPriority != null
  );
}

export function removeFloatingPointErrors(value: number, format?: NumberFormatOptionsWithRounding) {
  if (!Number.isFinite(value)) {
    return value;
  }

  if (!hasNumberFormatRoundingOptions(format)) {
    // Clean binary floating-point noise (e.g. `0.1 + 0.2`) without discarding legitimate
    // precision. The cleanup is delta-bounded, so it cannot tell noise apart from real digits
    // that fall within the same epsilon: arithmetic that produces sub-epsilon precision (e.g.
    // accumulating a high-significance `step` past the first tick) is normalized to ~15
    // significant digits.
    const roundedValue = parseFloat(value.toPrecision(15));
    const cleanupDelta = Math.abs(roundedValue - value);
    // Cap the cleanup delta so `toPrecision(15)` cannot erase meaningful fractional values
    // at large magnitudes, where the relative epsilon alone is too permissive. The trade-off is
    // that from the `2^19` binade (~5.2e5) up, a single ULP exceeds the absolute cap, so genuine
    // stepping noise is left uncleaned there (e.g. `1000000.1 + 0.2` stays `1000000.2999999999`)
    // rather than risk corrupting real precision.
    const cleanupTolerance = Math.min(
      Number.EPSILON * Math.max(1, Math.abs(value)),
      MAX_FLOATING_POINT_CLEANUP_DELTA,
    );

    return cleanupDelta <= cleanupTolerance ? roundedValue : value;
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

export type StepMovement = { previousValue: number; steps: number };

// Shift the decimal point before adding. A fractional scrub or an unsafe integer calculation
// uses the floating-point fallback. Only snapping needs the grid origin.
function stepExactly(
  { previousValue, steps }: StepMovement,
  step: number,
  base: number,
  snap: boolean,
  nearest: boolean,
) {
  if (!Number.isInteger(steps)) {
    return undefined;
  }

  const places = Math.max(
    getDecimalPrecision(previousValue),
    getDecimalPrecision(step),
    snap ? getDecimalPrecision(base) : 0,
  );
  const start = shiftDecimal(previousValue, places);
  const stride = shiftDecimal(step, places);
  const delta = steps * stride;
  let result = start + delta;
  if (![start, stride, delta, result].every(Number.isSafeInteger)) {
    return undefined;
  }

  if (snap) {
    const origin = shiftDecimal(base, places);
    if (!Number.isSafeInteger(origin)) {
      return undefined;
    }
    const size = Math.abs(stride);
    // Reduce both coordinates first: the distance between two safe integers can be unsafe.
    const down = modulo(modulo(result, size) - modulo(origin, size), size);
    if (down !== 0) {
      const up = size - down;
      const roundUp = nearest ? up < down || (up === down && step > 0) : step < 0;
      result += roundUp ? up : -down;
    }
  }
  return Number.isSafeInteger(result) ? shiftDecimal(result, -places) : undefined;
}

function snapToStep(value: number, base: number, step: number, nearest: boolean) {
  const stepSize = Math.abs(step);
  const direction = Math.sign(step);
  const tolerance = stepSize * STEP_EPSILON_FACTOR * direction;
  const rawSteps = value - base + tolerance;

  if (nearest) {
    return base + Math.round(rawSteps / step) * step;
  }

  const snappedSteps =
    direction > 0 ? Math.floor(rawSteps / stepSize) : Math.ceil(rawSteps / stepSize);
  return base + snappedSteps * stepSize;
}

export function toValidatedNumber(
  value: number | null,
  step: number | undefined,
  minWithDefault: number,
  maxWithDefault: number,
  minWithZeroDefault: number,
  format: NumberFormatOptionsWithRounding | undefined,
  snapOnStep: boolean,
  small: boolean,
  shouldClamp: boolean,
  movement?: StepMovement,
) {
  if (value === null) {
    return value;
  }

  let nextValue = value;
  let exactValue: number | undefined;

  if (step) {
    // Snap before clamping so non-step-aligned boundaries stay reachable. Small (alt-key) steps
    // snap to the nearest multiple; regular steps snap directionally.
    const base =
      small || minWithDefault === Number.MIN_SAFE_INTEGER ? minWithZeroDefault : minWithDefault;

    exactValue = movement && stepExactly(movement, step, base, snapOnStep, small);
    nextValue = exactValue ?? (snapOnStep ? snapToStep(value, base, step, small) : value);
  }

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
    movement &&
    !explicitRounding &&
    Number.isInteger(movement.steps) &&
    Math.sign(nextValue - movement.previousValue) !== Math.sign(value - movement.previousValue)
  ) {
    nextValue = value;
  }
  return shouldClamp ? clamp(nextValue, minWithDefault, maxWithDefault) : nextValue;
}
