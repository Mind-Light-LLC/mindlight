import { describe, expect, it } from 'vitest';
import type { OrgAssertionRow } from '@api';
import {
  FISCAL_BASES,
  FISCAL_BASIS_LABELS,
  ICNPO_CODES,
  ICNPO_OPTIONS,
  ICNPO_SCHEME_QID,
  ICNPO_SECTORS,
  LEGAL_FORM_OPTIONS,
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORM_PROPERTIES,
  TAX_STATUS_OPTIONS,
  fiscalPeriodQualifier,
  formatInceptionDisplay,
  groupAnnualSeries,
  groupGovernanceTenures,
  isTaxStatusMistakenForLegalForm,
  legalFormLabel,
  normalizeSocialHandle,
  parseInceptionValue,
  resolveIcnpoFromNtee,
  taxStatusLabel,
  type NormalizedSocialHandle,
  type SocialPlatform,
} from './wikidataOrgModel';

const row = (
  ov: Partial<OrgAssertionRow> & Pick<OrgAssertionRow, 'id' | 'field_key'>,
): OrgAssertionRow => ({
  nonprofit_id: 'np-1',
  entity_domain: 'identity',
  value_scalar: null,
  value_structured: null,
  valid_from: '2024-01-01T00:00:00Z',
  valid_to: null,
  recorded_at: '2025-02-01T00:00:00Z',
  source_system: 'mindlight',
  source_record_id: null,
  provided_or_inferred: 'provided',
  verification_level: 'L1',
  superseded_by: null,
  supersession_reason: null,
  ...ov,
});

describe('wikidataOrgModel', () => {
  it('exposes all 12 ICNPO sectors and maps all 26 NTEE letters cleanly', () => {
    expect(ICNPO_SCHEME_QID).toBe('Q124022726');
    expect(ICNPO_OPTIONS).toHaveLength(12);
    expect(ICNPO_CODES).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(ICNPO_SECTORS['5'].label).toBe('Environment');
    const pairs =
      'A1 N1 B2 U2 V2 E3 F3 G3 H3 K4 M4 O4 P4 C5 D5 J6 L6 S6 I7 R7 W7 T8 Q9 X10 Y11 Z12'.split(' ');
    for (const p of pairs) expect(resolveIcnpoFromNtee(`${p[0]}20`)?.code).toBe(p.slice(1));
    expect(resolveIcnpoFromNtee('99')).toBeNull();
  });

  it('separates corporate legal forms from federal/state tax statuses and detects conflation', () => {
    expect(LEGAL_FORM_OPTIONS.map((o) => o.value)).toContain('US-CA:public_benefit_corp');
    expect(TAX_STATUS_OPTIONS.map((o) => o.value)).toEqual([
      'US:501c3',
      'US:501c4',
      'US:501c5',
      'US:501c6',
      'US:501c7',
      'US:501c19',
      'US-CA:ftb_23701d',
    ]);
    expect(isTaxStatusMistakenForLegalForm('501(c)(3)')).toBe(true);
    expect(isTaxStatusMistakenForLegalForm('CA 23701d')).toBe(true);
    expect(isTaxStatusMistakenForLegalForm('CA Public Benefit Corp')).toBe(false);
    expect(legalFormLabel('US-CA:public_benefit_corp')).toBe('CA Public Benefit Corp');
    expect(taxStatusLabel('US:501c3')).toContain('501(c)(3)');
  });

  it('parses and formats inception dates with year, month, and day precision', () => {
    expect(parseInceptionValue('1998')).toEqual({ date: '1998', precision: 'year' });
    expect(parseInceptionValue('1998-05')).toEqual({ date: '1998-05', precision: 'month' });
    expect(parseInceptionValue('1998-05-14')).toEqual({ date: '1998-05-14', precision: 'day' });
    expect(parseInceptionValue('2023-02-29')).toBeNull();
    expect(formatInceptionDisplay('1998-05', 'month')).toBe('May 1998');
    expect(formatInceptionDisplay('2012-03-04', 'day')).toBe('March 4, 2012');
  });

  it('groups P585 multi-year series by (fiscalYear, basis) newest-first without collapsing prior years', () => {
    expect(FISCAL_BASES).toEqual(['audited', 'form_990', 'books', 'budget', 'wikidata']);
    expect(fiscalPeriodQualifier(2024, 'audited')).toBe('FY2024:audited');
    const grouped = groupAnnualSeries([
      row({
        id: '1',
        field_key: 'financials.total_revenue@FY2023:form_990',
        value_scalar: '200000',
        source_system: 'irs_990',
        provided_or_inferred: 'inferred',
      }),
      row({
        id: '2',
        field_key: 'financials.total_revenue@FY2024:audited',
        value_scalar: '350000',
      }),
      row({
        id: '3',
        field_key: 'financials.total_revenue@FY2024:form_990',
        value_scalar: '340000',
      }),
      row({ id: '4', field_key: 'governance.employees@FY2024:audited', value_scalar: '12' }),
    ]);
    expect(grouped.map((g) => g.key)).toEqual(['2024:audited', '2024:form_990', '2023:form_990']);
    expect(grouped[0].totalRevenue?.value).toBe(350000);
    expect(grouped[0].employees?.value).toBe(12);
    expect(grouped[2].provenanceSources[0].sourceSystem).toBe('irs_990');
  });

  it('groups open vs closed governance tenures and founders', () => {
    const gov = groupGovernanceTenures([
      row({
        id: 'g1',
        entity_domain: 'governance',
        field_key: 'governance.chief_executive',
        value_scalar: 'Bob',
        valid_from: '2025-05-01',
        valid_to: null,
      }),
      row({
        id: 'g2',
        entity_domain: 'governance',
        field_key: 'governance.chief_executive',
        value_scalar: 'Alice',
        valid_from: '2020-01-01',
        valid_to: '2025-04-30',
      }),
      row({
        id: 'g3',
        entity_domain: 'governance',
        field_key: 'governance.founders',
        value_structured: { founders: ['Ada', 'Grace'] },
      }),
    ]);
    expect(gov.currentChiefExecutive?.personName).toBe('Bob');
    expect(gov.priorTenures.map((t) => t.personName)).toEqual(['Alice']);
    expect(gov.founders).toEqual(['Ada', 'Grace']);
  });

  it('re-exports social normalization helpers and basis labels from barrel', () => {
    const platformSample: SocialPlatform = 'x';
    const xSample: NormalizedSocialHandle | null = normalizeSocialHandle(
      platformSample,
      'https://twitter.com/@MindLight?s=20',
    );
    expect(SOCIAL_PLATFORMS).toHaveLength(9);
    expect(SOCIAL_PLATFORM_LABELS.x).toBe('X (Twitter)');
    expect(FISCAL_BASIS_LABELS.audited).toBe('Audited');
    expect(SOCIAL_PLATFORM_PROPERTIES.x).toBe('P2002');
    expect(xSample?.url).toBe('https://x.com/MindLight');
  });
});
