/**
 * Layer 1 (interface chrome) singleton for react-i18next.
 *
 * Architecture (locked): docs/engineering/I18N_ARCHITECTURE.md
 *   1. Chrome  — this module + resources/<locale>/<namespace>.json + t()
 *   2. Content — content-translate Edge / translation_jobs (org-authored copy)
 *   3. Phil    — getActiveLocale() for prompt language; Phil UI chrome is Layer 1
 *
 * One LanguageSwitcher drives all three. This file only loads Layer 1 bundles.
 *
 * Detector: localStorage first, then navigator. Missing keys fall back to the
 * fallback locale, never the raw key string. No `any`. No em dashes.
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import {
  FALLBACK_LOCALE,
  SUPPORTED_LOCALES,
  resolveSupportedLocale,
  type SupportedLocale,
} from './locales';

/** localStorage key the detector reads and writes the chosen locale under. */
export const LOCALE_STORAGE_KEY = 'mindlight.locale';

/**
 * Auto-load every locale bundle under resources/<locale>/<namespace>.json so
 * adding a namespace or a locale is just adding a JSON file, with no edit here.
 * Uses Vite's eager glob (also supported by vitest). When the bundle set grows
 * large this can switch to a lazy (non-eager) glob plus an i18next backend.
 */
const bundleModules = import.meta.glob('./resources/*/*.json', { eager: true }) as Record<
  string,
  { default: Record<string, unknown> }
>;

function buildResources(
  modules: Record<string, { default: Record<string, unknown> }>,
): Record<string, Record<string, Record<string, unknown>>> {
  const resources: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [path, mod] of Object.entries(modules)) {
    const match = path.match(/\.\/resources\/([^/]+)\/([^/]+)\.json$/);
    if (!match) continue;
    const [, locale, namespace] = match;
    (resources[locale] ??= {})[namespace] = mod.default;
  }
  return resources;
}

/** Bundled translation resources, keyed locale -> namespace -> messages. */
export const i18nResources = buildResources(bundleModules);

/** Namespaces are whatever the fallback locale defines (drives lazy preload). */
export const I18N_NAMESPACES = Object.keys(i18nResources[FALLBACK_LOCALE] ?? {});

/** Default namespace components read from when they pass no namespace. */
export const DEFAULT_NAMESPACE = 'mapChrome';

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: i18nResources,
    supportedLngs: [...SUPPORTED_LOCALES],
    fallbackLng: FALLBACK_LOCALE,
    // `en-US` from the navigator resolves to the `en` bundle.
    load: 'languageOnly',
    ns: [...I18N_NAMESPACES],
    defaultNS: DEFAULT_NAMESPACE,
    // A missing key falls back to the fallback-locale value, never the raw key.
    returnEmptyString: false,
    returnNull: false,
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: LOCALE_STORAGE_KEY,
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

/**
 * The active locale resolved to the supported set. A non-React accessor so
 * non-component code (for example the Phil send handler) can read the locale
 * without a hook.
 */
export function getActiveLocale(): SupportedLocale {
  return resolveSupportedLocale(i18n.language);
}

export { i18n };
