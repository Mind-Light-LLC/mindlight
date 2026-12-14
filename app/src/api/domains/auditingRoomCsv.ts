/**
 * Auditing room masking, Planned report format declarations, and CSV-only inspector bundle.
 * Serves planned_surfaces.auditing in config/product-contract.yaml.
 * Exports are strictly CSV only, with zero HIPAA or official HMIS/HUD/HRSA format claims.
 */
import type { AssistanceRequest } from './disbursementsModel';
import type { EligibilityReceipt } from './eligibilityVerificationRows';

export const PLANNED_AUDIT_REPORT_FORMATS = [
  {
    id: 'single_audit_2_cfr_200',
    label: 'Single Audit (2 CFR 200)',
    status: 'Planned',
    exportFormat: 'csv_only',
  },
  {
    id: 'hud_hmis',
    label: 'HUD HMIS',
    status: 'Planned',
    exportFormat: 'csv_only',
  },
  {
    id: 'hrsa_uds',
    label: 'HRSA UDS',
    status: 'Planned',
    exportFormat: 'csv_only',
  },
] as const;

export const AUDITING_EXPORT_POLICY = {
  exportFormat: 'csv',
  mimeType: 'text/csv;charset=utf-8',
  officialAgencyFormatsAvailable: false,
  hipaaClaimed: false,
} as const;

export type ReceiptLedgerAction =
  'receipt_pending' | 'receipt_approved' | 'receipt_revoked' | 'payment_approved' | 'payment_paid';

export interface MaskedReceiptLedgerEntry {
  id: string;
  occurredAt: string;
  householdId: string;
  caseLabel: string;
  action: ReceiptLedgerAction;
  summary: string;
  receiptHashPrefix: string | null;
  actorId: string | null;
  sampled: boolean;
}

export interface InspectorBundleRowInput {
  request: AssistanceRequest;
  receipt: EligibilityReceipt | null;
  householdDisplayName: string | null;
  householdRestricted: boolean;
  consentValid: boolean;
  checklistComplete: boolean;
}

export interface SerializeInspectorBundleOptions {
  outsideAuditor?: boolean;
  sampledHouseholdIds?: ReadonlySet<string>;
}

const FORMULA_LEAD = /^[=+\-@\t\r]/;

function extractLastInitial(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  const last = parts.length > 0 ? parts[parts.length - 1] : '';
  const initial = last.charAt(0).toUpperCase();
  return /[A-Z0-9]/.test(initial) ? initial : 'X';
}

/**
 * Masks resident case labels for outside auditors unless the household is sampled.
 * Confidential households stay masked even when sampled.
 */
