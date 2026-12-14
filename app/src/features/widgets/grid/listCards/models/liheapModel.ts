/**
 * Pure card-face mappers for the LIHEAP Verification workspace pack.
 * Maps blueprint sample rows or live DisbursementsBorrowedSnapshot data into
 * EvaluatedViewModel structures consumed by createListCardModule.
 */
import { utcDateOnly } from '@lib/orgLocalDate';
import type { EvaluatedViewModel } from '../../viewEvaluator';
import type { V8Cell, V8PillSpec } from '../../viewFaceModel';
import type { BlueprintCardSpec, WorkspaceBlueprint } from '../blueprintTypes';
import {
  findLiheapRow,
  fmtLiheapDateUtc,
  formatLiheapDollars,
  liheapNum,
  liheapStr,
  mapAssistancePaidVsAllocationCard,
  mapPaymentProofCard,
  mapWeatherizationReferralsCard,
  MAX_LIHEAP_ROWS,
  parseLiheapUtcDate,
  type LiheapApplicationRow,
  type LiheapMapperOptions,
  type LiheapViewerAccess,
} from './liheapDisbursementCards';

export {
  formatLiheapDollars,
  mapAssistancePaidVsAllocationCard,
  mapPaymentProofCard,
  mapWeatherizationReferralsCard,
  type LiheapApplicationRow,
  type LiheapMapperOptions,
  type LiheapViewerAccess,
};

export const LIHEAP_PACK_ID = 'liheap-verification';

const DEFAULT_VIEWER: LiheapViewerAccess = { tier: 0, isAuditor: false };
const MS_PER_DAY = 86_400_000;
const round1 = (v: number): number => Math.round(v * 10) / 10;

export const canRequestLiheapDocuments = (viewer: LiheapViewerAccess): boolean =>
  viewer.tier >= 0 && viewer.tier <= 4 && !viewer.isAuditor;
export const requestDocumentsPrompt = (applicationId: string): string =>
  `Draft a document request for application ${applicationId}. Show me the draft and send nothing until I approve it.`;

export function stageRequestDocumentsAction(applicationId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt: requestDocumentsPrompt(applicationId),
        modeKey: 'home',
        submitImmediately: true,
      },
    }),
  );
}

