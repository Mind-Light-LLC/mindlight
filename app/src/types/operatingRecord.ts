/**
 * Operating Record Contract
 *
 * Canonical representation of organizational facts, provenance, and publication boundaries.
 * Governed by bi-temporal timestamps, deterministic survivorship, and strict private-by-default rules.
 */

export type EntityDomain =
  'identity' | 'programs' | 'financials' | 'grants' | 'governance' | 'knowledge';

export type ProvidedOrInferred = 'provided' | 'inferred';

export type PublicationState = 'private' | 'consented_partner' | 'public';

export type VerificationLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

export type SupersessionReason =
  | 'human_correction'
  | 'subsequent_filing'
  | 'bank_reconciliation'
  | 'annual_renewal'
  | 'dispute_resolved';

export interface OrgAssertion {
  id: string;
  nonprofit_id: string;
  tenant_id: string;
  entity_domain: EntityDomain;
  entity_id?: string | null;
  field_key: string;
  value_scalar?: string | null;
  value_structured: Record<string, unknown>;
  provided_or_inferred: ProvidedOrInferred;
  verification_level: VerificationLevel;
  confidence: number;
  source_system: string;
  source_record_id?: string | null;
  document_id?: string | null;
  attesting_user_id?: string | null;
  observed_at: string;
  recorded_at: string;
  valid_from: string;
  valid_to?: string | null;
  content_hash: string;
  superseded_by?: string | null;
  supersession_reason?: SupersessionReason | null;
  publication_state: PublicationState;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface PublicMapFact {
  assertion_id: string;
  nonprofit_id: string;
  org_slug: string;
  org_ein: string;
  org_name: string;
  entity_domain: EntityDomain;
  entity_id?: string | null;
  field_key: string;
  value_scalar?: string | null;
  value_structured: Record<string, unknown>;
  verification_level: VerificationLevel;
  confidence: number;
  source_system: string;
  freshness_timestamp: string;
  recorded_at: string;
}

export interface OrgRecordExportBundle {
  '@context': string;
  exported_at: string;
  organization: Record<string, unknown>;
  current_assertions: OrgAssertion[];
  superseded_history: OrgAssertion[];
  receipt_manifest_hash: string;
}

/**
 * Returns true if an assertion is currently valid (not superseded or deleted).
 */
export function isAssertionActive(assertion: OrgAssertion): boolean {
  return !assertion.valid_to && !assertion.deleted_at;
}

/**
 * Returns true if an assertion is published to the public graph.
 */
export function isAssertionPublic(assertion: OrgAssertion): boolean {
  return assertion.publication_state === 'public' && isAssertionActive(assertion);
}
