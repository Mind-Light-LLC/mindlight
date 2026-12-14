import { describe, expect, it } from 'vitest';
import { FALLBACK_LOCALE, isRtlLocale, localeDirection, resolveSupportedLocale } from './locales';

describe('resolveSupportedLocale', () => {
  it('passes a supported locale through', () => {
    expect(resolveSupportedLocale('en')).toBe('en');
    expect(resolveSupportedLocale('es')).toBe('es');
    expect(resolveSupportedLocale('ar')).toBe('ar');
  });

  it('reduces a region tag to its supported base language', () => {
    expect(resolveSupportedLocale('es-MX')).toBe('es');
    expect(resolveSupportedLocale('ar-EG')).toBe('ar');
  });

  it('coerces an unsupported locale to the fallback', () => {
    expect(resolveSupportedLocale('zh')).toBe(FALLBACK_LOCALE);
    expect(resolveSupportedLocale('fr')).toBe(FALLBACK_LOCALE);
  });

  it('coerces null or undefined to the fallback', () => {
    expect(resolveSupportedLocale(null)).toBe(FALLBACK_LOCALE);
    expect(resolveSupportedLocale(undefined)).toBe(FALLBACK_LOCALE);
  });
});

describe('isRtlLocale and localeDirection', () => {
  it('treats Arabic as right-to-left', () => {
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('ar-EG')).toBe(true);
    expect(localeDirection('ar')).toBe('rtl');
  });

  it('treats English and Spanish as left-to-right', () => {
    expect(isRtlLocale('en')).toBe(false);
    expect(isRtlLocale('es')).toBe(false);
    expect(localeDirection('en')).toBe('ltr');
    expect(localeDirection('es')).toBe('ltr');
  });
});
