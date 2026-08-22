import { getFormatter } from '@base-ui/utils/formatNumber';
import { shiftDecimal } from '../../utils/decimal';

// Han numerals in digit order, with both zero forms first ('零' at 0, '〇' at 1), so a
// character's digit value is `max(indexOf - 1, 0)`.
const HAN_NUMERALS = '零〇一二三四五六七八九';

export const PERCENT_RE = /[%٪％﹪]/;
export const PERMILLE_RE = /[‰؉]/;

// Detection regexes (non-global to avoid lastIndex side effects). Arabic-Indic and Persian
// digits share one regex because both resolve to the `ar` locale heuristic.
export const ARABIC_PERSIAN_DETECT_RE = /[٠-٩۰-۹]/;
export const HAN_DETECT_RE = /[零〇一二三四五六七八九]/;

const ANY_NUMERAL_DETECT_RE = /[0-9٠-٩۰-۹０-９零〇一二三四五六七八九]/;

// Whether the character is a digit in any numeral system the field accepts.
export function isNumeralChar(char: string) {
  return ANY_NUMERAL_DETECT_RE.test(char);
}

const SPACE_SEPARATOR_RE = /\p{Zs}/u;

// Format/bidi control characters (e.g. the LRM/ALM marks RTL locales insert around exponent and
// currency signs). `parseNumber` strips these, so input validation must treat them as ignorable
// rather than rejecting the typed string. Non-global so it's safe for repeated `.test(char)`.
export const FORMAT_CONTROL_DETECT_RE = /\p{Cf}/u;
const FORMAT_CONTROL_GLOBAL_RE = /\p{Cf}/gu;

// Every locale that separates thousands with '.' uses groups of exactly three digits, with one to
// three in the leading group. Digits are ASCII and signs are stripped by the time these run.
const LEADING_GROUP_RE = /^\d{1,3}$/;
const GROUP_RE = /^\d{3}$/;

/**
 * Whether dot-separated text can be read as a grouped number — `['1', '234', '567', '89']` can,
 * `['1', '2', '3']` cannot. Only the parts before the final dot are grouping candidates; the last
 * part is the fractional digits and is left for `parseFloat` to judge.
 */
function isPlausiblyGrouped(parts: string[]) {
  return LEADING_GROUP_RE.test(parts[0]) && parts.slice(1, -1).every((part) => GROUP_RE.test(part));
}

export const ANY_MINUS_RE = /[-−－‒–—﹣]/gu;
export const ANY_PLUS_RE = /[+＋﹢]/gu;
export const ANY_MINUS_DETECT_RE = /[-−－‒–—﹣]/;
export const SIGN_RE = /[-−－‒–—﹣+＋﹢]/;
const MINUS_SIGNS = '-−－‒–—﹣';

// The first two samples expose separators in locales that group only large numbers (ee)
// or abbreviate millions (compact de). The remaining samples cover plural labels, including
// `7 n-acra` in ga and `1,01 euro` versus `1,02 eura` in bs.
const FORMAT_SAMPLES = [
  1111111.1, 11111.1, 0, 1, 2, 3, 5, 6, 7, 11, 21, 100, 0.02, 1.01, 1.5, 1.49, 1e6,
];

