const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export const SUPPORTED_APP_LOCALES = Object.freeze(['en', 'es', 'fr', 'pt-BR', 'ar', 'zh-CN']);

export const DEFAULT_LOCALE = 'en';

export const isValidLocale = (locale) =>
  typeof locale === 'string' && LOCALE_PATTERN.test(locale.trim());

export const normalizeLocale = (locale, fallback = DEFAULT_LOCALE) => {
  if (!isValidLocale(locale)) return fallback;

  const [language, ...rest] = locale.trim().split('-');
  if (rest.length === 0) return language.toLowerCase();

  return [language.toLowerCase(), ...rest.map((part) => part.toUpperCase())].join('-');
};

export const normalizeLocaleList = (locales: unknown, fallback = [DEFAULT_LOCALE]) => {
  if (!Array.isArray(locales) || locales.length === 0) return [...fallback];

  const normalized = locales.map((locale) => normalizeLocale(locale, null)).filter(Boolean);

  return normalized.length > 0 ? [...new Set(normalized)] : [...fallback];
};

export const buildLocaleFallbackChain = (
  locale,
  fallbackLocales = [DEFAULT_LOCALE],
  defaultLocale = DEFAULT_LOCALE,
) => {
  const normalizedLocale = normalizeLocale(locale, defaultLocale);
  const fallbackChain = normalizeLocaleList(fallbackLocales, [defaultLocale]);
  const languageOnly = normalizedLocale.includes('-') ? normalizedLocale.split('-')[0] : null;

  return [
    ...new Set([normalizedLocale, languageOnly, ...fallbackChain, defaultLocale].filter(Boolean)),
  ];
};

export const resolveSupportedLocale = (
  requestedLocale,
  supportedLocales = SUPPORTED_APP_LOCALES,
  defaultLocale = DEFAULT_LOCALE,
) => {
  const normalizedSupported = normalizeLocaleList(supportedLocales, [defaultLocale]);
  const normalizedRequested = normalizeLocale(requestedLocale, defaultLocale);

  if (normalizedSupported.includes(normalizedRequested)) return normalizedRequested;

  const languageOnly = normalizedRequested.split('-')[0];
  const partialMatch = normalizedSupported.find(
    (locale) => locale === languageOnly || locale.startsWith(`${languageOnly}-`),
  );

  return partialMatch || normalizeLocale(defaultLocale);
};

type PrepareLocalizationInput = {
  preferredLocale?: string;
  fallbackLocales?: unknown;
  defaultLocale?: string;
  supportedLocales?: unknown;
};

export const prepareLocalizationSettings = ({
  preferredLocale,
  fallbackLocales,
  defaultLocale,
  supportedLocales,
}: PrepareLocalizationInput = {}) => ({
  preferredLocale: normalizeLocale(preferredLocale),
  fallbackLocales: normalizeLocaleList(fallbackLocales),
  defaultLocale: normalizeLocale(defaultLocale),
  supportedLocales: normalizeLocaleList(supportedLocales),
});
