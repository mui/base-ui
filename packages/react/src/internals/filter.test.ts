import { expect, describe, it } from 'vitest';
import { getFilter } from './filter';

describe('getFilter', () => {
  it('caches different locales separately', () => {
    const filter1 = getFilter({ locale: new Intl.Locale('fr-FR') });
    const filter2 = getFilter({ locale: new Intl.Locale('en-US') });

    expect(filter1).not.toBe(filter2);
  });

  it('caches equivalent locale inputs', () => {
    const filter1 = getFilter({ locale: new Intl.Locale('fr-FR') });
    const filter2 = getFilter({ locale: 'fr-FR' });

    expect(filter1).toBe(filter2);
  });

  it('matches locale-aware substrings without accent sensitivity', () => {
    const contains = getFilter({ locale: 'en-US' }).contains;

    expect(contains('Résumé', 'resume')).toBe(true);
  });

  it('matches ASCII text ignoring case and punctuation', () => {
    const contains = getFilter({ locale: 'en-US' }).contains;

    expect(contains('Fix-Login flake', 'fix login')).toBe(true);
    expect(contains('Refactor sidebar', 'fix login')).toBe(false);
    expect(contains('cafe menu', 'café')).toBe(true);
  });

  it('keeps numeric and sort-tailored collation matches', () => {
    expect(getFilter({ locale: 'en-US', numeric: true }).contains('Item 1', '01')).toBe(true);
    expect(getFilter({ locale: 'en-US-u-kn' }).contains('Item 1', '01')).toBe(true);
    expect(getFilter({ locale: 'lt', usage: 'sort' }).contains('kiwi', 'y')).toBe(true);
  });

  it('respects punctuation when it is not ignored', () => {
    const contains = getFilter({ locale: 'en-US', ignorePunctuation: false }).contains;

    expect(contains('fix-login', 'fix-login')).toBe(true);
    expect(contains('fix login', 'fix-login')).toBe(false);
  });
});
