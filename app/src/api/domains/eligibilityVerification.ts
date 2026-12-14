/**
 * Verification room bounded reads and governed staging/approval actions.
 * Serves planned_surfaces.verification in config/product-contract.yaml.
 */
import api from '@api/client';
import { toConsent, toHousehold, type Household, type ResidentConsent } from './casesRows';
import * as model from './eligibilityVerificationModel';
import * as rows from './eligibilityVerificationRows';
import {
  currentUserOr,
  missingInput,
  parseOne,
  readOne,
  readRows,
  roomFail,
  roomFailureFrom,
  roomOk,
  type RoomResult,
} from './roomRead';

export * from './eligibilityVerificationRows';
export * from './eligibilityVerificationModel';

type DocumentRequest = rows.DocumentRequest;
type EligibilityPass = rows.EligibilityPass;
type EligibilityReceipt = rows.EligibilityReceipt;
type ProgramIncomeLimit = rows.ProgramIncomeLimit;
const { toDocumentRequest, toEligibilityPass, toEligibilityReceipt, toProgramIncomeLimit } = rows;
const { checkReceiptApprovalEligibility } = model;

const HEX_SHA256 = /^[0-9a-f]{64}$/;
const DOC_KIND_KEY = /^[a-z][a-z0-9_]{0,63}$/;

const RECEIPT_COLUMNS =
  'id, nonprofit_id, household_id, applicant_person_id, enrollment_id, program_id, consent_id, income_band, income_basis, income_percent, household_size, assurance_tier, source, receipt_hash, status, approved_by, approved_at, expires_at, revoked_at, decision_reason, created_by, created_at, updated_at, households(display_name, restricted), nonprofit_programs(name)';
const PASS_COLUMNS =
  'id, nonprofit_id, household_id, receipt_id, serial, platform, status, good_through, issued_by, issued_at, revoked_at, revocation_reason, created_at, updated_at, households(display_name, restricted)';
const CONSENT_COLUMNS =
  'id, person_id, household_id, consent_kind, scope, method, consent_text_version, granted_at, expires_at, revoked_at';
const INCOME_LIMIT_COLUMNS =
  'id, nonprofit_id, program_id, income_basis, max_percent, household_size, area_label, proof_valid_days, source_label, effective_from, effective_to, created_at, updated_at, nonprofit_programs(name)';
const DOCUMENT_REQUEST_COLUMNS =
  'id, nonprofit_id, person_id, household_id, enrollment_id, checklist_item_id, document_kind, label, status, link_token_sha256, link_expires_at, storage_path, requested_by, requested_at, received_at, decided_by, decided_at, decision_reason, created_at, updated_at';
const HOUSEHOLD_COLUMNS =
  'id, nonprofit_id, display_name, head_person_id, declared_size, city, state, postal_code, restricted, created_at, updated_at';

export interface StageVerificationLinkInput {
  nonprofitId: string;
  personId: string;
  householdId?: string | null;
  enrollmentId?: string | null;
  checklistItemId?: string | null;
  documentKind?: string;
  label: string;
  linkTokenSha256: string;
  linkExpiresAt: string;
}

export interface ApproveEligibilityReceiptInput {
  receiptId: string;
  nonprofitId: string;
  expiresAt: string;
  decisionReason?: string | null;
}

export interface VerificationOverview {
  receipts: EligibilityReceipt[];
  passes: EligibilityPass[];
  consents: ResidentConsent[];
  incomeLimits: ProgramIncomeLimit[];
  documentRequests: DocumentRequest[];
  households: Household[];
  queue: model.VerificationQueueSummary;
  assuranceTiers: model.AssuranceTierShares;
  expiringProofs: model.ExpiringProofsSummary;
  emergencyExceptions: model.EmergencyExceptionsSummary;
  walletPasses: model.WalletPassCounts;
}

