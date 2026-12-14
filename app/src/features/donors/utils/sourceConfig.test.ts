import { describe, expect, it } from 'vitest';
import { DONOR_CONNECTORS } from '../../../config/integrations/rows/donors';
import { walkthroughFor } from '../../financials';
import { getSourceConfig, SOURCE_CONFIG } from './sourceConfig';

describe('getSourceConfig Givebutter provenance and catalog alignment', () => {
  it.each([
    'givebutter',
    'givebutter-crm',
    'givebutter_crm',
    'connector:givebutter',
    'connector:givebutter-crm',
    'connector:givebutter_crm',
    'connector/givebutter',
    'Givebutter',
    'Givebutter CRM',
    ' givebutter_crm ',
    'givebutter_csv_import',
  ])('resolves %s to the Givebutter brand badge', (variant) => {
    const badge = getSourceConfig(variant);
    expect(badge.label).toBe('Givebutter');
    expect(badge.color).toBe('#EF5A3C');
    expect(badge).toBe(SOURCE_CONFIG.givebutter);
  });

  it('exposes direct SOURCE_CONFIG lookups for givebutter, givebutter-crm, and givebutter_crm', () => {
    expect(SOURCE_CONFIG.givebutter.label).toBe('Givebutter');
    expect(SOURCE_CONFIG['givebutter-crm'].label).toBe('Givebutter');
    expect(SOURCE_CONFIG.givebutter_crm.label).toBe('Givebutter');
  });

  it('falls back to Mind Light for blank, nullish, or unknown source values', () => {
    expect(getSourceConfig(undefined).label).toBe('Mind Light');
    expect(getSourceConfig(null).label).toBe('Mind Light');
    expect(getSourceConfig('').label).toBe('Mind Light');
    expect(getSourceConfig('   ').label).toBe('Mind Light');
    expect(getSourceConfig('connector:').label).toBe('Mind Light');
    expect(getSourceConfig('unknown_vendor').label).toBe('Mind Light');
  });

  it('provides a verified Givebutter API key walkthrough for both givebutter and givebutter-crm', () => {
    for (const key of ['givebutter', 'givebutter-crm', 'givebutter_crm']) {
      const walkthrough = walkthroughFor(key);
      expect(walkthrough).not.toBeNull();
      expect(walkthrough!.issuance).toBe('self-serve');
      expect(walkthrough!.steps.some((s) => s.path === 'Settings > Integrations > API')).toBe(true);
      expect(walkthrough!.steps.some((s) => s.text.includes('Create API Key'))).toBe(true);
      expect(walkthrough!.steps.some((s) => s.text.includes('15-minute sync'))).toBe(true);
      expect(walkthrough!.syncs).toBe('Supporters, campaigns, and transactions');
    }

    const row = DONOR_CONNECTORS.find((c) => c.key === 'givebutter-crm');
    expect(row).toBeDefined();
    expect(row!.status).toBe('planned');
    expect(row!.connect).toBe('import');
    expect(row!.add).toBe(
      'Paste your Givebutter API key for automatic 15-minute sync, or drop exported supporter and transaction CSVs.',
    );
    expect(row!.add).not.toMatch(/[\u2014\u2013]/);
  });
});
