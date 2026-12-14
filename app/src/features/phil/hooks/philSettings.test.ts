import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPhilSettings,
  DEFAULT_PHIL_SETTINGS,
  SETTINGS_KEY,
  updatePhilSettings,
} from './philSettings';

describe('philSettings', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('buildPhilSettings should include the default Gemini model payload', () => {
    expect(buildPhilSettings()).toMatchObject({
      provider: 'google',
      model: DEFAULT_PHIL_SETTINGS.modelId,
      modelId: DEFAULT_PHIL_SETTINGS.modelId,
      reasoningPreset: 'auto',
      modelConfig: {
        provider: 'google',
        model: DEFAULT_PHIL_SETTINGS.modelId,
      },
    });
  });

  it('updatePhilSettings should merge model changes without losing existing values', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        responseLength: 'detailed',
      }),
    );

    updatePhilSettings({ modelId: 'gemini-2.5-pro' });

    expect(buildPhilSettings()).toMatchObject({
      responseLength: 'detailed',
      model: 'gemini-2.5-pro',
      modelId: 'gemini-2.5-pro',
      reasoningPreset: 'auto',
      provider: 'google',
    });
  });

  it('buildPhilSettings forwards reasoning preset for tactical payloads', () => {
    updatePhilSettings({ reasoningPreset: 'thorough' });
    expect(buildPhilSettings()).toMatchObject({
      reasoningPreset: 'thorough',
    });
  });
});
