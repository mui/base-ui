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
export const ANY_MINUS_RE = /[-−－‒–—﹣]/gu;
export const ANY_PLUS_RE = /[+＋﹢]/gu;
export const ANY_MINUS_DETECT_RE = /[-−－‒–—﹣]/;
export const ANY_PLUS_DETECT_RE = /[+＋﹢]/;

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
  const digitFormatter = getFormatter(locale, {
    numberingSystem: options?.numberingSystem,
    useGrouping: false,
  });
  const digits = Array.from(digitFormatter.format(9876543210)).reverse();
  // Locale digits, alternate separators, and plus signs are always typeable.
  const keys = new Set([...digits, ...'.,．，٫٬+＋﹢']);

  function addSymbol(symbol: string) {
    for (const char of symbol) {
      keys.add(char);
    }
    if (SPACE_SEPARATOR_RE.test(symbol)) {
      keys.add(' ');
    }
  }

  FORMAT_SAMPLES.forEach((sample, index) => {
    formatter.formatToParts(sample).forEach(({ type, value }) => {
      if (index < 2) {
        symbols[type] = value;
      }
      if (type === 'currency' || type === 'unit') {
        labels.add(value.replace(FORMAT_CONTROL_GLOBAL_RE, ''));
      }
      // Compact suffixes can't be reversed. Numeric parts only repeat the locale digits.
      if (type !== 'compact') {
        addSymbol(value);
      }
    });
  });

  const decimal = getSeparator(digitFormatter, 'decimal') ?? '.';
  const defaultDecimal = options?.numberingSystem
    ? (getSeparator(getFormatter(locale), 'decimal') ?? '.')
    : decimal;
  addSymbol(decimal);

  // A grouped clipboard amount may target an ungrouped, scientific or compact display.
  // Keep the currency and numbering system when looking up the missing separator.
  const group =
    symbols.group ??
    getSeparator(
      getFormatter(locale, { ...options, notation: 'standard', useGrouping: true }),
      'group',
    );
  if (group) {
    addSymbol(/['’]/.test(group) ? "'’" : group);
  }

  const unit = options?.style === 'unit' ? options.unit : undefined;
  if (options?.style === 'percent' || unit === 'percent') {
    addSymbol('%٪％﹪');
  }
  if (options?.style === 'percent' || unit === 'permille') {
    addSymbol('‰؉');
  }
  const signedKeys = new Set([
    ...keys,
    ...'-−－‒–—﹣',
    ...(options?.currencySign === 'accounting' ? '()' : ''),
  ]);

  return {
    ...symbols,
    decimal,
    defaultDecimal,
    alternateDecimalGroup: !symbols.group && (group === '.' || group === defaultDecimal),
    group,
    digits,
    keys,
    signedKeys,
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

function getSeparator(formatter: Intl.NumberFormat, type: 'group' | 'decimal') {
  return formatter.formatToParts(FORMAT_SAMPLES[0]).find((part) => part.type === type)?.value;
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
    group,
    decimal,
    defaultDecimal,
    alternateDecimalGroup,
    exponentSeparator,
    labels,
    digits,
  } = getNumberLocaleDetails(computedLocale, options);

  // Normalize unicode minus/plus to ASCII, handle leading/trailing signs
  input = input.replace(ANY_MINUS_RE, '-').replace(ANY_PLUS_RE, '+');

  let isNegative = false;

  // Strips a matched sign (leading "-12" / trailing "1234-") or the opening parenthesis of an
  // accounting negative ("(12)") while recording negativity.
  const takeSign = (match: string, sign: string) => {
    if (sign !== '+') {
      isNegative = true;
    }
    return '';
  };

  input = input.replace(/^\s*([+-])/, takeSign);

  // Remove the formatter's own labels while they still match exactly, so a `.` inside a label
  // (`st. C`) can't be read as a separator.
  labels.forEach((label) => {
    input = input.replaceAll(label, '');
  });

  // Numeral systems to ASCII digits
  const toAsciiDigits = (text: string) =>
    text.replace(/[\p{Nd}零〇一二三四五六七八九]/gu, (ch) => {
      const localeDigit = digits.indexOf(ch);
      const hanDigit = HAN_NUMERALS.indexOf(ch);
      if (localeDigit !== -1) {
        return String(localeDigit);
      }
      if (hanDigit !== -1) {
        return String(Math.max(hanDigit - 1, 0));
      }
      // ASCII, Arabic-Indic, Persian and fullwidth digit ranges all start on a multiple of 16.
      return isNumeralChar(ch) ? String(ch.charCodeAt(0) % 16) : ch;
    });

  input = toAsciiDigits(input);
  // The exponent separator can contain digits (`×۱۰^` in fa-IR), typed in either numeral system
  if (exponentSeparator) {
    input = input.replaceAll(toAsciiDigits(exponentSeparator), 'e');
  }
  // Read a trailing sign once labels, digits and exponents are resolved (`12 kg-`, `一二-`). A
  // hyphen right after a letter belongs to a partly deleted label (`US-` from `US-Dollar`) or an
  // unfinished exponent (`1.3e-`).
  input = input.replace(/(?<![\p{L}\p{M}])([+-])\s*$/u, takeSign);

  // Accounting formats show negatives in parentheses, such as `($1.00)`. The opening one is enough,
  // so deleting the closing one while editing still reads as negative.
  if (options?.currencySign === 'accounting') {
    input = input.replace(/^\s*(\()/, takeSign);
  }

  // With grouping disabled, keep accepting a single alternate decimal (`1.5` in de-DE).
  // An explicit locale decimal or repeated separators disambiguate grouped input.
  if (
    group &&
    (!alternateDecimalGroup ||
      input.includes(decimal) ||
      input.indexOf(group) !== input.lastIndexOf(group))
  ) {
    let groupPattern: string | RegExp = group;
    if (/\p{Zs}/u.test(group)) {
      groupPattern = /\p{Zs}/gu;
    } else if (/['’]/.test(group)) {
      // Some environments format numbers with ASCII apostrophe and others with a curly apostrophe.
      groupPattern = /['’]/g;
    }
    input = input.replaceAll(groupPattern, '');
  }
  // Once groups are gone, a decimal always comes before a digit, so drop dots that don't, such
  // as the one left by a partially deleted unit label (`21,5 st.`). Symbols removed below don't
  // count (`0.，25`, `0.%25`).
  input = input.replace(/\.(?![，٬%٪％﹪‰؉]*\d)/g, '');

  let unformatted = input
    .replaceAll(decimal, '.')
    // A `numberingSystem` option changes the separator, but users may still type the locale's
    // usual one (`21,7` in de with Arabic digits)
    .replaceAll(defaultDecimal, '.')
    .replace(/[．٫]/g, '.') // FULLWIDTH_DECIMAL, ARABIC DECIMAL SEPARATOR (U+066B)
    .replace(/[，٬%٪％﹪‰؉]/g, '') // FULLWIDTH_GROUP, ARABIC THOUSANDS SEPARATOR, percent, permille
    // Remove the space a prefix label leaves behind (`R$ 13,00` → ` 13.00`), which would otherwise
    // separate the sign from the digits
    .trim();

  // Mixed-locale safety: keep only the last '.' as decimal
  unformatted = unformatted.replace(/\.(?=[^.]*\.)/g, '');

  // parseFloat otherwise accepts a numeric prefix before the infinity symbol.
  if (input.includes('∞')) {
    return null;
  }

  let num = parseFloat((isNegative ? '-' : '') + unformatted);

  // Check for a typed `%` after the labels are gone, so a unit whose label contains one
  // (`celsius-per-percent`) isn't rescaled
  if (PERMILLE_RE.test(input)) {
    num = shiftDecimal(num, -3);
  } else if (
    !(options?.style === 'unit' && options.unit === 'percent') &&
    (PERCENT_RE.test(input) || options?.style === 'percent')
  ) {
    num = shiftDecimal(num, -2);
  }

  return Number.isFinite(num) ? num : null;
}
