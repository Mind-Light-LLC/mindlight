/** Pure projection layer assembling all 10 cards of planned_surfaces.financials_disbursements. */
import type { DisbursementsOverview } from '@api/domains/disbursements';
import { v8Usd } from '@features/widgets';
import {
  MAX_APPROVAL_TRAIL_ROWS,
  MAX_BANK_AND_BOOKS_ROWS,
  MAX_PROOF_BACKED_FUND_ROWS,
  MAX_REQUEST_ROWS,
  UNRESTRICTED_RUNWAY_NOTE,
  canReleaseDisbursement,
  formatBlockingReason,
  formatResidentHouseholdLabel,
  formatShortUtcDate,
  resolveActorInitials,
  resolveActorName,
  sanitizeResidentSafeText,
  type ApprovalTrailRowView,
  type BankAndBooksRowView,
  type DisbursementRequestRowView,
  type OrgFundLedgerEntry,
  type ProofBackedFundRowView,
} from './disbursementsGuards';

export interface DisbursementsSurfaceInput {
  overview: DisbursementsOverview;
  funds?: readonly OrgFundLedgerEntry[];
  plaidConnected?: boolean;
  plaidLastSync?: Date | string | null;
  quickbooksConnected?: boolean;
  quickbooksLastSync?: Date | string | null;
  unrestrictedCashDollars?: number | null;
  monthlyBurnDollars?: number | null;
  actorUserId?: string | null;
  canApproveFinance?: boolean;
  assignedHouseholdIds?: ReadonlySet<string> | readonly string[];
  teamDisplayNamesById?: Readonly<Record<string, string>>;
  now?: Date;
}

export interface DisbursementsSurfaceModel {
  freshnessLabel: string;
  staleUpdatedLabel?: string | null;
  hasAnyRequests?: boolean;
  stagedDollars: number;
  stagedCount: number;
  blockedCount: number;
  readyCount: number;
  requestRows: readonly DisbursementRequestRowView[];
  allStagedRequestRows: readonly DisbursementRequestRowView[];
  proofBackedFunds: readonly ProofBackedFundRowView[];
  totalRestrictedFunds: number;
  totalRestrictedSpentDollars?: number;
  totalRestrictedAwardDollars?: number;
  clawbackDollars: number;
  clawbackPaymentCount: number;
  fundBurnSpentPercent: number;
  fundBurnPeriodPercent: number;
  verifiedHouseholdsCount: number;
  waitingCount: number;
  waitingDollars: number;
  waitingReadyCount: number;
  waitingSelfBlockedCount: number;
  landlordAndUtilityCount: number;
  missingW9Count: number;
  bankAndBooksRows: readonly BankAndBooksRowView[];
  runwayMonths: number | null;
  runwayUnrestrictedDollars: number | null;
  runwayNote: string;
  approvalTrailRows: readonly ApprovalTrailRowView[];
  totalApprovalTrailCount: number;
  nextDrawdownDollars: number;
  nextDrawdownDueLabel: string;
  nextDrawdownReceiptCount: number;
  nextDrawdownExcludedCount: number;
  nextDrawdownHashes: readonly string[];
}

const syncStatus = (connected: boolean, raw: Date | string | null | undefined): string => {
  if (!connected) return 'Not connected';
  const label = formatShortUtcDate(raw instanceof Date ? raw.toISOString() : raw);
  return label && label !== 'Jan 1, 1970' ? `Synced ${label}` : 'Connected';
};

const STALE_SYNC_HOURS = 48;

function formatStaleAge(
  connected: boolean,
  raw: Date | string | null | undefined,
  now: Date,
): string | null {
  if (!connected || !raw) return null;
  const ms = raw instanceof Date ? raw.getTime() : Date.parse(raw);
  if (!Number.isFinite(ms)) return null;
  const diffHours = (now.getTime() - ms) / (1000 * 60 * 60);
  if (diffHours <= STALE_SYNC_HOURS) return null;
  const days = Math.max(2, Math.floor(diffHours / 24));
  return `${days} days ago`;
}

