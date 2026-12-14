/**
 * @module i18n
 *
 * Layer 1 (chrome) import surface. Contract:
 * docs/engineering/I18N_ARCHITECTURE.md
 *
 * Import the provider, direction hook, locale model, and non-React accessors
 * only via this barrel. Components may also import `useTranslation` from
 * `react-i18next`; it is re-exported here for convenience. No `any`. No em dashes.
 */

export { I18nProvider, type I18nProviderProps } from './I18nProvider';
export { useLocaleDirection, type LocaleDirectionState } from './useLocaleDirection';
export {
  SUPPORTED_LOCALES,
  FALLBACK_LOCALE,
  RTL_LOCALES,
  LOCALE_LABELS,
  isRtlLocale,
  localeDirection,
  resolveSupportedLocale,
  type SupportedLocale,
  type LocaleDirection,
} from './locales';
export {
  i18n,
  getActiveLocale,
  LOCALE_STORAGE_KEY,
  DEFAULT_NAMESPACE,
  I18N_NAMESPACES,
} from './i18n';
export { useTranslation } from 'react-i18next';
