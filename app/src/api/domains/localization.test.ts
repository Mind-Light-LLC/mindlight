import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    list: vi.fn(),
    rpc: vi.fn(),
  },
}));

import api from '../client';
import { localizationApi } from './localization';

describe('localizationApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gets profile localization fields only', async () => {
    api.get.mockResolvedValueOnce({ data: { id: 'u1' }, error: null });

    await localizationApi.getProfileLocalization('u1');

    expect(api.get).toHaveBeenCalledWith('profiles', 'u1', {
      select: 'id, preferred_locale, fallback_locales',
    });
  });

  it('normalizes and updates profile localization', async () => {
    api.update.mockResolvedValueOnce({ data: {}, error: null });

    await localizationApi.updateProfileLocalization('u1', {
      preferredLocale: 'ES-mx',
      fallbackLocales: ['fr', 'EN'],
    });

    expect(api.update).toHaveBeenCalledWith('profiles', 'u1', {
      preferred_locale: 'es-MX',
      fallback_locales: ['fr', 'en'],
    });
  });

  it('gets nonprofit localization fields only', async () => {
    api.get.mockResolvedValueOnce({ data: { id: 'np1' }, error: null });

    await localizationApi.getNonprofitLocalization('np1');

    expect(api.get).toHaveBeenCalledWith('nonprofits', 'np1', {
      select: 'id, default_locale, supported_locales',
    });
  });

  it('normalizes and updates nonprofit localization', async () => {
    api.update.mockResolvedValueOnce({ data: {}, error: null });

    await localizationApi.updateNonprofitLocalization('np1', {
      defaultLocale: 'pt-br',
      supportedLocales: ['EN', 'es-mx'],
    });

    expect(api.update).toHaveBeenCalledWith('nonprofits', 'np1', {
      default_locale: 'pt-BR',
      supported_locales: ['en', 'es-MX'],
    });
  });

  it('creates translation jobs with normalized locales', async () => {
    api.rpc.mockResolvedValueOnce({ data: 'job1', error: null });

    await localizationApi.requestTranslationJob({
      nonprofitId: 'np1',
      entityType: 'dashboard_tab',
      entityId: 'overview',
      sourceLocale: 'EN',
      targetLocale: 'es-mx',
      payload: { title: 'Overview' },
    });

    expect(api.rpc).toHaveBeenCalledWith('queue_translation_job', {
      target_nonprofit_id: 'np1',
      target_entity_type: 'dashboard_tab',
      target_entity_id: 'overview',
      job_source_locale: 'en',
      job_target_locale: 'es-MX',
      job_payload: { title: 'Overview' },
    });
  });

  it('lists translation jobs in reverse chronological order', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });

    await localizationApi.listTranslationJobs({ nonprofit_id: 'np1' });

    expect(api.list).toHaveBeenCalledWith(
      'translation_jobs',
      { nonprofit_id: 'np1' },
      expect.objectContaining({
        orderBy: 'created_at',
        ascending: false,
      }),
    );
  });
});