/** Card 1: Applications by stage funnel (percent on first 3 rows, dollars on Approved and Paid). */
export function mapApplicationsByStageCard(
  card: BlueprintCardSpec,
  applications?: readonly LiheapApplicationRow[],
): EvaluatedViewModel {
  if (applications) {
    const submitted = applications.length;
    const docs = applications.filter((r) => r.documentsComplete).length;
    const verified = applications.filter((r) => r.incomeVerified).length;
    const approvedRows = applications.filter((r) => r.status === 'Approved' || r.status === 'Paid');
    const paidRows = applications.filter((r) => r.status === 'Paid');
    const approved = approvedRows.length;
    const paid = paidRows.length;
    const approvedCents = approvedRows.reduce((s, r) => s + r.approvedAmountCents, 0);
    const paidCents = paidRows.reduce((s, r) => s + r.approvedAmountCents, 0);
    const pct = (n: number) => (submitted > 0 ? round1((n / submitted) * 100) : 0);
    const unpaid = Math.max(0, approved - paid);
    const startIso = liheapStr(findLiheapRow(card, 'config')?.programYearStart) || '2026-10-01';
    return {
      empty: false,
      headlineValue: String(approved),
      headlineUnit: 'approved',
      headlineSub: `of ${submitted} submitted since the program year opened ${fmtLiheapDateUtc(startIso)}`,
      headPill:
        unpaid > 0
          ? { label: `${unpaid} approved, not paid yet`, tone: 'warn' }
          : { label: 'All approved households are paid', tone: 'ok' },
      groundedFooter: card.source.label,
      cardGroup: card.group,
      markModel: {
        mark: 'funnel',
        stages: [
          {
            label: 'Submitted',
            count: submitted,
            amountLabel: `${Math.round(pct(submitted))}%`,
            pct: pct(submitted),
          },
          {
            label: 'Documents complete',
            count: docs,
            amountLabel: `${Math.round(pct(docs))}%`,
            pct: pct(docs),
          },
          {
            label: 'Income verified',
            count: verified,
            amountLabel: `${Math.round(pct(verified))}%`,
            pct: pct(verified),
          },
          {
            label: 'Approved',
            count: approved,
            amountLabel: formatLiheapDollars(approvedCents),
            pct: pct(approved),
          },
          {
            label: 'Paid',
            count: paid,
            amountLabel: formatLiheapDollars(paidCents),
            pct: pct(paid),
          },
        ],
      },
    };
  }
  const parts = findLiheapRow(card, 'headline_parts');
  const pill = findLiheapRow(card, 'pill');
  return {
    empty: false,
    headlineValue: liheapStr(parts?.value) || (card.headline ?? ''),
    headlineUnit: liheapStr(parts?.unit) || undefined,
    headlineSub: liheapStr(findLiheapRow(card, 'subline')?.text),
    headPill: pill
      ? { label: liheapStr(pill.text), tone: liheapStr(pill.tone) === 'ok' ? 'ok' : 'warn' }
      : undefined,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'funnel',
      stages: (card.rows ?? [])
        .filter((r) => r.kind === 'stage')
        .map((r) => ({
          label: liheapStr(r.label),
          count: liheapNum(r.count),
          amountLabel: liheapStr(r.amountLabel) || `${Math.round(liheapNum(r.boardPct))}%`,
          pct: liheapNum(r.boardPct, liheapNum(r.pct)),
        })),
    },
  };
}

