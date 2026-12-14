import { describe, expect, it } from 'vitest';
import {
  CANONICAL_COLUMN_TARGETS,
  isCanonicalColumnTarget,
  isStagedActionStale,
  resolveConnectorAccessForRole,
  validateVolunteerOnboardingSubmission,
  type OrgConnectorGrant,
  type StagedActionEnvelope,
  type VolunteerOnboardingSubmission,
} from './philDataStandard';

const grant = (over: Partial<OrgConnectorGrant> = {}): OrgConnectorGrant => ({
  connectorSlug: 'quickbooks',
  ownershipScope: 'org_scoped',
  connectedByUserId: 'u1',
  connectedByLabel: 'Ed',
  allowedRoles: ['ed_admin', 'staff_dev'],
  scopeSummary: 'read invoices',
  ...over,
});

const volunteer = (
  over: Partial<VolunteerOnboardingSubmission> = {},
): VolunteerOnboardingSubmission => ({
  shiftId: 's1',
  tshirtSize: 'M',
  dietaryPreference: 'none',
  emergencyContactName: 'Pat',
  emergencyContactPhone: '555-0100',
  isMinor: false,
  ab506Status: 'not_applicable',
  waiverTemplateVersion: 'v1',
  photoReleaseOptIn: false,
  ...over,
});

const envelope = (): StagedActionEnvelope => ({
  id: 'a1',
  actionKind: 'csv_import',
  title: 't',
  subtitle: 's',
  beforeDiff: [],
  afterDiff: [{ label: 'rows', value: '3' }],
  recordUpdatedAtIso: '2026-01-01T00:00:00.000Z',
  stagedAtIso: '2026-01-01T00:01:00.000Z',
  undoWindowSeconds: 30,
  citations: [],
});

describe('resolveConnectorAccessForRole', () => {
  it('shares via org for allowed role', () => {
    const r = resolveConnectorAccessForRole('QuickBooks', 'staff_dev', [grant()]);
    expect(r.mode).toBe('shared_via_org');
    expect(r.requiresPersonalLogin).toBe(false);
    expect(r.grant?.connectedByLabel).toBe('Ed');
  });
  it('requests org access when role not allowed', () => {
    const r = resolveConnectorAccessForRole('quickbooks', 'board_read', [grant()]);
    expect(r.mode).toBe('request_org_access');
    expect(r.requiresPersonalLogin).toBe(false);
  });
  it('requires connect when no grant or only user-scoped', () => {
    expect(resolveConnectorAccessForRole('quickbooks', 'ed_admin', []).mode).toBe(
      'connect_required',
    );
    const r = resolveConnectorAccessForRole('quickbooks', 'ed_admin', [
      grant({ ownershipScope: 'user_scoped' }),
    ]);
    expect(r.mode).toBe('connect_required');
    expect(r.requiresPersonalLogin).toBe(true);
  });
  it('ignores other connectors', () => {
    expect(resolveConnectorAccessForRole('slack', 'ed_admin', [grant()]).mode).toBe(
      'connect_required',
    );
  });
});

describe('column targets', () => {
  it('recognizes canonical targets only', () => {
    expect(isCanonicalColumnTarget('donation.gross_amount')).toBe(true);
    expect(isCanonicalColumnTarget('donation.nope')).toBe(false);
    expect(CANONICAL_COLUMN_TARGETS).toContain('source.record_id');
  });
});

describe('validateVolunteerOnboardingSubmission', () => {
  it('accepts a valid adult', () => {
    expect(validateVolunteerOnboardingSubmission(volunteer()).ok).toBe(true);
  });
  it('requires emergency contact', () => {
    const r = validateVolunteerOnboardingSubmission(
      volunteer({ emergencyContactName: ' ', emergencyContactPhone: '' }),
    );
    expect(r.ok).toBe(false);
    expect(r.errors).toHaveLength(2);
  });
  it('requires guardian email for minors and validates format', () => {
    expect(validateVolunteerOnboardingSubmission(volunteer({ isMinor: true })).ok).toBe(false);
    expect(
      validateVolunteerOnboardingSubmission(volunteer({ isMinor: true, guardianEmail: 'bad' })).ok,
    ).toBe(false);
    expect(
      validateVolunteerOnboardingSubmission(volunteer({ isMinor: true, guardianEmail: 'g@x.org' }))
        .ok,
    ).toBe(true);
  });
  it('rejects minor self-signature', () => {
    const r = validateVolunteerOnboardingSubmission(
      volunteer({
        isMinor: true,
        guardianEmail: 'g@x.org',
        waiverSignedAtIso: '2026-01-01T00:00:00Z',
      }),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('self-sign');
  });
  it('requires notes for other dietary preference', () => {
    expect(
      validateVolunteerOnboardingSubmission(volunteer({ dietaryPreference: 'other' })).ok,
    ).toBe(false);
  });
});

describe('isStagedActionStale', () => {
  it('is fresh when unchanged or older', () => {
    expect(isStagedActionStale(envelope(), '2026-01-01T00:00:00.000Z')).toBe(false);
    expect(isStagedActionStale(envelope(), '2025-12-31T00:00:00.000Z')).toBe(false);
  });
  it('is stale when record updated later', () => {
    expect(isStagedActionStale(envelope(), '2026-01-01T00:00:01.000Z')).toBe(true);
  });
  it('fails closed on bad timestamps', () => {
    expect(isStagedActionStale(envelope(), 'nope')).toBe(true);
  });
});