export function listEligibilityReceipts(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<EligibilityReceipt[]>> {
  const bad = missingInput<EligibilityReceipt[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Eligibility receipts',
    api.query('eligibility_receipts', (q) =>
      q
        .select(RECEIPT_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(options.limit ?? 200),
    ),
    toEligibilityReceipt,
  );
}

export function listEligibilityPasses(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<EligibilityPass[]>> {
  const bad = missingInput<EligibilityPass[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Eligibility passes',
    api.query('eligibility_passes', (q) =>
      q
        .select(PASS_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('issued_at', { ascending: false })
        .limit(options.limit ?? 200),
    ),
    toEligibilityPass,
  );
}

export function listProgramIncomeLimits(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<ProgramIncomeLimit[]>> {
  const bad = missingInput<ProgramIncomeLimit[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Program income limits',
    api.query('program_income_limits', (q) =>
      q
        .select(INCOME_LIMIT_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('effective_from', { ascending: false })
        .limit(options.limit ?? 100),
    ),
    toProgramIncomeLimit,
  );
}

export function listDocumentRequests(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<DocumentRequest[]>> {
  const bad = missingInput<DocumentRequest[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Document requests',
    api.query('document_requests', (q) =>
      q
        .select(DOCUMENT_REQUEST_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('requested_at', { ascending: false })
        .limit(options.limit ?? 200),
    ),
    toDocumentRequest,
  );
}

export function listVerificationConsents(
  nonprofitId: string,
  options: { limit?: number } = {},
): Promise<RoomResult<ResidentConsent[]>> {
  const bad = missingInput<ResidentConsent[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Resident consents',
    api.query('resident_consents', (q) =>
      q
        .select(CONSENT_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('granted_at', { ascending: false })
        .limit(options.limit ?? 200),
    ),
    toConsent,
  );
}

function finalizeWrite<T>(
  subject: string,
  res: { data: unknown; error: unknown },
  parse: (row: Readonly<Record<string, unknown>>) => T,
): RoomResult<T> {
  if (res.error) return { data: null, error: roomFailureFrom(res.error, subject) };
  const parsed = parseOne(res.data, parse);
  return parsed
    ? roomOk(parsed)
    : roomFail('unexpected_shape', `${subject} came back in an unexpected shape.`);
}

export async function stageVerificationLinkRequest(
  input: StageVerificationLinkInput,
): Promise<RoomResult<DocumentRequest>> {
  const bad = missingInput<DocumentRequest>({
    nonprofit: input.nonprofitId,
    person: input.personId,
    label: input.label,
  });
  if (bad) return bad;
  const kind = (input.documentKind ?? 'income_verification').trim();
  if (!DOC_KIND_KEY.test(kind)) {
    return roomFail('invalid_input', 'Document kind must be a lowercase snake_case key.');
  }
  if (!HEX_SHA256.test(input.linkTokenSha256)) {
    return roomFail(
      'invalid_input',
      'Verification link token must be a 64-character SHA-256 hex digest.',
    );
  }
  if (!Number.isFinite(Date.parse(input.linkExpiresAt))) {
    return roomFail('invalid_input', 'A valid link expiration timestamp is required.');
  }
  const auth = await currentUserOr<DocumentRequest>();
  if ('fail' in auth) return auth.fail;
  const created = await api.create('document_requests', {
    nonprofit_id: input.nonprofitId,
    person_id: input.personId,
    household_id: input.householdId ?? null,
    enrollment_id: input.enrollmentId ?? null,
    checklist_item_id: input.checklistItemId ?? null,
    document_kind: kind,
    label: input.label.trim(),
    status: 'requested',
    link_token_sha256: input.linkTokenSha256,
    link_expires_at: input.linkExpiresAt,
    requested_by: auth.userId,
  });
  return finalizeWrite('Verification link', created, toDocumentRequest);
}

export async function approveEligibilityReceipt(
  input: ApproveEligibilityReceiptInput,
): Promise<RoomResult<EligibilityReceipt>> {
  const bad = missingInput<EligibilityReceipt>({
    receipt: input.receiptId,
    nonprofit: input.nonprofitId,
    expiration: input.expiresAt,
  });
  if (bad) return bad;
  const auth = await currentUserOr<EligibilityReceipt>();
  if ('fail' in auth) return auth.fail;
  const existing = await readOne(
    'Eligibility receipt',
    api.query('eligibility_receipts', (q) =>
      q
        .select(RECEIPT_COLUMNS)
        .eq('id', input.receiptId)
        .eq('nonprofit_id', input.nonprofitId)
        .maybeSingle(),
    ),
    toEligibilityReceipt,
  );
  if (!existing.data) return { data: null, error: existing.error };
  const check = checkReceiptApprovalEligibility({
    receipt: existing.data,
    approverUserId: auth.userId,
    expiresAt: input.expiresAt,
  });
  if (!check.allowed) {
    const code = check.reason === 'self_approval_forbidden' ? 'forbidden' : 'invalid_input';
    return roomFail(code, check.message ?? 'Receipt cannot be approved.');
  }
  const updated = await api.update('eligibility_receipts', input.receiptId, {
    status: 'approved',
    expires_at: input.expiresAt,
    decision_reason: input.decisionReason ?? null,
  });
  return finalizeWrite('Eligibility receipt', updated, toEligibilityReceipt);
}

export async function getVerificationOverview(
  nonprofitId: string,
  options: { limit?: number; now?: Date } = {},
): Promise<RoomResult<VerificationOverview>> {
  const bad = missingInput<VerificationOverview>({ nonprofit: nonprofitId });
  if (bad) return bad;
  const limit = options.limit ?? 200;
  const now = options.now ?? new Date();
  const [receipts, passes, consents, incomeLimits, documentRequests, households] =
    await Promise.all([
      listEligibilityReceipts(nonprofitId, { limit }),
      listEligibilityPasses(nonprofitId, { limit }),
      listVerificationConsents(nonprofitId, { limit }),
      listProgramIncomeLimits(nonprofitId, { limit: Math.min(limit, 100) }),
      listDocumentRequests(nonprofitId, { limit }),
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
  if (!receipts.data) return { data: null, error: receipts.error };
  if (!passes.data) return { data: null, error: passes.error };
  if (!consents.data) return { data: null, error: consents.error };
  if (!incomeLimits.data) return { data: null, error: incomeLimits.error };
  if (!documentRequests.data) return { data: null, error: documentRequests.error };
  if (!households.data) return { data: null, error: households.error };
  return roomOk({
    receipts: receipts.data,
    passes: passes.data,
    consents: consents.data,
    incomeLimits: incomeLimits.data,
    documentRequests: documentRequests.data,
    households: households.data,
    queue: model.computeVerificationQueueSummary(receipts.data, documentRequests.data, now),
    assuranceTiers: model.computeAssuranceTierShares(receipts.data, now),
    expiringProofs: model.computeExpiringProofs(receipts.data, documentRequests.data, now),
    emergencyExceptions: model.computeEmergencyExceptions(receipts.data, households.data, now),
    walletPasses: model.computeWalletPassCounts(passes.data, households.data, consents.data, now),
  });
}
