/**
 * Phil Data Standard: canonical contracts shared by connectors, intake, and
 * staged actions. Pure module: no I/O, no `any`.
 * Mirror of supabase/functions/_shared/phil/dataStandard.ts (keep in sync).
 */

// ---------------------------------------------------------------------------
// 1. Org-shared connector access
// ---------------------------------------------------------------------------

export type ConnectorAuthMode = 'oauth' | 'api_key' | 'browser_login';
export type ConnectorOwnershipScope = 'org_scoped' | 'user_scoped';

export type PhilStakeholderRole =
  'ed_admin' | 'board_read' | 'staff_dev' | 'volunteer_self' | 'donor_self' | 'funder_verified';

export interface OrgConnectorGrant {
  connectorSlug: string;
  ownershipScope: ConnectorOwnershipScope;
  connectedByUserId: string;
  connectedByLabel: string;
  allowedRoles: readonly PhilStakeholderRole[];
  scopeSummary: string;
}

export interface ConnectorAuditAttribution {
  actorUserId: string;
  credentialOwnerOrgId: string;
  connectorSlug: string;
  inheritedViaOrgVault: boolean;
}

export type ConnectorAccessMode = 'shared_via_org' | 'connect_required' | 'request_org_access';

export interface ConnectorAccessResolution {
  mode: ConnectorAccessMode;
  grant?: OrgConnectorGrant;
  requiresPersonalLogin: boolean;
}

function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

/**
 * Org-scoped grants that list the role are shared through the org vault.
 * An org-scoped grant that excludes the role means the user must ask for
 * access. With no org-scoped grant, the user connects their own login.
 */
export function resolveConnectorAccessForRole(
  slug: string,
  role: PhilStakeholderRole,
  orgGrants: readonly OrgConnectorGrant[],
): ConnectorAccessResolution {
  const target = normalizeSlug(slug);
  const orgScoped = orgGrants.filter(
    (g) => normalizeSlug(g.connectorSlug) === target && g.ownershipScope === 'org_scoped',
  );
  const allowed = orgScoped.find((g) => g.allowedRoles.includes(role));
  if (allowed) {
    return { mode: 'shared_via_org', grant: allowed, requiresPersonalLogin: false };
  }
  if (orgScoped.length > 0) {
    return { mode: 'request_org_access', grant: orgScoped[0], requiresPersonalLogin: false };
  }
  return { mode: 'connect_required', requiresPersonalLogin: true };
}

// ---------------------------------------------------------------------------
// 2. Canonical intake and volunteer fields
// ---------------------------------------------------------------------------

export type CanonicalIntakeDomain = 'donors' | 'donations' | 'grants' | 'volunteers';

export type Asc958RestrictionClass =
  'unrestricted' | 'donor_restricted_purpose' | 'donor_restricted_time';

export type CanonicalColumnTarget =
  | 'constituent.full_name'
  | 'constituent.email'
  | 'constituent.phone'
  | 'donation.gross_amount'
  | 'donation.received_date'
  | 'donation.restriction_class'
  | 'fund.designation'
  | 'grant.funder_name'
  | 'grant.deadline_date'
  | 'volunteer.full_name'
  | 'volunteer.email'
  | 'source.system'
  | 'source.record_id';

export const CANONICAL_COLUMN_TARGETS: readonly CanonicalColumnTarget[] = [
  'constituent.full_name',
  'constituent.email',
  'constituent.phone',
  'donation.gross_amount',
  'donation.received_date',
  'donation.restriction_class',
  'fund.designation',
  'grant.funder_name',
  'grant.deadline_date',
  'volunteer.full_name',
  'volunteer.email',
  'source.system',
  'source.record_id',
];

export interface CanonicalColumnMapping {
  domain: CanonicalIntakeDomain;
  sourceColumn: string;
  target: CanonicalColumnTarget;
  /** Defaults to 'mindlight' per docs/engineering/DATA_CONTRACT.md. */
  sourceSystem?: string;
  sourceRecordIdColumn?: string;
}

