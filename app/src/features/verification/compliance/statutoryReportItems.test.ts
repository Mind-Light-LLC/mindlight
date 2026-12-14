import { describe, expect, it } from 'vitest';
import type { Obligation } from '@mindlight/compliance';
import { fixtureFact } from '../grid/data/compliancePageFixture';
import { buildStatutoryReportItems, isCaliforniaOrg } from './statutoryReportItems';

describe('statutoryReportItems', () => {
  it('detects California organizations across plain and prefixed subdivision codes', () => {
    expect(isCaliforniaOrg({ state: 'CA', jurisdiction_code: 'US' })).toBe(true);
    expect(isCaliforniaOrg({ state: 'us-ca', jurisdiction_code: 'us' })).toBe(true);
    expect(isCaliforniaOrg({ state: 'WA', jurisdiction_code: 'US' })).toBe(false);
    expect(isCaliforniaOrg(null)).toBe(false);
  });

  it('marks filed Form 990 returns and exempt CA RRF-1 assertions as completed with exact citations', () => {
    const filed990: Obligation = {
      id: 'filing.annual-return',
      domain: 'filing',
      title: 'Annual return to the IRS',
      status: 'met',
      severity: null,
      finding: 'Form 990-EZ for the year ended June 30, 2026 is on file.',
      authority: { citation: 'IRC 6033(a)', requirement: 'Annual return.', url: null },
      evidence: [],
      remedy: null,
      dueAt: '2026-11-15',
    };
    const exemptRrf1 = fixtureFact('governance.ca_rrf1_standing', 'Exempt', {
      id: 'fact-exempt-1',
      value_structured: { status: 'Exempt' },
    });

    const items = buildStatutoryReportItems(
      { id: 'org-1', state: 'CA', jurisdiction_code: 'US' },
      'org-1',
      filed990,
      [exemptRrf1],
      '2026-11-01',
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'statutory:irs-990',
      grantOrFilingTitle: 'IRS Form 990-EZ',
      urgency: 'completed',
      citation: { marker: '[record:nonprofits/org-1]' },
    });
    expect(items[1]).toMatchObject({
      id: 'statutory:ca-rrf1',
      urgency: 'completed',
      statusLabel: 'Exempt on record',
      citation: { marker: '[record:org_assertions/fact-exempt-1]' },
    });
  });
});
