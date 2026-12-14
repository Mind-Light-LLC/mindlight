/**
 * Disbursement, payment-proof, and referral card mappers plus shared types/helpers
 * for the LIHEAP Verification workspace pack.
 */
import type { DisbursementsBorrowedSnapshot } from '@features/financials';
import { v8Usd } from '../../v8Parts';
import type { EvaluatedViewModel } from '../../viewEvaluator';
import type { V8Cell, V8PillSpec } from '../../viewFaceModel';
import type { BlueprintCardSpec } from '../blueprintTypes';

export interface LiheapViewerAccess {
  readonly tier: number;
  readonly isAuditor?: boolean;
}

export interface LiheapApplicationRow {
  readonly applicationId: string;
  readonly documentsComplete: boolean;
  readonly incomeVerified: boolean;
  readonly status: 'In review' | 'Approved' | 'Paid' | 'Denied';
  readonly approvedAmountCents: number;
}

interface LiheapVerificationRow {
  readonly applicationId: string;
  readonly lastVerifiedOn: string;
  readonly goodThrough: string;
  readonly documentRequestSentOn: string | null;
}

export interface LiheapMapperOptions {
  readonly viewer?: LiheapViewerAccess;
  readonly visibility?: 'full' | 'summary';
  readonly asOf?: string;
  readonly applications?: readonly LiheapApplicationRow[];
  readonly verifications?: readonly LiheapVerificationRow[];
  readonly disbursements?: DisbursementsBorrowedSnapshot | null;
  readonly receiptStatusById?: Readonly<Record<string, string>>;
  readonly teamDisplayNamesById?: Readonly<Record<string, string>>;
}

export const MAX_LIHEAP_ROWS = 4;

const SUMMARY_LOCK_PILL: V8PillSpec = {
  label: 'Payment details: directors and finance only',
  tone: 'quiet',
  icon: 'lock',
};

