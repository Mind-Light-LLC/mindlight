/**
 * Auditing room bounded reads and overview assembly.
 * Serves planned_surfaces.auditing in config/product-contract.yaml.
 */
import api from '@api/client';
import {
  buildMaskedReceiptLedger,
  PLANNED_AUDIT_REPORT_FORMATS,
  serializeInspectorBundleCsv,
  type MaskedReceiptLedgerEntry,
} from './auditingRoomCsv';
import {
  computeAuditReadiness,
  countExpiringProofsIn14Days,
  type AuditReadinessSummary,
} from './auditingRoomModel';
import { toChecklistItem, toConsent, toHousehold, type Household } from './casesRows';
import { toAssistanceRequest } from './disbursementsRows';
import { toEligibilityReceipt } from './eligibilityVerificationRows';
import { missingInput, readRows, roomOk, type RoomResult } from './roomRead';

export * from './auditingRoomCsv';
export * from './auditingRoomModel';

const ASSISTANCE_REQUEST_COLUMNS =
  'id, nonprofit_id, household_id, enrollment_id, program_id, receipt_id, fund_id, payee_kind, payee_name, payee_vendor_id, amount_cents, currency, purpose, status, requested_by, approved_by, approved_at, paid_at, decision_reason, created_at, updated_at, households(display_name, restricted), vendors(w9_status), nonprofit_funds(name, expires_at, restriction_type, balance)';
const RECEIPT_COLUMNS =
  'id, nonprofit_id, household_id, applicant_person_id, enrollment_id, program_id, consent_id, income_band, income_basis, income_percent, household_size, assurance_tier, source, receipt_hash, status, approved_by, approved_at, expires_at, revoked_at, decision_reason, created_by, created_at, updated_at, households(display_name, restricted), nonprofit_programs(name)';
const CONSENT_COLUMNS =
  'id, person_id, household_id, consent_kind, scope, method, consent_text_version, granted_at, expires_at, revoked_at';
const CHECKLIST_COLUMNS =
  'id, enrollment_id, program_id, person_id, item_key, label, required, status, due_on, consent_id, receipt_id, completed_at, nonprofit_programs(name)';
const HOUSEHOLD_COLUMNS =
  'id, nonprofit_id, display_name, head_person_id, declared_size, city, state, postal_code, restricted, created_at, updated_at';

export interface AuditingRoomOverview {
  readiness: AuditReadinessSummary;
  expiringProofsIn14Days: number;
  receiptLedger: MaskedReceiptLedgerEntry[];
  inspectorBundleCsv: string;
  plannedFormats: typeof PLANNED_AUDIT_REPORT_FORMATS;
  households: Household[];
}

export interface AuditingRoomOptions {
  limit?: number;
  periodStart?: string;
  periodEnd?: string;
  outsideAuditor?: boolean;
  sampledHouseholdIds?: readonly string[];
  now?: Date;
}

export async function getAuditingRoomOverview(
  nonprofitId: string,
  options: AuditingRoomOptions = {},
): Promise<RoomResult<AuditingRoomOverview>> {
  const bad = missingInput<AuditingRoomOverview>({ nonprofit: nonprofitId });
  if (bad) return bad;
  const limit = options.limit ?? 200;
  const now = options.now ?? new Date();

  const [requestsRes, receiptsRes, consentsRes, checklistRes, householdsRes] = await Promise.all([
    readRows(
      'Assistance requests',
      api.query('assistance_requests', (q) =>
        q
          .select(ASSISTANCE_REQUEST_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
      toAssistanceRequest,
    ),
    readRows(
      'Eligibility receipts',
      api.query('eligibility_receipts', (q) =>
        q
          .select(RECEIPT_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),
      toEligibilityReceipt,
    ),
    readRows(
      'Resident consents',
      api.query('resident_consents', (q) =>
        q
          .select(CONSENT_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('granted_at', { ascending: false })
          .limit(limit),
      ),
      toConsent,
    ),
    readRows(
      'Case checklist items',
      api.query('case_checklist_items', (q) =>
        q
          .select(CHECKLIST_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: true })
          .limit(Math.max(limit * 2, 500)),
      ),
      toChecklistItem,
    ),
    readRows(
      'Households',
      api.query('households', (q) =>
        q
          .select(HOUSEHOLD_COLUMNS)
          .eq('nonprofit_id', nonprofitId)
          .order('updated_at', { ascending: false })
          .limit(limit),
      ),
      toHousehold,
    ),
  ]);

  if (!requestsRes.data) return { data: null, error: requestsRes.error };
  if (!receiptsRes.data) return { data: null, error: receiptsRes.error };
  if (!consentsRes.data) return { data: null, error: consentsRes.error };
  if (!checklistRes.data) return { data: null, error: checklistRes.error };
  if (!householdsRes.data) return { data: null, error: householdsRes.error };

  const readiness = computeAuditReadiness({
    requests: requestsRes.data,
    receipts: receiptsRes.data,
    consents: consentsRes.data,
    checklistItems: checklistRes.data,
    households: householdsRes.data,
    periodStart: options.periodStart,
    periodEnd: options.periodEnd,
    now,
  });

  const sampledSet = new Set(options.sampledHouseholdIds ?? []);
  const householdsMap = new Map(
    householdsRes.data.map((h) => [h.id, { displayName: h.displayName, restricted: h.restricted }]),
  );
  const outsideAuditor = options.outsideAuditor ?? false;

  return roomOk({
    readiness,
    expiringProofsIn14Days: countExpiringProofsIn14Days(receiptsRes.data, now),
    receiptLedger: buildMaskedReceiptLedger({
      receipts: receiptsRes.data,
      requests: requestsRes.data,
      householdsById: householdsMap,
      outsideAuditor,
      sampledHouseholdIds: sampledSet,
      limit: 50,
    }),
    inspectorBundleCsv: serializeInspectorBundleCsv(readiness.inspectorRows, {
      outsideAuditor,
      sampledHouseholdIds: sampledSet,
    }),
    plannedFormats: PLANNED_AUDIT_REPORT_FORMATS,
    households: householdsRes.data,
  });
}