export function maskAuditorCaseLabel(
  displayName: string | null,
  options: {
    householdId: string;
    outsideAuditor?: boolean;
    sampled?: boolean;
    restricted?: boolean;
  },
): string {
  const shortRef = options.householdId.slice(0, 8);
  if (options.restricted) {
    return `Confidential (${shortRef})`;
  }
  const clean = displayName?.trim() ?? '';
  if (!clean) {
    return `Case (${shortRef})`;
  }
  if (options.outsideAuditor && !options.sampled) {
    return `${extractLastInitial(clean)}. (${shortRef})`;
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  const lastName = parts.length > 0 ? parts[parts.length - 1] : clean;
  return `${lastName} (${shortRef})`;
}

export function receiptHashPrefixOf(hash: string | null | undefined): string | null {
  if (typeof hash !== 'string' || hash.length < 8) return null;
  return hash.slice(0, 10);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const safe = FORMULA_LEAD.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildMaskedReceiptLedger(params: {
  receipts: readonly EligibilityReceipt[];
  requests: readonly AssistanceRequest[];
  householdsById: ReadonlyMap<string, { displayName: string; restricted: boolean }>;
  outsideAuditor?: boolean;
  sampledHouseholdIds?: ReadonlySet<string>;
  limit?: number;
}): MaskedReceiptLedgerEntry[] {
  const sampledSet = params.sampledHouseholdIds ?? new Set<string>();
  const entries: MaskedReceiptLedgerEntry[] = [];

  for (const r of params.receipts) {
    const hh = params.householdsById.get(r.householdId);
    const sampled = sampledSet.has(r.householdId);
    const restricted = r.householdRestricted || Boolean(hh?.restricted);
    const caseLabel = maskAuditorCaseLabel(r.householdName ?? hh?.displayName ?? null, {
      householdId: r.householdId,
      outsideAuditor: params.outsideAuditor,
      sampled,
      restricted,
    });
    const hashPrefix = receiptHashPrefixOf(r.receiptHash);
    if (r.status === 'revoked' && r.revokedAt) {
      entries.push({
        id: `receipt-revoked:${r.id}`,
        occurredAt: r.revokedAt,
        householdId: r.householdId,
        caseLabel,
        action: 'receipt_revoked',
        summary: `Eligibility proof revoked (${r.incomeBand})`,
        receiptHashPrefix: hashPrefix,
        actorId: r.approvedBy ?? r.createdBy,
        sampled,
      });
    } else if (r.status === 'approved' && r.approvedAt) {
      entries.push({
        id: `receipt-approved:${r.id}`,
        occurredAt: r.approvedAt,
        householdId: r.householdId,
        caseLabel,
        action: 'receipt_approved',
        summary: `Eligibility proof approved (${r.incomeBand}, Tier ${r.assuranceTier})`,
        receiptHashPrefix: hashPrefix,
        actorId: r.approvedBy,
        sampled,
      });
    } else if (r.status === 'pending') {
      entries.push({
        id: `receipt-pending:${r.id}`,
        occurredAt: r.createdAt,
        householdId: r.householdId,
        caseLabel,
        action: 'receipt_pending',
        summary: `Eligibility proof submitted (${r.incomeBand})`,
        receiptHashPrefix: hashPrefix,
        actorId: r.createdBy,
        sampled,
      });
    }
  }

  for (const req of params.requests) {
    if (req.status !== 'approved' && req.status !== 'paid') continue;
    const hh = params.householdsById.get(req.householdId);
    const sampled = sampledSet.has(req.householdId);
    const restricted = req.householdRestricted || Boolean(hh?.restricted);
    const caseLabel = maskAuditorCaseLabel(req.householdName ?? hh?.displayName ?? null, {
      householdId: req.householdId,
      outsideAuditor: params.outsideAuditor,
      sampled,
      restricted,
    });
    const receipt = params.receipts.find((item) => item.id === req.receiptId) ?? null;
    const dollars = (req.amountCents / 100).toFixed(2);
    const isPaid = req.status === 'paid' && req.paidAt !== null;
    entries.push({
      id: `payment-${req.status}:${req.id}`,
      occurredAt: (isPaid ? req.paidAt : req.approvedAt) ?? req.updatedAt,
      householdId: req.householdId,
      caseLabel,
      action: isPaid ? 'payment_paid' : 'payment_approved',
      summary: isPaid
        ? `Assistance paid ($${dollars} USD)`
        : `Assistance approved ($${dollars} USD)`,
      receiptHashPrefix: receiptHashPrefixOf(receipt?.receiptHash),
      actorId: req.approvedBy ?? req.requestedBy,
      sampled,
    });
  }

  entries.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  return entries.slice(0, params.limit ?? 50);
}

const CSV_HEADERS = [
  'request_id',
  'paid_or_approved_at',
  'household_ref',
  'case_label',
  'sampled',
  'consent_valid',
  'income_band',
  'income_basis',
  'assurance_tier',
  'proof_status',
  'proof_expires_at',
  'receipt_hash_prefix',
  'checklist_complete',
  'payment_status',
  'amount_cents',
  'fund_id',
  'requested_by',
  'approved_by',
  'report_format_scope',
] as const;

/**
 * Serializes the CSV-only inspector evidence bundle.
 * Never exports dollar income, bank details, street addresses, case notes, or agency XML/EDI claims.
 */
export function serializeInspectorBundleCsv(
  rows: readonly InspectorBundleRowInput[],
  options: SerializeInspectorBundleOptions = {},
): string {
  const sampledSet = options.sampledHouseholdIds ?? new Set<string>();
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const item of rows) {
    const { request, receipt } = item;
    const sampled = sampledSet.has(request.householdId);
    const caseLabel = maskAuditorCaseLabel(item.householdDisplayName, {
      householdId: request.householdId,
      outsideAuditor: options.outsideAuditor ?? true,
      sampled,
      restricted: item.householdRestricted,
    });
    const cells = [
      request.id,
      request.paidAt ?? request.approvedAt ?? request.createdAt,
      request.householdId.slice(0, 8),
      caseLabel,
      sampled && !item.householdRestricted,
      item.consentValid,
      receipt?.incomeBand ?? '',
      receipt?.incomeBasis ?? '',
      receipt?.assuranceTier ?? '',
      receipt?.status ?? 'missing',
      receipt?.expiresAt ?? '',
      receiptHashPrefixOf(receipt?.receiptHash) ?? '',
      item.checklistComplete,
      request.status,
      request.amountCents,
      request.fundId ?? '',
      request.requestedBy ?? '',
      request.approvedBy ?? '',
      'csv_evidence_only_single_audit_2cfr200_hud_hmis_hrsa_uds_planned',
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }

  return `${lines.join('\n')}\n`;
}
