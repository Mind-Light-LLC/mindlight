import { describe, expect, it } from 'vitest';
import type { OrgAssertionRow } from '@api';
import { buildIdentityFactWrites, extractIdentitySnapshot } from './useOrgRecordAssertions';

describe('useOrgRecordAssertions helpers', () => {
  it('normalizes HQ state, maps NTEE to ICNPO, and builds changed fact writes', () => {
    const facts = new Map<string, OrgAssertionRow>();
    const snap = extractIdentitySnapshot(
      { id: 'np-1', state: 'CA', legal_entity_type: '501(c)(3)', ntee_code: 'A20' },
      facts,
    );
    expect(snap.hqCode).toBe('US-CA');
    expect(snap.nteeSuggestion?.code).toBe('1');
    const bad = buildIdentityFactWrites(
      {
        legalForm: '',
        fedTax: '',
        caTax: '',
        formationJur: '',
        incDate: '2020-99',
        incPrec: 'month',
        icnpoCode: '',
      },
      snap,
      facts,
    );
    expect(bad.incError).toBe('Enter a valid YYYY-MM date.');
    const ok = buildIdentityFactWrites(
      {
        legalForm: 'US-CA:public_benefit_corp',
        fedTax: 'US:501c3',
        caTax: '',
        formationJur: 'us-de',
        incDate: '2018-04',
        incPrec: 'month',
        icnpoCode: '',
      },
      snap,
      facts,
    );
    expect(ok.writes.map((w) => w.fieldKey)).toEqual([
      'identity.legal_form',
      'identity.tax_status@US',
      'identity.formation_jurisdiction',
      'identity.inception',
    ]);
  });
});
