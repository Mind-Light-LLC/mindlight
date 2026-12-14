/**
 * Pilot locale model for the interface-i18n layer (pure, no React).
 *
 * This is the tight, typed PILOT set the react-i18next layer ships in this
 * foundation slice: English (source plus fallback), Spanish, and Arabic (the
 * right-to-left path). It is intentionally a subset of the broader app-locale
 * list in `@lib/localization` (`SUPPORTED_APP_LOCALES`); that module stays the
 * source of truth for DB-facing locale normalization, while this model governs
 * which locales the interface actually renders and how text direction resolves.
 *
 * No `any`. No em dashes.
 */

/** The locales the interface ships translations for in this slice. */
export type SupportedLocale = 'en' | 'es' | 'ar';

/** Text direction for a locale. */
export type LocaleDirection = 'ltr' | 'rtl';

/** Ordered list of supported interface locales. English is first (the source). */
export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ['en', 'es', 'ar'] as const;

/** The fallback locale used when a requested locale is not supported. */
export const FALLBACK_LOCALE: SupportedLocale = 'en';

/** The right-to-left locales in the pilot set. Arabic exercises the RTL path. */
export const RTL_LOCALES: ReadonlySet<SupportedLocale> = new Set<SupportedLocale>(['ar']);

/** Endonym label per locale, for the language switcher control. */
export const LOCALE_LABELS: Readonly<Record<SupportedLocale, string>> = {
  en: 'English',
  es: 'Español',
  ar: 'العربية',
};

/** Lowercase base language of a locale tag (e.g. `es-MX` -> `es`). */
function baseLanguage(locale: string): string {
  return (locale ?? '').trim().toLowerCase().split('-')[0];
}

/** True when the locale renders right-to-left (matches on base language). */
export function isRtlLocale(locale: string): boolean {
  return RTL_LOCALES.has(baseLanguage(locale) as SupportedLocale);
}

/** Resolve a locale string to its text direction. */
export function localeDirection(locale: string): LocaleDirection {
  return isRtlLocale(locale) ? 'rtl' : 'ltr';
}

/**
 * Coerce any input to a supported locale. An unsupported, empty, or non-string
 * input resolves to the fallback locale, so a persisted locale that is no longer
 * supported (or a browser language outside the pilot set) never renders raw keys.
 */
export function resolveSupportedLocale(input: string | null | undefined): SupportedLocale {
  if (typeof input !== 'string') return FALLBACK_LOCALE;
  const base = baseLanguage(input);
  return (SUPPORTED_LOCALES as readonly string[]).includes(base)
    ? (base as SupportedLocale)
    : FALLBACK_LOCALE;
}