export function isCanonicalColumnTarget(value: string): value is CanonicalColumnTarget {
  return (CANONICAL_COLUMN_TARGETS as readonly string[]).includes(value);
}

export type VolunteerTshirtSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | '2XL' | '3XL';

export type VolunteerDietaryPreference =
  'none' | 'vegetarian' | 'vegan' | 'gluten_free' | 'halal' | 'kosher' | 'nut_free' | 'other';

export type Ab506Status = 'not_applicable' | 'pending_live_scan' | 'verified';

export interface VolunteerOnboardingSubmission {
  shiftId: string;
  tshirtSize: VolunteerTshirtSize;
  dietaryPreference: VolunteerDietaryPreference;
  dietaryNotes?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  isMinor: boolean;
  guardianEmail?: string;
  ab506Status: Ab506Status;
  waiverTemplateVersion: string;
  waiverSignedAtIso?: string;
  photoReleaseOptIn: boolean;
}

export type VolunteerOnboardingValidation =
  { ok: true; errors: readonly [] } | { ok: false; errors: readonly string[] };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function blank(value: string | undefined): boolean {
  return value === undefined || value.trim().length === 0;
}

export function validateVolunteerOnboardingSubmission(
  input: VolunteerOnboardingSubmission,
): VolunteerOnboardingValidation {
  const errors: string[] = [];
  if (blank(input.shiftId)) errors.push('shiftId is required');
  if (blank(input.emergencyContactName)) errors.push('emergencyContactName is required');
  if (blank(input.emergencyContactPhone)) errors.push('emergencyContactPhone is required');
  if (blank(input.waiverTemplateVersion)) errors.push('waiverTemplateVersion is required');
  if (input.dietaryPreference === 'other' && blank(input.dietaryNotes)) {
    errors.push('dietaryNotes is required when dietaryPreference is other');
  }
  if (input.isMinor) {
    if (blank(input.guardianEmail)) {
      errors.push('guardianEmail is required for minors');
    } else if (!EMAIL_PATTERN.test((input.guardianEmail ?? '').trim())) {
      errors.push('guardianEmail is not a valid email');
    }
    if (!blank(input.waiverSignedAtIso)) {
      errors.push('minors cannot self-sign the waiver; a guardian must sign');
    }
  }
  return errors.length === 0 ? { ok: true, errors: [] } : { ok: false, errors };
}

// ---------------------------------------------------------------------------
// 3. Unified staged-action envelope
// ---------------------------------------------------------------------------

export type StagedActionKind =
  | 'program_intake'
  | 'csv_import'
  | 'grant_draft'
  | 'donor_email'
  | 'board_allocation'
  | 'board_packet'
  | 'appeal_route'
  | 'appeal_schedule'
  | 'volunteer_waiver'
  | 'tax_receipt'
  | 'funder_request'
  | 'connector_2fa';

export interface StagedActionDiffRow {
  label: string;
  value: string;
}

export interface StagedActionEnvelope {
  id: string;
  actionKind: StagedActionKind;
  title: string;
  subtitle: string;
  beforeDiff: ReadonlyArray<StagedActionDiffRow>;
  afterDiff: ReadonlyArray<StagedActionDiffRow>;
  recordUpdatedAtIso: string;
  stagedAtIso: string;
  undoWindowSeconds: number;
  citations: readonly string[];
}

/**
 * True when the live record changed after the envelope captured it.
 * Unparseable timestamps are treated as stale (fail closed).
 */
export function isStagedActionStale(
  envelope: StagedActionEnvelope,
  latestRecordUpdatedAtIso: string,
): boolean {
  const captured = Date.parse(envelope.recordUpdatedAtIso);
  const latest = Date.parse(latestRecordUpdatedAtIso);
  if (Number.isNaN(captured) || Number.isNaN(latest)) return true;
  return latest > captured;
}
