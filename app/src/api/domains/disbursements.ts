/**
 * Financials disbursements domain: bounded reads and Proof-Lock overview assembly.
 * Serves planned_surfaces.financials_disbursements in config/product-contract.yaml.
 */
import api from '@api/client';
import { toChecklistItem, toHousehold, type ChecklistItem, type Household } from './casesRows';
import {
  computeClawbackRisk,
  computeDrawdownPacketSummary,
  computePayeeW9Summary,
  computeWaitingOnSecondApprover,
  evaluateProofLock,
  toAssistanceRequest,
  type AssistanceRequest,
  type ClawbackRiskSummary,
  type DrawdownPacketSummary,
  type PayeeW9Summary,
  type ProofLockEvaluation,
  type WaitingOnSecondApproverSummary,
} from './disbursementsModel';
import { toEligibilityReceipt, type EligibilityReceipt } from './eligibilityVerificationRows';
import { missingInput, readRows, roomOk, type RoomResult } from './roomRead';

export * from './disbursementsModel';

const ASSISTANCE_REQUEST_COLUMNS =
  'id, nonprofit_id, household_id, enrollment_id, program_id, receipt_id, fund_id, payee_kind, payee_name, payee_vendor_id, amount_cents, currency, purpose, status, requested_by, approved_by, approved_at, paid_at, decision_reason, created_at, updated_at, households(display_name, restricted), vendors(w9_status), nonprofit_funds(name, expires_at, restriction_type, balance)';
const RECEIPT_COLUMNS =
  'id, nonprofit_id, household_id, applicant_person_id, enrollment_id, program_id, consent_id, income_band, income_basis, income_percent, household_size, assurance_tier, source, receipt_hash, status, approved_by, approved_at, expires_at, revoked_at, decision_reason, created_by, created_at, updated_at, households(display_name, restricted), nonprofit_programs(name)';
const CHECKLIST_COLUMNS =
  'id, enrollment_id, program_id, person_id, item_key, label, required, status, due_on, consent_id, receipt_id, completed_at, nonprofit_programs(name)';
const HOUSEHOLD_COLUMNS =
  'id, nonprofit_id, display_name, head_person_id, declared_size, city, state, postal_code, restricted, created_at, updated_at';

export interface EvaluatedAssistanceRequest {
  request: AssistanceRequest;
  proofLock: ProofLockEvaluation;
}

export interface DisbursementsOverview {
  requests: AssistanceRequest[];
  evaluatedRequests: EvaluatedAssistanceRequest[];
  stagedAmountCents: number;
  stagedCount: number;
  blockedCount: number;
  readyCount: number;
  clawbackRisk: ClawbackRiskSummary;
  waitingOnSecondApprover: WaitingOnSecondApproverSummary;
  drawdownPacket: DrawdownPacketSummary;
  payees: PayeeW9Summary;
  households: Household[];
}

export interface DisbursementsOverviewOptions {
  limit?: number;
  actorUserId?: string | null;
  grantPeriodEndsByFundId?: Readonly<Record<string, string>>;
  now?: Date;
}

export function listAssistanceRequests(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<AssistanceRequest[]>> {
  const bad = missingInput<AssistanceRequest[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Assistance requests',
    api.query('assistance_requests', (q) =>
      q
        .select(ASSISTANCE_REQUEST_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(options.limit ?? 200),
    ),
    toAssistanceRequest,
  );
}

export function listOrganizationChecklistItems(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<ChecklistItem[]>> {
  const bad = missingInput<ChecklistItem[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Case checklist items',
    api.query('case_checklist_items', (q) =>
      q
        .select(CHECKLIST_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: true })
        .limit(options.limit ?? 500),
    ),
    toChecklistItem,
  );
}

export async function getDisbursementsOverview(
  nonprofitId: string,
  options: DisbursementsOverviewOptions = {},
): Promise<RoomResult<DisbursementsOverview>> {
  const bad = missingInput<DisbursementsOverview>({ nonprofit: nonprofitId });
  if (bad) return bad;
  const limit = options.limit ?? 200;
  const now = options.now ?? new Date();

  const [requestsRes, receiptsRes, checklistRes, householdsRes] = await Promise.all([
    listAssistanceRequests(nonprofitId, { limit }),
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
    listOrganizationChecklistItems(nonprofitId, { limit: Math.max(limit * 2, 500) }),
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
  if (!checklistRes.data) return { data: null, error: checklistRes.error };
  if (!householdsRes.data) return { data: null, error: householdsRes.error };

  const receiptsById = new Map<string, EligibilityReceipt>(receiptsRes.data.map((r) => [r.id, r]));
  const checklistByHousehold = new Map<string, ChecklistItem[]>();
  for (const item of checklistRes.data) {
    const bucket = checklistByHousehold.get(item.enrollmentId) ?? [];
    bucket.push(item);
    checklistByHousehold.set(item.enrollmentId, bucket);
  }

  const evaluationsById = new Map<string, ProofLockEvaluation>();
  const evaluatedRequests: EvaluatedAssistanceRequest[] = [];
  let stagedAmountCents = 0;
  let stagedCount = 0;
  let blockedCount = 0;
  let readyCount = 0;

  for (const request of requestsRes.data) {
    const receipt = request.receiptId ? (receiptsById.get(request.receiptId) ?? null) : null;
    const scopedChecklist = request.enrollmentId
      ? (checklistByHousehold.get(request.enrollmentId) ?? [])
      : checklistRes.data.filter((item) => item.programId === request.programId);
    const proofLock = evaluateProofLock({
      request,
      receipt,
      checklistItems: scopedChecklist,
      actorUserId: options.actorUserId ?? null,
      now,
    });
    evaluationsById.set(request.id, proofLock);
    evaluatedRequests.push({ request, proofLock });

    if (request.status === 'draft' || request.status === 'submitted') {
      stagedCount += 1;
      stagedAmountCents += request.amountCents;
      if (proofLock.state === 'blocked') blockedCount += 1;
      else readyCount += 1;
    }
  }

  return roomOk({
    requests: requestsRes.data,
    evaluatedRequests,
    stagedAmountCents,
    stagedCount,
    blockedCount,
    readyCount,
    clawbackRisk: computeClawbackRisk(
      requestsRes.data,
      receiptsById,
      options.grantPeriodEndsByFundId ?? {},
    ),
    waitingOnSecondApprover: computeWaitingOnSecondApprover({
      requests: requestsRes.data,
      evaluationsById,
      actorUserId: options.actorUserId ?? null,
    }),
    drawdownPacket: computeDrawdownPacketSummary(requestsRes.data, receiptsById, now),
    payees: computePayeeW9Summary(requestsRes.data),
    households: householdsRes.data,
  });
}