export function buildDisbursementsSurfaceModel(
  input: DisbursementsSurfaceInput,
): DisbursementsSurfaceModel {
  const {
    overview,
    funds = [],
    plaidConnected = false,
    plaidLastSync = null,
    quickbooksConnected = false,
    quickbooksLastSync = null,
    unrestrictedCashDollars = null,
    monthlyBurnDollars = null,
    actorUserId = null,
    canApproveFinance = false,
    assignedHouseholdIds,
    teamDisplayNamesById = {},
    now = new Date(),
  } = input;

  const restrictedHouseholds = new Set(
    overview.households.filter((h) => h.restricted).map((h) => h.id),
  );
  const bankSyncText = syncStatus(plaidConnected, plaidLastSync);
  const freshnessLabel = plaidConnected
    ? bankSyncText.startsWith('Synced ')
      ? `Bank s${bankSyncText.slice(1)}`
      : 'Bank connected'
    : 'Bank sync pending';

  const stagedEvaluated = overview.evaluatedRequests.filter(
    ({ request }) => request.status === 'draft' || request.status === 'submitted',
  );
  const actor = actorUserId?.trim() || null;
  const allStagedRequestRows: DisbursementRequestRowView[] = stagedEvaluated.map((ev) => {
    const { request, proofLock } = ev;
    const residentLabel = formatResidentHouseholdLabel(
      request,
      assignedHouseholdIds,
      restrictedHouseholds,
    );
    const payeeName = sanitizeResidentSafeText(request.payeeName, 'Payee');
    const release = canReleaseDisbursement({ evaluated: ev, actorUserId, canApproveFinance });
    const validLabel = formatShortUtcDate(proofLock.proofValidThrough);
    return {
      id: request.id,
      payeeName,
      residentLabel,
      payeeForResident: `${payeeName} for ${residentLabel}`,
      amountCents: request.amountCents,
      amountFormatted: v8Usd(request.amountCents / 100),
      fundName: sanitizeResidentSafeText(request.fundName, 'Unassigned fund'),
      status: request.status,
      lockState: proofLock.state,
      lockChipLabel: proofLock.state === 'ready' ? 'Ready' : 'Blocked',
      proofOrBlockText:
        proofLock.state === 'ready' && validLabel
          ? `Proof valid through ${validLabel}`
          : formatBlockingReason(proofLock.blockingReasons[0] ?? 'expired_or_missing_proof'),
      blockingReasons: proofLock.blockingReasons,
      requestedBy: request.requestedBy,
      requesterName: resolveActorName(request.requestedBy, teamDisplayNamesById, 'Caseworker'),
      requesterInitials: resolveActorInitials(request.requestedBy, teamDisplayNamesById),
      selfApprovalBlocked:
        Boolean(actor && request.requestedBy === actor) ||
        proofLock.blockingReasons.includes('same_person_approver_blocked'),
      canRelease: release.allowed,
      releaseBlockedReason: release.reason,
    };
  });

  const restrictedLedger = funds.filter((f) => f.type !== 'unrestricted');
  const ddFunds = new Map(overview.drawdownPacket.funds.map((f) => [f.fundId, f]));
  const fundIds = new Set([...restrictedLedger.map((f) => f.id), ...ddFunds.keys()]);
  const allProofFunds: ProofBackedFundRowView[] = [...fundIds].map((fundId) => {
    const ledger = restrictedLedger.find((f) => f.id === fundId);
    const dd = ddFunds.get(fundId);
    const spentDollars = Math.round((dd?.totalAmountCents ?? 0) / 100);
    const awardDollars = Math.max(
      spentDollars,
      spentDollars + Math.max(0, Math.round(ledger?.balanceDollars ?? 0)),
    );
    return {
      fundId,
      fundName: sanitizeResidentSafeText(ledger?.name ?? dd?.fundName, 'Restricted fund'),
      spentDollars,
      awardDollars,
      spentPercent:
        awardDollars > 0 ? Math.min(100, Math.round((spentDollars / awardDollars) * 100)) : 0,
      proofBackedPercent: dd?.proofBackedPercent ?? 0,
    };
  });

  const totalSpent = allProofFunds.reduce((s, f) => s + f.spentDollars, 0);
  const totalAward = allProofFunds.reduce((s, f) => s + f.awardDollars, 0);
  const timedFund = restrictedLedger.find((f) => f.createdAt && f.expiresAt);
  const startMs = timedFund?.createdAt ? Date.parse(timedFund.createdAt) : Number.NaN;
  const endMs = timedFund?.expiresAt ? Date.parse(timedFund.expiresAt) : Number.NaN;
  const fundBurnPeriodPercent =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
      ? Math.max(
          0,
          Math.min(100, Math.round(((now.getTime() - startMs) / (endMs - startMs)) * 100)),
        )
      : 0;

  const booksSync = syncStatus(quickbooksConnected, quickbooksLastSync);
  const rawBankAndBooks: BankAndBooksRowView[] = [
    { key: 'bank', label: 'Bank feed', connected: plaidConnected, syncLabel: bankSyncText },
    { key: 'books', label: 'Books', connected: quickbooksConnected, syncLabel: booksSync },
  ];
  const bankAndBooksRows = rawBankAndBooks.slice(0, MAX_BANK_AND_BOOKS_ROWS);

  const runwayMonths =
    unrestrictedCashDollars != null &&
    Number.isFinite(unrestrictedCashDollars) &&
    monthlyBurnDollars != null &&
    monthlyBurnDollars > 0
      ? Math.max(0, Math.round((unrestrictedCashDollars / monthlyBurnDollars) * 10) / 10)
      : null;

  const approvedRequests = overview.requests
    .filter((r) => r.status === 'approved' || r.status === 'paid')
    .sort((a, b) =>
      String(b.approvedAt ?? b.paidAt ?? b.updatedAt).localeCompare(
        String(a.approvedAt ?? a.paidAt ?? a.updatedAt),
      ),
    );

  const approvalTrailRows: ApprovalTrailRowView[] = approvedRequests
    .slice(0, MAX_APPROVAL_TRAIL_ROWS)
    .map((req) => {
      const approvedAtIso = req.approvedAt ?? req.paidAt ?? req.updatedAt;
      return {
        id: req.id,
        amountFormatted: v8Usd(req.amountCents / 100),
        payeeName: sanitizeResidentSafeText(req.payeeName, 'Payee'),
        residentLabel: formatResidentHouseholdLabel(
          req,
          assignedHouseholdIds,
          restrictedHouseholds,
        ),
        requesterName: resolveActorName(req.requestedBy, teamDisplayNamesById, 'Caseworker'),
        approverName: resolveActorName(req.approvedBy, teamDisplayNamesById, 'Finance approver'),
        initialsChain: `${resolveActorInitials(req.requestedBy, teamDisplayNamesById)} -> ${resolveActorInitials(req.approvedBy, teamDisplayNamesById)}`,
        dateLabel: formatShortUtcDate(approvedAtIso) ?? 'Date pending',
        approvedAtIso,
      };
    });

  return {
    freshnessLabel,
    staleUpdatedLabel: formatStaleAge(plaidConnected, plaidLastSync, now),
    hasAnyRequests: overview.requests.length > 0,
    stagedDollars: Math.round(overview.stagedAmountCents / 100),
    stagedCount: overview.stagedCount,
    blockedCount: overview.blockedCount,
    readyCount: overview.readyCount,
    requestRows: allStagedRequestRows.slice(0, MAX_REQUEST_ROWS),
    allStagedRequestRows,
    proofBackedFunds: allProofFunds.slice(0, MAX_PROOF_BACKED_FUND_ROWS),
    totalRestrictedFunds: allProofFunds.length,
    totalRestrictedSpentDollars: totalSpent,
    totalRestrictedAwardDollars: totalAward,
    clawbackDollars: Math.round(overview.clawbackRisk.amountCents / 100),
    clawbackPaymentCount: overview.clawbackRisk.paymentCount,
    fundBurnSpentPercent:
      totalAward > 0 ? Math.min(100, Math.round((totalSpent / totalAward) * 100)) : 0,
    fundBurnPeriodPercent,
    verifiedHouseholdsCount: new Set(
      overview.evaluatedRequests
        .filter((e) => e.proofLock.proofValidThrough !== null)
        .map((e) => e.request.householdId),
    ).size,
    waitingCount: overview.waitingOnSecondApprover.count,
    waitingDollars: Math.round(overview.waitingOnSecondApprover.amountCents / 100),
    waitingReadyCount: overview.waitingOnSecondApprover.readyCount,
    waitingSelfBlockedCount: overview.waitingOnSecondApprover.blockedBySelfCount,
    landlordAndUtilityCount: overview.payees.landlordAndUtilityCount,
    missingW9Count: overview.payees.missingW9Count,
    bankAndBooksRows,
    runwayMonths,
    runwayUnrestrictedDollars: unrestrictedCashDollars,
    runwayNote: UNRESTRICTED_RUNWAY_NOTE,
    approvalTrailRows,
    totalApprovalTrailCount: approvedRequests.length,
    nextDrawdownDollars: Math.round(overview.drawdownPacket.amountCents / 100),
    nextDrawdownDueLabel:
      formatShortUtcDate(overview.drawdownPacket.nextDueAt) ?? 'No due date set',
    nextDrawdownReceiptCount: overview.drawdownPacket.receiptBackedPaymentCount,
    nextDrawdownExcludedCount: overview.drawdownPacket.excludedUnbackedCount,
    nextDrawdownHashes: overview.drawdownPacket.receiptHashes,
  };
}
