/**
 * Shared zero-PII row guards, numeric helpers, vetting evaluator, and
 * capability builders for backbone rail capabilities.
 */

import type {
  Capability,
  CapabilityAccess,
  CapabilityDomain,
  CapabilityHandler,
  ParameterDef,
} from './types.ts';
import type { EntityClass } from '../domain/mod.ts';

const RESTRICTED_ENTITY_TYPES = new Set([
  'beneficiary',
  'client',
  'survivor',
  'confidential',
  'restricted',
]);

export function asRecord(raw: unknown): Record<string, unknown> {
  return raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** Filters out soft-deleted, restricted, confidential, or beneficiary/survivor rows. */
export function isSafeActiveRow(row: Record<string, unknown>): boolean {
  if (row.deleted_at != null) return false;
  if (row.restricted === true || row.is_restricted === true || row.confidential === true) {
    return false;
  }
  const entityType = asString(row.entity_type)?.toLowerCase();
  if (entityType && RESTRICTED_ENTITY_TYPES.has(entityType)) return false;
  const orgKind = asString(row.organization_kind)?.toLowerCase();
  if (orgKind && RESTRICTED_ENTITY_TYPES.has(orgKind)) return false;
  return true;
}

export function extractSafeRows(data: unknown, limit: number): Record<string, unknown>[] {
  return (Array.isArray(data) ? data.map(asRecord) : []).filter(isSafeActiveRow).slice(0, limit);
}

export function centsToUsd(cents: number): number {
  return Math.round(cents) / 100;
}

export function normalizeEinDigits(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  return digits.length === 9 ? digits : null;
}

function isAttestationNotExpired(expiresAt: string | null, nowMs: number): boolean {
  if (!expiresAt) return true;
  const parsed = Date.parse(expiresAt);
  return !Number.isNaN(parsed) && parsed > nowMs;
}

function isAb488GoodStatus(status: string | null): boolean {
  if (!status) return false;
  const norm = status.trim().toLowerCase();
  return norm === 'current' || norm === 'in_good_standing' || norm === 'registered';
}

export interface VettingStandingVerdict {
  verified: boolean;
  reason: string;
  einNorm: string;
  irsGoodStanding: boolean;
  caAb488GoodStanding: boolean;
  ofacCleared: boolean;
  activeAttestationCount: number;
}

/** Pure fail-closed evaluator for IRS, CA AB 488, and OFAC SDN attestations. */
export function evaluateVettingAttestations(
  einNorm: string,
  rawRows: unknown,
  nowMs = Date.now(),
): VettingStandingVerdict {
  const active = (Array.isArray(rawRows) ? rawRows.map(asRecord) : []).filter(
    (row) =>
      asString(row.status) === 'active' && isAttestationNotExpired(asString(row.expires_at), nowMs),
  );
  const ofacHit = active.some((r) => {
    const v = asRecord(r.claim_value);
    return asString(r.source) === 'us.ofac_sdn' || asString(v.status) === 'ofac_sdn_listed';
  });
  const irsAutoRevoked = active.some((r) => {
    const v = asRecord(r.claim_value);
    return (
      asString(r.claim_type) === 'irs.in_good_standing' &&
      asString(r.source) === 'irs.auto_rev' &&
      asString(v.status) === 'auto_revoked' &&
      v.reinstated !== true
    );
  });
  const irsGoodStanding =
    !irsAutoRevoked &&
    active.some((r) => {
      const v = asRecord(r.claim_value);
      return (
        asString(r.claim_type) === 'irs.in_good_standing' &&
        asString(v.status) === 'in_good_standing'
      );
    });
  const caRows = active.filter((r) => {
    const v = asRecord(r.claim_value);
    return (
      asString(r.claim_type) === 'state.registered' &&
      (asString(r.source) === 'ca.ag_ab488' || asString(v.state) === 'CA')
    );
  });
  const caAb488GoodStanding =
    caRows.length > 0 &&
    caRows.every((r) => {
      const v = asRecord(r.claim_value);
      return (
        v.in_good_standing === true &&
        isAb488GoodStatus(asString(v.standing_status) ?? asString(v.registry_status))
      );
    });

  let reason = 'verified';
  if (active.length === 0) reason = 'no_active_attestations';
  else if (ofacHit) reason = 'ofac_sdn_listed';
  else if (irsAutoRevoked) reason = 'irs_auto_revoked';
  else if (!irsGoodStanding) reason = 'irs_standing_unverified';
  else if (caRows.length === 0) reason = 'ca_ab488_unverified';
  else if (!caAb488GoodStanding) reason = 'ca_ab488_not_in_good_standing';

  return {
    verified: reason === 'verified',
    reason,
    einNorm,
    irsGoodStanding,
    caAb488GoodStanding,
    ofacCleared: !ofacHit,
    activeAttestationCount: active.length,
  };
}

export const LIMIT_50_PARAM: ParameterDef = {
  type: 'integer',
  description: 'Maximum rows to return (1-50).',
  minimum: 1,
  maximum: 50,
};

export const CRM_ROLLUP_SELECT_COLUMNS = [
  'crm_contact_id',
  'entity_type',
  'direct_gift_count',
  'direct_hard_total',
  'ledger_hard_credit_total',
  'soft_credit_total',
  'soft_credit_count',
  'combined_influence_total',
  'largest_gift_amount',
  'first_gift_date',
  'last_gift_date',
  'active_pledge_total',
  'pledge_paid_total',
  'open_pledge_balance',
  'active_affiliation_count',
  'primary_organization_id',
].join(', ');

export const CRM_ROLLUP_FILTER_COLUMNS = {
  nonprofitId: 'nonprofit_id',
  contactId: 'crm_contact_id',
  influenceTotal: 'combined_influence_total',
} as const;

export interface BackboneCapSpec {
  name: string;
  description: string;
  access: CapabilityAccess;
  domain: CapabilityDomain;
  properties: Record<string, ParameterDef>;
  required?: string[];
  outputDescription: string;
  outputFields: Record<string, { type: string | readonly string[]; description?: string }>;
  requiredEntities?: EntityClass[];
  handler: CapabilityHandler;
  tags: string[];
}

export function makeBackboneCap(spec: BackboneCapSpec): Capability {
  return {
    name: spec.name,
    description: spec.description,
    access: spec.access,
    scope: 'workspace',
    domain: spec.domain,
    input: { type: 'object', properties: spec.properties, required: spec.required ?? [] },
    output: { type: 'object', description: spec.outputDescription, fields: spec.outputFields },
    preconditions: {
      ...(spec.requiredEntities ? { requiredEntities: spec.requiredEntities } : {}),
      requiresAuth: true,
    },
    handler: spec.handler,
    tags: spec.tags,
  };
}
