/**
 * Small hook returning the text direction for the active locale, for components
 * that need `dir` / `isRtl` without touching the DOM. Re-renders on locale
 * change because it reads the i18next instance via `useTranslation`. No `any`.
 */

import { useTranslation } from 'react-i18next';
import { FALLBACK_LOCALE, isRtlLocale, localeDirection, type LocaleDirection } from './locales';

export interface LocaleDirectionState {
  dir: LocaleDirection;
  isRtl: boolean;
  locale: string;
}

export function useLocaleDirection(): LocaleDirectionState {
  const { i18n } = useTranslation();
  const locale = i18n.language || FALLBACK_LOCALE;
  return {
    dir: localeDirection(locale),
    isRtl: isRtlLocale(locale),
    locale,
  };
}
