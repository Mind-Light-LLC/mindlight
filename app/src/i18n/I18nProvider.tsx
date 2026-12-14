/**
 * App-root i18n provider.
 *
 * Wraps `I18nextProvider` so every routed surface sees the active locale, and
 * keeps the document's `lang` and `dir` attributes in sync with the active
 * locale on change, so a right-to-left locale (Arabic) flips the whole document
 * to `dir="rtl"` without a reload. Mount once, near the top of the provider
 * stack. No `any`. No em dashes.
 */

import { useEffect, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { i18n } from './i18n';
import { localeDirection } from './locales';

export interface I18nProviderProps {
  children: ReactNode;
}

export function I18nProvider({ children }: I18nProviderProps) {
  useEffect(() => {
    const applyDocumentLocale = (lng: string) => {
      const root = document.documentElement;
      root.setAttribute('lang', lng);
      root.setAttribute('dir', localeDirection(lng));
    };

    applyDocumentLocale(i18n.language);
    i18n.on('languageChanged', applyDocumentLocale);
    return () => {
      i18n.off('languageChanged', applyDocumentLocale);
    };
  }, []);

  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