/** Card 2: Verifications expiring table with role-gated Request documents action. */
export function mapVerificationsExpiringCard(
  card: BlueprintCardSpec,
  options?: Pick<LiheapMapperOptions, 'viewer' | 'asOf' | 'verifications'>,
): EvaluatedViewModel {
  const canAct = canRequestLiheapDocuments(options?.viewer ?? DEFAULT_VIEWER);
  const cfg = findLiheapRow(card, 'config');
  const windowDays = liheapNum(cfg?.windowDays, 14);
  const urgentDays = liheapNum(cfg?.urgentWithinDays, 7);
  const lockPill: V8PillSpec = {
    label: card.lockPill ?? 'Income details: eligibility staff only',
    tone: 'quiet',
    icon: 'lock',
  };
  const columns = canAct
    ? ['Household', 'Last verified', 'Good through', 'Action']
    : ['Household', 'Last verified', 'Good through'];
  const tpl = canAct
    ? 'minmax(0,1fr) minmax(0,1.1fr) minmax(0,1.1fr) auto'
    : 'minmax(0,1fr) minmax(0,1.1fr) minmax(0,1.1fr)';

  if (options?.verifications) {
    const asOfMs = parseLiheapUtcDate(options.asOf ?? (liheapStr(cfg?.asOf) || '2026-12-02'));
    const endMs = asOfMs + windowDays * MS_PER_DAY;
    const endIso = utcDateOnly(new Date(endMs));
    const inWindow = options.verifications
      .map((row) => ({
        row,
        ms: parseLiheapUtcDate(row.goodThrough),
        daysLeft: Math.round((parseLiheapUtcDate(row.goodThrough) - asOfMs) / MS_PER_DAY),
      }))
      .filter((e) => e.ms >= asOfMs && e.ms <= endMs)
      .sort(
        (a, b) =>
          (a.row.documentRequestSentOn ? 1 : 0) - (b.row.documentRequestSentOn ? 1 : 0) ||
          a.ms - b.ms,
      );
    const noReq = inWindow.filter((e) => !e.row.documentRequestSentOn).length;
    const hidden = inWindow.slice(MAX_LIHEAP_ROWS);
    const more = hidden.length
      ? `and ${hidden.length} more expiring by ${fmtLiheapDateUtc(endIso)}${hidden.every((h) => Boolean(h.row.documentRequestSentOn)) ? ', each with a request already sent' : ''}`
      : undefined;
    return {
      empty: false,
      headlineValue: String(inWindow.length),
      headlineUnit: `expire by ${fmtLiheapDateUtc(endIso)}`,
      headlineSub:
        noReq > 0
          ? `These ${noReq} have no document request out yet.`
          : 'Every one has a document request out.',
      headPill: lockPill,
      groundedFooter: card.source.label,
      cardGroup: card.group,
      markModel: {
        mark: 'table',
        columns,
        tpl,
        hideHead: canAct ? [3] : undefined,
        max: MAX_LIHEAP_ROWS,
        more,
        rows: inWindow.slice(0, MAX_LIHEAP_ROWS).map(({ row, daysLeft }) => {
          const timing =
            daysLeft === 0 ? 'today' : daysLeft === 1 ? 'in 1 day' : `in ${daysLeft} days`;
          const due = `${fmtLiheapDateUtc(row.goodThrough)} · ${timing}`;
          const cells: V8Cell[] = [
            row.applicationId,
            fmtLiheapDateUtc(row.lastVerifiedOn, true),
            daysLeft <= urgentDays ? { kind: 'warn', text: due } : due,
          ];
          if (canAct)
            cells.push({
              kind: 'action',
              label: 'Request documents',
              actionId: 'request_documents',
              ariaLabel: `Request documents for ${row.applicationId}`,
            });
          return { id: row.applicationId, cells };
        }),
      },
    };
  }

  const parts = findLiheapRow(card, 'headline_parts');
  return {
    empty: false,
    headlineValue: liheapStr(parts?.value) || (card.headline ?? ''),
    headlineUnit: liheapStr(parts?.unit) || undefined,
    headlineSub: liheapStr(findLiheapRow(card, 'subline')?.text),
    headPill: lockPill,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'table',
      columns,
      tpl,
      hideHead: canAct ? [3] : undefined,
      max: MAX_LIHEAP_ROWS,
      more: liheapStr(findLiheapRow(card, 'more')?.text) || undefined,
      rows: (card.rows ?? [])
        .filter((r) => r.kind === 'row')
        .slice(0, MAX_LIHEAP_ROWS)
        .map((r) => {
          const id = liheapStr(r.id);
          const emphasis = Array.isArray(r.emphasis) ? (r.emphasis as number[]) : [];
          const cells: V8Cell[] = (
            Array.isArray(r.cells) ? (r.cells as unknown[]).map(liheapStr) : []
          ).map((text, idx) => (emphasis.includes(idx) ? { kind: 'warn', text } : text));
          if (canAct)
            cells.push({
              kind: 'action',
              label: liheapStr(r.action) || 'Request documents',
              actionId: liheapStr(r.actionId) || 'request_documents',
              ariaLabel: liheapStr(r.ariaLabel) || `Request documents for ${id}`,
            });
          return { id, cells };
        }),
    },
  };
}

/** Dispatches a LIHEAP Verification blueprint card to its dedicated pure mapper. */
export function mapLiheapBlueprintCard(
  card: BlueprintCardSpec,
  _blueprint: WorkspaceBlueprint,
  options?: LiheapMapperOptions,
): EvaluatedViewModel | undefined {
  switch (card.key) {
    case 'applications-by-stage':
      return mapApplicationsByStageCard(card, options?.applications);
    case 'verifications-expiring':
      return mapVerificationsExpiringCard(card, options);
    case 'assistance-paid-vs-allocation':
      return mapAssistancePaidVsAllocationCard(card, options?.disbursements);
    case 'payment-proof':
      return mapPaymentProofCard(card, options);
    case 'weatherization-referrals':
      return mapWeatherizationReferralsCard(card);
    default:
      return undefined;
  }
}
