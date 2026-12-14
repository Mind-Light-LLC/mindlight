/**
 * A whole Compliance page of data with nothing read, for tests and the preview page: eleven
 * obligations as the engine and the Reports tab would report them, a record with four of
 * its five facts (one inferred, the state exemption missing), two years of annual figures,
 * identity confirmed and the organization not yet. Every read is ready, the record model is
 * on, and there are no tab bodies, so a pop-up has nothing live to open. Pure; every call
 * is a fresh copy.
 */
import type { OrgAssertionRow } from '@api';
import {
  summarize,
  type ComplianceDomain,
  type Obligation,
  type ObligationStatus,
} from '@mindlight/compliance';
import { EMPTY_AWARD_REPORTS_SLICE } from '../../compliance/useAwardReportObligations';
import { buildVerificationSurfaceModel } from '../../projection/verificationProjection';
import { readOf, type CompliancePageData } from './compliancePageData';

const ORG = 'org-fixture';

/** One obligation as the engine shapes it, for a posture built by hand. */
export function fixtureObligation(
  id: string,
  domain: ComplianceDomain,
  status: ObligationStatus,
): Obligation {
  return {
    id,
    domain,
    title: id,
    status,
    severity: status === 'unmet' ? 'medium' : null,
    finding: 'Fixture finding.',
    authority: { citation: 'Fixture', requirement: 'Fixture requirement.', url: null },
    evidence: [],
    remedy: null,
    dueAt: null,
  };
}

/** One current assertion row, provided by a person unless the overrides say otherwise. */
export function fixtureFact(
  fieldKey: string,
  value: string,
  overrides: Partial<OrgAssertionRow> = {},
): OrgAssertionRow {
  return {
    id: `fact-${fieldKey}`,
    nonprofit_id: ORG,
    field_key: fieldKey,
    value_scalar: value,
    valid_from: '2026-01-01T00:00:00Z',
    valid_to: null,
    recorded_at: '2026-10-01T00:00:00Z',
    source_system: 'mindlight',
    provided_or_inferred: 'provided',
    verification_level: 'L1',
    superseded_by: null,
    supersession_reason: null,
    ...overrides,
  };
}

const INFERRED: Partial<OrgAssertionRow> = {
  provided_or_inferred: 'inferred',
  source_system: 'irs_bmf',
};

function obligations(): Obligation[] {
  const set = (domain: ComplianceDomain, statuses: ObligationStatus[]) =>
    statuses.map((status, index) => fixtureObligation(`${domain}-${index + 1}`, domain, status));
  return [
    ...set('filing', ['unknown', 'unknown', 'unknown']),
    ...set('restricted-funds', ['met', 'met']),
    ...set('governance', ['met', 'met', 'met', 'unmet']),
  ];
}

function orgFacts(): OrgAssertionRow[] {
  return [
    fixtureFact('identity.legal_form', 'US-CA:public_benefit_corp'),
    fixtureFact('identity.tax_status@US', 'US:501c3', INFERRED),
    fixtureFact('identity.icnpo_sector', '1'),
    fixtureFact('identity.inception', '2009-03', { value_structured: { precision: 'month' } }),
    fixtureFact('financials.total_revenue@FY2025:form_990', '1610000', INFERRED),
    fixtureFact('financials.donations_received@FY2025:form_990', '642000', INFERRED),
    fixtureFact('financials.total_assets@FY2025:form_990', '2140000', INFERRED),
    fixtureFact('financials.total_revenue@FY2024:audited', '1480000'),
    fixtureFact('financials.total_assets@FY2024:audited', '1960000'),
  ];
}

export function compliancePageFixture(
  overrides: Partial<CompliancePageData> = {},
): CompliancePageData {
  const ready = readOf(false, null);
  const mapPresence = { is_published: false };
  const nonprofit = {
    id: ORG,
    name: 'Harbor Civic Arts',
    state: 'CA',
    jurisdiction_code: 'US',
    ntee_code: 'A20',
    annual_report_url: 'https://example.org/annual-report.pdf',
  };
  return {
    nonprofitId: ORG,
    nonprofit,
    identity: { email: 'ana@example.org', emailVerified: true, phone: '555-0100', phoneVerified: true },
    orgVerified: false,
    model: buildVerificationSurfaceModel({
      nonprofit: {
        id: ORG,
        verification_status: 'phone_verified',
        allow_donations: false,
        charges_enabled: false,
        stripe_account_id: null,
        ein: '12-3456789',
        status: 'active',
      },
      trustSnapshot: null,
      mapPresence,
    }),
    mapPresence,
    posture: summarize(obligations(), new Date('2026-11-01T00:00:00Z')),
    unreadableSources: [],
    orgRecordVisible: true,
    orgFacts: orgFacts(),
    awardReports: { ...EMPTY_AWARD_REPORTS_SLICE },
    reads: { obligations: ready, listing: ready, orgRecord: ready },
    canAct: true,
    bodies: null,
    retry: () => undefined,
    ...overrides,
  };
}
