/** Bi-temporal org assertions reader and supersession writer (public.org_assertions). */
import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

export type OrgRecordEntityDomain = 'identity' | 'governance' | 'financials';
export type OrgRecordSupersessionReason =
  | 'human_correction'
  | 'subsequent_filing'
  | 'bank_reconciliation'
  | 'annual_renewal'
  | 'dispute_resolved';

export interface OrgAssertionRow {
  id: string;
  nonprofit_id: string;
  entity_domain?: string;
  field_key: string;
  value_scalar: string | null;
  value_structured?: Record<string, unknown> | null;
  valid_from: string;
  valid_to: string | null;
  observed_at?: string;
  recorded_at: string;
  source_system: string;
  source_record_id?: string | null;
  provided_or_inferred: string;
  verification_level: string;
  confidence?: number | null;
  superseded_by: string | null;
  supersession_reason: string | null;
}
export interface OrgRecordAssertionInput {
  nonprofitId: string;
  entityDomain: OrgRecordEntityDomain;
  fieldKey: string;
  valueScalar?: string | null;
  valueStructured?: Record<string, unknown>;
  validFrom?: string;
  supersessionReason?: OrgRecordSupersessionReason;
  sourceRecordId?: string | null;
}
export type CloseOrgRecordAssertionInput = Pick<
  OrgRecordAssertionInput,
  'nonprofitId' | 'entityDomain' | 'fieldKey' | 'supersessionReason'
> & { validTo?: string };

interface OrgAssertionsOps {
  history: (
    nonprofitId: string,
    fieldKeys: readonly string[],
    limit?: number,
  ) => Promise<ApiResponse<OrgAssertionRow[]>>;
  listOrgRecordFacts: (
    nonprofitId: string,
    limit?: number,
  ) => Promise<ApiResponse<OrgAssertionRow[]>>;
  recordFact: (input: OrgRecordAssertionInput) => Promise<ApiResponse<OrgAssertionRow>>;
  closeFact: (input: CloseOrgRecordAssertionInput) => Promise<ApiResponse<OrgAssertionRow[]>>;
}

const call = <K extends keyof OrgAssertionsOps>(
  key: K,
  ...args: Parameters<OrgAssertionsOps[K]>
): ReturnType<OrgAssertionsOps[K]> =>
  // eslint-disable-next-line no-restricted-syntax -- Keep org_assertions helpers out of the eager @api bundle baseline.
  import('@lib/orgRecord/assertionWrite').then((m) =>
    (m.createOrgAssertionsOps(api)[key] as (...a: unknown[]) => unknown)(...args),
  ) as ReturnType<OrgAssertionsOps[K]>;

export const orgAssertionsApi: OrgAssertionsOps = {
  history: (...a) => call('history', ...a),
  listOrgRecordFacts: (...a) => call('listOrgRecordFacts', ...a),
  recordFact: (...a) => call('recordFact', ...a),
  closeFact: (...a) => call('closeFact', ...a),
};