export const liheapStr = (v: unknown): string => (typeof v === 'string' ? v : '');
export const liheapNum = (v: unknown, fb = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fb;
export const findLiheapRow = (card: BlueprintCardSpec, kind: string) =>
  card.rows?.find((r) => r.kind === kind);

export const formatLiheapDollars = (cents: number): string => v8Usd(Math.round(cents / 100));

export function parseLiheapUtcDate(iso: string): number {
  const [y = 1970, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export const fmtLiheapDateUtc = (iso: string, withYear = false): string =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(parseLiheapUtcDate(iso)));

const receiptCell = (locked: boolean): V8Cell =>
  locked
    ? { kind: 'pill', label: 'Locked', tone: 'ok' }
    : { kind: 'pill', label: 'Missing', tone: 'warn' };

const paymentHeadPill = (visibility: 'full' | 'summary', missing: number): V8PillSpec =>
  visibility === 'summary'
    ? SUMMARY_LOCK_PILL
    : missing === 0
      ? { label: 'Nothing missing', tone: 'ok' }
      : { label: `${missing} missing proof`, tone: 'warn' };

/** Card 3: Assistance paid vs allocation meter using awardDollars and rounded 56% width. */
export function mapAssistancePaidVsAllocationCard(
  card: BlueprintCardSpec,
  disbursements?: DisbursementsBorrowedSnapshot | null,
): EvaluatedViewModel {
  const meterRow = findLiheapRow(card, 'meter');
  const fundName = liheapStr(findLiheapRow(card, 'config')?.fundName) || 'LIHEAP fund';
  const meterLabel = liheapStr(meterRow?.label) || 'Program-year allocation, Oct 1 to Sep 30';
  let paidDollars = Math.round(liheapNum(meterRow?.valueCents) / 100);
  let allocationDollars = Math.round(liheapNum(meterRow?.maxCents) / 100);

  if (disbursements?.state === 'ready' && disbursements.model) {
    const fund = disbursements.model.proofBackedFunds.find(
      (f) => f.fundName.trim().toLowerCase() === fundName.trim().toLowerCase(),
    );
    if (!fund || fund.awardDollars <= 0) {
      const msg = `No fund is named ${fundName}, so there is no allocation to measure. Want Phil to link a fund?`;
      return {
        empty: true,
        headlineValue: "Phil can't show this yet",
        headlineSub: msg,
        groundedFooter: '',
        cardGroup: card.group,
        markModel: { mark: 'table', columns: [], rows: [] },
        cannotShow: {
          message: msg,
          primary: { label: 'Link a fund', actionId: 'link_fund' },
          secondary: { label: 'Not now', actionId: 'dismiss_link_fund' },
        },
      };
    }
    paidDollars = Math.max(0, fund.spentDollars);
    allocationDollars = fund.awardDollars;
  }

  const leftDollars = Math.max(0, allocationDollars - paidDollars);
  const roundedPct =
    allocationDollars > 0 ? Math.round((paidDollars / allocationDollars) * 100) : 0;
  const paidText = v8Usd(paidDollars);
  const allocationText = v8Usd(allocationDollars);
  return {
    empty: false,
    headlineValue: paidText,
    headlineUnit: 'paid to utilities',
    headlineSub: '',
    headPill: { label: `${v8Usd(leftDollars)} left`, tone: 'ok' },
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'meters',
      items: [
        {
          label: meterLabel,
          pct: Math.min(100, roundedPct),
          valueLabel: '',
          valueText: `${paidText} of ${allocationText} · ${roundedPct}%`,
        },
      ],
    },
  };
}

/** Card 4: Payment proof table with avatar pairs and Locked vs Missing receipt pill. */
export function mapPaymentProofCard(
  card: BlueprintCardSpec,
  options?: Pick<
    LiheapMapperOptions,
    'disbursements' | 'receiptStatusById' | 'teamDisplayNamesById' | 'visibility'
  >,
): EvaluatedViewModel {
  const visibility = options?.visibility ?? 'full';
  const colRow = findLiheapRow(card, 'columns');
  const columns = Array.isArray(colRow?.labels)
    ? (colRow.labels as unknown[]).map(liheapStr)
    : ['Payment', 'Paid', 'Amount', 'Approved by', 'Receipt'];
  const tpl =
    liheapStr(colRow?.tpl) || 'minmax(0,1fr) minmax(0,0.9fr) minmax(0,0.9fr) minmax(0,1fr) auto';

  if (options?.disbursements?.state === 'ready' && options.disbursements.overview) {
    const names = options.teamDisplayNamesById ?? {};
    const receipts = options.receiptStatusById ?? {};
    const paid = options.disbursements.overview.requests
      .filter((r) => r.status === 'paid')
      .sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt))
      .map((req) => ({
        req,
        locked: Boolean(
          req.requestedBy &&
          req.approvedBy &&
          req.requestedBy !== req.approvedBy &&
          req.receiptId &&
          receipts[req.receiptId] === 'approved',
        ),
        reqName: req.requestedBy ? (names[req.requestedBy] ?? req.requestedBy) : 'Unknown',
        appName: req.approvedBy ? (names[req.approvedBy] ?? req.approvedBy) : 'Pending',
      }));
    const total = paid.length;
    const missing = paid.filter((p) => !p.locked).length;
    const unit = total === 1 ? 'payment' : 'payments';
    const earliest = paid[paid.length - 1]?.req.paidAt;
    return {
      empty: false,
      headlineValue: String(total),
      headlineUnit: unit,
      headlineSub: 'Each one has two approvals and a locked receipt.',
      headPill: paymentHeadPill(visibility, missing),
      groundedFooter: `From Disbursements, ${total} ${unit}, each with two approvals`,
      cardGroup: card.group,
      markModel:
        visibility === 'summary'
          ? { mark: 'table', columns: [], rows: [] }
          : {
              mark: 'table',
              columns,
              tpl,
              max: MAX_LIHEAP_ROWS,
              more:
                total > MAX_LIHEAP_ROWS && earliest
                  ? `and ${total - MAX_LIHEAP_ROWS} more, back to ${fmtLiheapDateUtc(earliest)}`
                  : undefined,
              rows: paid.slice(0, MAX_LIHEAP_ROWS).map(({ req, locked, reqName, appName }) => ({
                id: req.id,
                cells: [
                  req.id,
                  req.paidAt ? fmtLiheapDateUtc(req.paidAt) : 'Pending',
                  formatLiheapDollars(req.amountCents),
                  {
                    kind: 'avatars',
                    names: [reqName, appName],
                    label: `Approved by ${reqName} and ${appName}`,
                  },
                  receiptCell(locked),
                ],
              })),
            },
    };
  }

  const parts = findLiheapRow(card, 'headline_parts');
  const payments = (card.rows ?? []).filter((r) => r.kind === 'payment');
  const missing = liheapNum(
    findLiheapRow(card, 'config')?.missingProof,
    payments.filter((p) => liheapStr(p.receipt) !== 'Locked').length,
  );
  return {
    empty: false,
    headlineValue: liheapStr(parts?.value) || (card.headline ?? ''),
    headlineUnit: liheapStr(parts?.unit) || undefined,
    headlineSub: liheapStr(findLiheapRow(card, 'subline')?.text),
    headPill: paymentHeadPill(visibility, missing),
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel:
      visibility === 'summary'
        ? { mark: 'table', columns: [], rows: [] }
        : {
            mark: 'table',
            columns,
            tpl,
            max: MAX_LIHEAP_ROWS,
            more: liheapStr(findLiheapRow(card, 'more')?.text) || undefined,
            rows: payments.slice(0, MAX_LIHEAP_ROWS).map((p) => {
              const approvers = Array.isArray(p.approvers)
                ? (p.approvers as Record<string, unknown>[]).map((a) => liheapStr(a.name))
                : [];
              return {
                id: liheapStr(p.id),
                cells: [
                  liheapStr(p.id),
                  liheapStr(p.paid),
                  liheapStr(p.amount) || formatLiheapDollars(liheapNum(p.amountCents)),
                  {
                    kind: 'avatars',
                    names: approvers,
                    label: liheapStr(p.ariaLabel) || `Approved by ${approvers.join(' and ')}`,
                  },
                  receiptCell(liheapStr(p.receipt) === 'Locked'),
                ],
              };
            }),
          },
  };
}

/** Card 5: Weatherization referrals dashed card with two actions and no source line. */
export function mapWeatherizationReferralsCard(card: BlueprintCardSpec): EvaluatedViewModel {
  const message =
    liheapStr(findLiheapRow(card, 'description')?.text) ||
    'No list holds weatherization referrals, so there is nothing to count. Want a list to track referrals?';
  return {
    empty: true,
    headlineValue: card.headline ?? "Phil can't show this yet",
    headlineSub: message,
    groundedFooter: '',
    cardGroup: card.group,
    markModel: { mark: 'table', columns: [], rows: [] },
    cannotShow: {
      message,
      primary: {
        label: card.actions?.[0] ?? 'Create a Referrals list',
        actionId: 'create_referrals_list',
      },
      secondary: {
        label: card.actions?.[1] ?? 'Import a spreadsheet',
        actionId: 'import_spreadsheet',
      },
    },
  };
}
