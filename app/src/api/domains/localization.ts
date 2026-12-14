import api from '@api/client';
import {
  buildLocaleFallbackChain,
  normalizeLocale,
  normalizeLocaleList,
  prepareLocalizationSettings,
  resolveSupportedLocale,
} from '@lib/localization';

export const localizationApi = {
  getProfileLocalization: (profileId: string) =>
    api.get('profiles', profileId, {
      select: 'id, preferred_locale, fallback_locales',
    }),

  updateProfileLocalization: (
    profileId: string,
    settings: { preferredLocale?: string; fallbackLocales?: unknown } = {},
  ) => {
    const prepared = prepareLocalizationSettings({
      preferredLocale: settings.preferredLocale,
      fallbackLocales: settings.fallbackLocales,
    });

    return api.update('profiles', profileId, {
      preferred_locale: prepared.preferredLocale,
      fallback_locales: prepared.fallbackLocales,
    });
  },

  getNonprofitLocalization: (nonprofitId: string) =>
    api.get('nonprofits', nonprofitId, {
      select: 'id, default_locale, supported_locales',
    }),

  updateNonprofitLocalization: (
    nonprofitId: string,
    settings: { defaultLocale?: string; supportedLocales?: unknown } = {},
  ) => {
    const prepared = prepareLocalizationSettings({
      defaultLocale: settings.defaultLocale,
      supportedLocales: settings.supportedLocales,
    });

    return api.update('nonprofits', nonprofitId, {
      default_locale: prepared.defaultLocale,
      supported_locales: prepared.supportedLocales,
    });
  },

  listTranslationJobs: (filters = {}, options = {}) =>
    api.list('translation_jobs', filters, {
      orderBy: 'created_at',
      ascending: false,
      ...options,
    }),

  requestTranslationJob: ({
    nonprofitId = null,
    entityType,
    entityId = null,
    sourceLocale = 'en',
    targetLocale,
    payload = {},
  }) =>
    api.rpc('queue_translation_job', {
      target_nonprofit_id: nonprofitId,
      target_entity_type: entityType,
      target_entity_id: entityId,
      job_source_locale: normalizeLocale(sourceLocale),
      job_target_locale: normalizeLocale(targetLocale),
      job_payload: payload,
    }),

  cancelTranslationJob: (jobId, errorMessage = null) =>
    api.update('translation_jobs', jobId, {
      status: 'cancelled',
      error_message: errorMessage,
    }),

  buildFallbackChain: (locale, fallbackLocales, defaultLocale) =>
    buildLocaleFallbackChain(locale, fallbackLocales, defaultLocale),

  resolveSupportedLocale: (requestedLocale, supportedLocales, defaultLocale) =>
    resolveSupportedLocale(requestedLocale, supportedLocales, defaultLocale),

  normalizeLocale,
  normalizeLocaleList,
};
