/**
 * Financials disbursement portfolio summaries: clawback risk, second-approver queue,
 * drawdown packet, and payee W-9 posture.
 */
import {
  W9_READY_STATUSES,
  type AssistanceRequest,
  type ProofLockEvaluation,
} from './disbursementsRows';
import type { EligibilityReceipt } from './eligibilityVerificationRows';

export * from './disbursementsRows';

export interface ClawbackRiskSummary {
  paymentCount: number;
  amountCents: number;
  requestIds: string[];
}

export interface WaitingOnSecondApproverSummary {
  count: number;
  amountCents: number;
  readyCount: number;
  blockedBySelfCount: number;
  items: Array<{
    request: AssistanceRequest;
    proofLock: ProofLockEvaluation;
  }>;
}

export interface FundProofSummary {
  fundId: string;
  fundName: string | null;
  totalAmountCents: number;
  proofBackedAmountCents: number;
  proofBackedPercent: number;
}

export interface DrawdownPacketSummary {
  amountCents: number;
  receiptBackedPaymentCount: number;
  excludedUnbackedCount: number;
  nextDueAt: string | null;
  receiptHashes: string[];
  funds: FundProofSummary[];
}

export interface PayeeW9Summary {
  landlordAndUtilityCount: number;
  missingW9Count: number;
}

export function computeClawbackRisk(
  requests: readonly AssistanceRequest[],
  receiptsById: ReadonlyMap<string, EligibilityReceipt>,
  grantPeriodEndsByFundId: Readonly<Record<string, string>> = {},
): ClawbackRiskSummary {
  let paymentCount = 0;
  let amountCents = 0;
  const requestIds: string[] = [];
  for (const req of requests) {
    if (req.status !== 'submitted' && req.status !== 'approved' && req.status !== 'paid') continue;
    const grantEnd =
      (req.fundId ? grantPeriodEndsByFundId[req.fundId] : undefined) ?? req.fundExpiresAt;
    if (!grantEnd) continue;
    const grantEndMs = Date.parse(grantEnd);
    if (!Number.isFinite(grantEndMs)) continue;
    const receipt = req.receiptId ? (receiptsById.get(req.receiptId) ?? null) : null;
    const proofExpMs = receipt?.expiresAt ? Date.parse(receipt.expiresAt) : Number.NaN;
    if (
      !receipt ||
      receipt.revokedAt !== null ||
      !Number.isFinite(proofExpMs) ||
      proofExpMs < grantEndMs
    ) {
      paymentCount += 1;
      amountCents += req.amountCents;
      requestIds.push(req.id);
    }
  }
  return { paymentCount, amountCents, requestIds };
}

export function computeWaitingOnSecondApprover(params: {
  requests: readonly AssistanceRequest[];
  evaluationsById: ReadonlyMap<string, ProofLockEvaluation>;
  actorUserId?: string | null;
}): WaitingOnSecondApproverSummary {
  const actor = params.actorUserId?.trim() || null;
  let amountCents = 0;
  let readyCount = 0;
  let blockedBySelfCount = 0;
  const items: Array<{ request: AssistanceRequest; proofLock: ProofLockEvaluation }> = [];
  for (const request of params.requests) {
    if (request.status !== 'submitted') continue;
    const proofLock = params.evaluationsById.get(request.id) ?? {
      requestId: request.id,
      state: 'blocked' as const,
      blockingReasons: ['expired_or_missing_proof' as const],
      proofValidThrough: null,
    };
    if (actor && request.requestedBy === actor) {
      blockedBySelfCount += 1;
      continue;
    }
    amountCents += request.amountCents;
    if (proofLock.state === 'ready') readyCount += 1;
    items.push({ request, proofLock });
  }
  return { count: items.length, amountCents, readyCount, blockedBySelfCount, items };
}

export function computeDrawdownPacketSummary(
  requests: readonly AssistanceRequest[],
  receiptsById: ReadonlyMap<string, EligibilityReceipt>,
  now: Date = new Date(),
): DrawdownPacketSummary {
  const nowMs = now.getTime();
  let amountCents = 0;
  let receiptBackedPaymentCount = 0;
  let excludedUnbackedCount = 0;
  let earliestFundExpMs = Number.POSITIVE_INFINITY;
  let nextDueAt: string | null = null;
  const receiptHashes = new Set<string>();
  const fundMap = new Map<string, { name: string | null; total: number; backed: number }>();

  for (const req of requests) {
    if (req.status !== 'approved' && req.status !== 'paid') continue;
    const receipt = req.receiptId ? (receiptsById.get(req.receiptId) ?? null) : null;
    const refMs = req.paidAt ? Date.parse(req.paidAt) : nowMs;
    const expMs = receipt?.expiresAt ? Date.parse(receipt.expiresAt) : Number.NaN;
    const backed =
      receipt !== null &&
      receipt.status === 'approved' &&
      receipt.revokedAt === null &&
      Number.isFinite(expMs) &&
      expMs > (Number.isFinite(refMs) ? refMs : nowMs);

    if (req.fundId) {
      const bucket = fundMap.get(req.fundId) ?? { name: req.fundName, total: 0, backed: 0 };
      bucket.total += req.amountCents;
      if (backed) bucket.backed += req.amountCents;
      fundMap.set(req.fundId, bucket);
      if (req.fundExpiresAt) {
        const dueMs = Date.parse(req.fundExpiresAt);
        if (Number.isFinite(dueMs) && dueMs >= nowMs && dueMs < earliestFundExpMs) {
          earliestFundExpMs = dueMs;
          nextDueAt = req.fundExpiresAt;
        }
      }
    }

    if (backed && receipt) {
      amountCents += req.amountCents;
      receiptBackedPaymentCount += 1;
      receiptHashes.add(receipt.receiptHash);
    } else {
      excludedUnbackedCount += 1;
    }
  }

  const funds: FundProofSummary[] = [...fundMap.entries()].map(([fundId, info]) => ({
    fundId,
    fundName: info.name,
    totalAmountCents: info.total,
    proofBackedAmountCents: info.backed,
    proofBackedPercent: info.total > 0 ? Math.round((info.backed / info.total) * 100) : 0,
  }));

  return {
    amountCents,
    receiptBackedPaymentCount,
    excludedUnbackedCount,
    nextDueAt,
    receiptHashes: [...receiptHashes],
    funds,
  };
}

export function computePayeeW9Summary(requests: readonly AssistanceRequest[]): PayeeW9Summary {
  const seenPayees = new Map<string, boolean>();
  for (const req of requests) {
    if (req.payeeKind !== 'landlord' && req.payeeKind !== 'utility') continue;
    const key = req.payeeVendorId ?? `${req.payeeKind}:${req.payeeName.toLowerCase()}`;
    const status = req.payeeVendorW9Status?.trim().toLowerCase() ?? '';
    const ok = W9_READY_STATUSES.has(status);
    seenPayees.set(key, (seenPayees.get(key) ?? false) || ok);
  }
  let missingW9Count = 0;
  for (const hasW9 of seenPayees.values()) {
    if (!hasW9) missingW9Count += 1;
  }
  return { landlordAndUtilityCount: seenPayees.size, missingW9Count };
}