function getLocaleDetails(
  formatter: Intl.NumberFormat,
  locale?: Intl.LocalesArgument,
  options?: Intl.NumberFormatOptions,
) {
  const symbols: Partial<Record<Intl.NumberFormatPartTypes, string>> = {};
  const labels = new Set<string>();
  const digits: string[] = [];
  const groups = new Set<string>();
  const decimals = new Set<string>();
  let keys = '.,．，٫٬+＋﹢';

  function readParts(source: Intl.NumberFormat, sample: number, collectDigits = false) {
    let integer = '';
    for (const { type, value } of source.formatToParts(sample)) {
      symbols[type] ??= value;
      if (type === 'decimal') {
        decimals.add(value);
      } else if (type === 'group') {
        groups.add(value);
      } else if (
        type === 'currency' ||
        type === 'unit' ||
        (type === 'literal' && /\p{L}/u.test(value))
      ) {
        labels.add(value.replace(FORMAT_CONTROL_GLOBAL_RE, ''));
      } else if (collectDigits && type === 'integer') {
        integer += value;
      }

      if (type !== 'compact') {
        keys += type === 'group' && /['’]/.test(value) ? "'’" : value;
      }
    }

    if (collectDigits) {
      digits.unshift(...Array.from(integer).reverse());
    }
  }

  FORMAT_SAMPLES.forEach((sample) => readParts(formatter, sample));
  const displayGroup = symbols.group;

  // Even an ungrouped integer display accepts a grouped fractional amount. Currency can
  // have its own separators; try its format first, then the configured and native digits.
  const digitSample = 9876543210.1;
  if (options?.style === 'currency') {
    const { style, currency, currencyDisplay, numberingSystem } = options;
    readParts(
      getFormatter(locale, {
        style,
        currency,
        currencyDisplay,
        numberingSystem,
        minimumFractionDigits: 1,
        useGrouping: true,
      }),
      digitSample,
    );
  }
  if (options?.numberingSystem) {
    readParts(
      getFormatter(locale, { numberingSystem: options.numberingSystem, useGrouping: true }),
      digitSample,
      true,
    );
  }

  readParts(getFormatter(locale, { useGrouping: true }), digitSample, true);

  if (SPACE_SEPARATOR_RE.test(keys)) {
    keys += ' ';
  }

  const unit = options?.style === 'unit' ? options.unit : undefined;
  if (options?.style === 'percent' || unit === 'percent') {
    keys += '%٪％﹪';
  }
  if (options?.style === 'percent' || unit === 'permille') {
    keys += '‰؉';
  }

  // A minus in an exponent or label makes all supported minus variants typeable.
  if (ANY_MINUS_DETECT_RE.test(keys)) {
    keys += MINUS_SIGNS;
  }

  return {
    ...symbols,
    decimal: symbols.decimal ?? '.',
    group: displayGroup,
    decimals: Array.from(decimals),
    groups,
    digits,
    keys,
    signedKeys: keys + MINUS_SIGNS + (options?.currencySign === 'accounting' ? '()' : ''),
    // Strip longer labels first, so a short unit like `g` can't cut into `grame`.
    labels: Array.from(labels).sort((a, b) => b.length - a.length),
  };
}

const localeDetails = new WeakMap<Intl.NumberFormat, ReturnType<typeof getLocaleDetails>>();

export function getNumberLocaleDetails(
  locale?: Intl.LocalesArgument,
  options?: Intl.NumberFormatOptions,
) {
  const formatter = getFormatter(locale, options);
  let details = localeDetails.get(formatter);
  if (!details) {
    details = getLocaleDetails(formatter, locale, options);
    localeDetails.set(formatter, details);
  }

  return details;
}

export function parseNumber(
  formattedNumber: string,
  locale?: Intl.LocalesArgument,
  options?: Intl.NumberFormatOptions,
) {
  // Normalize control characters and whitespace; remove bidi/format controls
  let input = formattedNumber.replace(FORMAT_CONTROL_GLOBAL_RE, '').trim();

  // Heuristic locale detection
  let computedLocale = locale;
  if (computedLocale === undefined) {
    if (ARABIC_PERSIAN_DETECT_RE.test(input)) {
      computedLocale = 'ar';
    } else if (HAN_DETECT_RE.test(input)) {
      computedLocale = 'zh';
    }
  }

  const {
    groups,
    decimals,
    decimal,
    group: displayGroup,
    exponentSeparator,
    labels,
    digits,
  } = getNumberLocaleDetails(computedLocale, options);

  // Normalize unicode minus/plus to ASCII, handle leading/trailing signs
  input = input.replace(ANY_MINUS_RE, '-').replace(ANY_PLUS_RE, '+');

  // Remove whole labels before interpreting punctuation inside them. In pt-CV the narrow
  // dollar sign can also be the decimal separator (12$50 $); keep it between digits.
  const labeledInput = input;
  for (const label of labels) {
    if (label !== decimal) {
      input = input.replaceAll(label, '');
    }
  }

  // Read percent signs after stripping labels such as celsius-per-percent. Remove the sign
  // before inspecting the digits, since it can be a prefix or a suffix.
  const percent = PERCENT_RE.test(input);
  const permille = PERMILLE_RE.test(input);
  let displayPunctuation = input !== labeledInput || percent || permille;
  input = input.replace(/[%٪％﹪‰؉]/g, '');

  // Numeral systems to ASCII digits
  const toAsciiDigits = (text: string, readInput = false) =>
    text.replace(/[\p{Nd}零〇一二三四五六七八九]/gu, (ch) => {
      const localeDigit = digits.indexOf(ch);
      const hanDigit = HAN_NUMERALS.indexOf(ch);
      if (localeDigit !== -1) {
        // Native digits come first. A digit exclusive to the configured system identifies it.
        if (readInput && localeDigit >= 10) {
          displayPunctuation = true;
        }
        return String(localeDigit % 10);
      }

      if (hanDigit !== -1) {
        return String(Math.max(hanDigit - 1, 0));
      }

      // ASCII, Arabic-Indic, Persian and fullwidth digit ranges all start on a multiple of 16.
      return isNumeralChar(ch) ? String(ch.charCodeAt(0) % 16) : ch;
    });

  input = toAsciiDigits(input, true);

  // The exponent separator can contain digits (`×۱۰^` in fa-IR), typed in either numeral system
  if (exponentSeparator) {
    input = input.replaceAll(toAsciiDigits(exponentSeparator), 'e');
  }

  // The opening parenthesis is enough while the user edits an accounting amount.
  if (options?.currencySign === 'accounting') {
    input = input.replace(/^\s*\(/, '-');
  }

  // Read signs after stripping labels. A trailing hyphen in a partial label (US-) or an
  // unfinished exponent (1.3e-) belongs to the text.
  let isNegative = false;
  input = input.replace(/^\s*[+-]\s*|(?<![\p{L}\p{M}])[+-]\s*$/gu, (sign) => {
    isNegative ||= sign.includes('-');
    return '';
  });

  // Use the last decimal when the clipboard and the field have different punctuation.
  // With a retained label, the display's first group may be incomplete after deletion.
  // An ungrouped display still recognizes a complete group, e.g. 12.345 € in de-DE.
  const labeledGroup =
    displayPunctuation &&
    (displayGroup && /^\s*\d+(\D+)/u.exec(input)?.[1] === displayGroup
      ? displayGroup
      : /^\s*[1-9]\d{0,2}(\D+)\d{3}(?!\d)/u.exec(input)?.[1]);
  const textWithGroups = input;
  const lastDecimal = Math.max(...decimals.map((mark) => textWithGroups.lastIndexOf(mark)));

  for (const separator of groups) {
    const index = textWithGroups.indexOf(separator);
    const isDecimal =
      index >= 0 &&
      index === textWithGroups.lastIndexOf(separator) &&
      (index === lastDecimal ||
        (lastDecimal < 0 && separator === '.' && separator !== displayGroup)) &&
      (separator === decimal || separator !== labeledGroup);
    if (isDecimal) {
      continue;
    }

    let groupPattern: string | RegExp = separator;
    if (SPACE_SEPARATOR_RE.test(separator)) {
      groupPattern = /\p{Zs}/gu;
    } else if (/['’]/.test(separator)) {
      groupPattern = /['’]/g;
    }
    input = input.replaceAll(groupPattern, '');
  }

  for (const mark of decimals) {
    input = input.replaceAll(mark, '.');
  }

  let unformatted = input
    .replace(/[．٫]/g, '.') // FULLWIDTH_DECIMAL, ARABIC DECIMAL SEPARATOR (U+066B)
    .replace(/[，٬]/g, '') // FULLWIDTH_GROUP, ARABIC THOUSANDS SEPARATOR
    // Drop dots left by an edited label (21,5 st.) after removing intervening symbols.
    .replace(/\.(?!\d)/g, '')
    // Remove the space a prefix label leaves behind (`R$ 13,00` → ` 13.00`), which would otherwise
    // separate the sign from the digits
    .trim();

  // Mixed-locale safety: keep only the last '.' as decimal, but only when the earlier dots sit
  // where a group separator can sit. A European-formatted paste reaching a US-locale field
  // arrives as `1.234.567.89`, and collapsing recovers the number the user meant. The same
  // collapse applied to `1.2.3` invents `12.3` — a number nobody typed, committed to `value` and
  // to the hidden input while the visible input still reads `1.2.3`. Text that is not plausibly
  // grouped is rejected instead, which is how every other unparseable string here behaves.
  const dotParts = unformatted.split('.');
  if (dotParts.length > 2 && !isPlausiblyGrouped(dotParts)) {
    return null;
  }
  unformatted = unformatted.replace(/\.(?=[^.]*\.)/g, '');

  // parseFloat otherwise accepts a numeric prefix before the infinity symbol.
  if (input.includes('∞')) {
    return null;
  }

  let num = parseFloat((isNegative ? '-' : '') + unformatted);

  if (permille) {
    num = shiftDecimal(num, -3);
  } else if (
    !(options?.style === 'unit' && options.unit === 'percent') &&
    (percent || options?.style === 'percent')
  ) {
    num = shiftDecimal(num, -2);
  }

  return Number.isFinite(num) ? num : null;
}
