import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  buildLocaleFallbackChain,
  isValidLocale,
  normalizeLocale,
  normalizeLocaleList,
  prepareLocalizationSettings,
  resolveSupportedLocale,
} from './localization';

describe('localization utilities', () => {
  it('validates BCP 47 style locales', () => {
    expect(isValidLocale('en')).toBe(true);
    expect(isValidLocale('es-MX')).toBe(true);
    expect(isValidLocale('')).toBe(false);
    expect(isValidLocale(null)).toBe(false);
  });

  it('normalizes locale casing', () => {
    expect(normalizeLocale('EN')).toBe('en');
    expect(normalizeLocale('pt-br')).toBe('pt-BR');
    expect(normalizeLocale(undefined)).toBe(DEFAULT_LOCALE);
  });

  it('normalizes locale lists and deduplicates them', () => {
    expect(normalizeLocaleList(['EN', 'es-mx', 'es-MX'])).toEqual(['en', 'es-MX']);
    expect(normalizeLocaleList([])).toEqual([DEFAULT_LOCALE]);
  });

  it('builds a stable fallback chain', () => {
    expect(buildLocaleFallbackChain('es-MX', ['fr', 'en'])).toEqual(['es-MX', 'es', 'fr', 'en']);
  });

  it('resolves the nearest supported locale', () => {
    expect(resolveSupportedLocale('es-AR', ['en', 'es', 'fr'])).toBe('es');
    expect(resolveSupportedLocale('de', ['en', 'es'])).toBe('en');
  });

  it('prepares complete localization settings', () => {
    expect(
      prepareLocalizationSettings({
        preferredLocale: 'ES-mx',
        fallbackLocales: ['fr', 'EN'],
        defaultLocale: 'pt-br',
        supportedLocales: ['EN', 'PT-br', 'es'],
      }),
    ).toEqual({
      preferredLocale: 'es-MX',
      fallbackLocales: ['fr', 'en'],
      defaultLocale: 'pt-BR',
      supportedLocales: ['en', 'pt-BR', 'es'],
    });
  });
});
