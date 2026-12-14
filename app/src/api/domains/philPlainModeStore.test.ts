import { describe, expect, it } from 'vitest';
import {
  aiModeFromTeamSettings,
  byokProviderDisplayLabel,
  isDeploymentPlainModeLocked,
  isPhilPlainModeActive,
  mergeAiModeIntoTeamSettings,
  mergePlainModeIntoTeamSettings,
  PHIL_PLAIN_MODE_SETTINGS_KEY,
  plainModeFromTeamSettings,
  resolvePhilRuntimeMode,
  shouldHideInAppPhilChat,
} from './philPlainModeStore';

describe('philPlainModeStore and 4-mode AI configuration', () => {
  it('resolves supported PHIL_MODE runtime values and defaults to cloud', () => {
    expect(resolvePhilRuntimeMode('off')).toBe('off');
    expect(resolvePhilRuntimeMode('PLAIN')).toBe('off');
    expect(resolvePhilRuntimeMode('bedrock')).toBe('bedrock');
    expect(resolvePhilRuntimeMode('aws-bedrock')).toBe('bedrock');
    expect(resolvePhilRuntimeMode('byok')).toBe('byok');
    expect(resolvePhilRuntimeMode('')).toBe('cloud');
    expect(resolvePhilRuntimeMode('unknown')).toBe('cloud');
  });

  it('detects deployment Plain Mode lock and when to hide in-app chat', () => {
    expect(isDeploymentPlainModeLocked('off')).toBe(true);
    expect(isDeploymentPlainModeLocked('cloud')).toBe(false);
    expect(shouldHideInAppPhilChat('plain', 'cloud')).toBe(true);
    expect(shouldHideInAppPhilChat('mcp_only', 'cloud')).toBe(true);
    expect(shouldHideInAppPhilChat('byok', 'cloud')).toBe(false);
    expect(shouldHideInAppPhilChat('managed', 'cloud')).toBe(false);
    expect(shouldHideInAppPhilChat('managed', 'off')).toBe(true);
  });

  it('reads strict boolean Plain Mode and 4-way philAiMode from team_settings', () => {
    expect(plainModeFromTeamSettings({ [PHIL_PLAIN_MODE_SETTINGS_KEY]: true })).toBe(true);
    expect(plainModeFromTeamSettings({ philAiMode: 'plain' })).toBe(true);
    expect(plainModeFromTeamSettings({ [PHIL_PLAIN_MODE_SETTINGS_KEY]: 'true' })).toBe(false);
    expect(aiModeFromTeamSettings({ philAiMode: 'byok' })).toBe('byok');
    expect(aiModeFromTeamSettings({ philAiMode: 'mcp_only' })).toBe('mcp_only');
    expect(aiModeFromTeamSettings({ philPlainMode: true })).toBe('plain');
    expect(aiModeFromTeamSettings(null)).toBe('managed');
  });

  it('merges philPlainMode and philAiMode without clobbering sibling keys', () => {
    const mergedPlain = mergePlainModeIntoTeamSettings(
      { philQualityReview: false, philAutonomyLevel: 'suggest' },
      true,
    );
    expect(mergedPlain).toEqual({
      philQualityReview: false,
      philAutonomyLevel: 'suggest',
      philPlainMode: true,
      philAiMode: 'plain',
    });

    const mergedByok = mergeAiModeIntoTeamSettings(mergedPlain, 'byok');
    expect(mergedByok.philAiMode).toBe('byok');
    expect(mergedByok.philPlainMode).toBe(false);
    expect(mergedByok.philQualityReview).toBe(false);
  });

  it('activates Plain Mode and formats BYOK provider labels', () => {
    expect(isPhilPlainModeActive({ envMode: 'off' })).toBe(true);
    expect(isPhilPlainModeActive({ envMode: 'cloud', orgFlagPlainMode: true })).toBe(true);
    expect(isPhilPlainModeActive({ envMode: 'cloud', teamSettings: { philAiMode: 'plain' } })).toBe(
      true,
    );
    expect(byokProviderDisplayLabel('anthropic')).toBe('Claude');
    expect(byokProviderDisplayLabel('openai')).toBe('OpenAI');
    expect(byokProviderDisplayLabel('openrouter')).toBe('OpenRouter');
  });
});
