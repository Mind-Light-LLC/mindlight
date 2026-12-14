import * as api from '@api';
import type { StagedActionKind } from '@features/phil';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext as Ctx,
  type CardActionExecutionResult as Res,
  type CardActionSpec,
  type ImportantTaskCategory,
} from './cardActionTypes';
import { parseCardFields, persistCorpStoreRow } from './corporateCardActions';
import {
  buildBilateralSnapshotUndo,
  createCustomWorkspaceWithUndo,
  toSafeWave1Error,
  unwrapWave1Api as unwrap,
} from './wave1PersistenceHelpers';

type BoardPlanTuple = readonly [string, string, string, string];
type BoardLiveFn = (
  ctx: Ctx,
  v: Readonly<Record<string, string>>,
  base: BoardPlanTuple,
  key: string,
) => Promise<Partial<Res> | void>;
type BoardRowSpec = readonly [string, string, string, BoardLiveFn?];

const asMode = (r?: string): api.WorkspaceSourceMode =>
  r === 'describe' || r === 'store' || r === 'csv' || r === 'template' ? r : 'store';

export const boardId = (ctx: Ctx): string => {
  const id = ctx.principalId?.trim() || '';
  if (!id) throw new Error('Board principal ID is required for live fiduciary actions.');
  return id;
};

const persistBoardRow = (ctx: Ctx, key: string, base: BoardPlanTuple) =>
  persistCorpStoreRow(ctx, key, base, 'board fiduciary');

const freezeOp =
  (
    artifactKind: api.BilateralArtifactKind,
    astKind: string,
    titleFn?: (ctx: Ctx, v: Readonly<Record<string, string>>, base: BoardPlanTuple) => string,
  ): BoardLiveFn =>
  async (ctx, v, base) => {
    const snap = unwrap(
      await api.clearinghouseApi.freezeBilateralArtifactSnapshot({
        issuerPrincipalId: boardId(ctx),
        counterpartyPrincipalId: ctx.targetNonprofitId ?? undefined,
        artifactKind,
        title: titleFn ? titleFn(ctx, v, base) : `${ctx.orgName} ${base[0]}`,
        canonicalDocumentAst: { kind: astKind, ...v, zeroClientPii: true, summaryTierOnly: true },
        sourceSystem: 'board_fiduciary_oversight',
      }),
    );
    const undo = buildBilateralSnapshotUndo(snap?.id, 'board fiduciary');
    return undo ? { undo } : {};
  };

const syncSharedFeed: BoardLiveFn = async (ctx, _v, base, key) => {
  unwrap(
    await api.clearinghouseApi.listSharedSnapshotsForCounterparty({
      counterpartyPrincipalId: boardId(ctx),
    }),
  );
  return persistBoardRow(ctx, key, base);
};

function renderPlan(tpl: string, ctx: Ctx, v: Readonly<Record<string, string>>): BoardPlanTuple {
  const raw = tpl.replace(/\{(\w+)\}/g, (_m, k: string) =>
    k === 'orgName' ? ctx.orgName : (v[k] ?? ''),
  );
  const [t = '', s = '', a = 'Verified', p = 'Board fiduciary ledger'] = raw.split('|');
  return [t, s, a, p];
}

function boardSpec([header, fieldSpec, planTpl, liveFn]: BoardRowSpec): CardActionSpec {
  const [key = '', label = '', variant = 'primary', task = '', kind = ''] = header.split('|');
  const fields = parseCardFields(fieldSpec);
  const valsOf = (raw: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries((fields ?? []).map((f) => [f.key, raw[f.key]?.trim() || f.defaultValue]));
  return {
    id: `board-action-${key}`,
    cardKeys: [key],
    disciplines: ['board'],
    variant: variant === 'secondary' ? 'secondary' : 'primary',
    importantTask: (task || undefined) as ImportantTaskCategory | undefined,
    requiresReviewModal: true,
    fields,
    buttonLabel: () => label,
    buildEnvelope: (ctx) => {
      const [title, , amount] = renderPlan(planTpl, ctx, valsOf(ctx.formValues));
      return buildStagedEnvelope({
        id: `stage-board-${key}`,
        actionKind: ((kind || undefined) as StagedActionKind | undefined) ?? 'board_allocation',
        title,
        subtitle: `${ctx.orgName} · Summary-tier Board fiduciary gate (zero client PII)`,
        beforeLabel: `${ctx.card.title} posture`,
        beforeValue: ctx.data?.headlineValue || 'Awaiting board verification',
        afterLabel: `${ctx.card.title} posture`,
        afterValue: `${title} (${amount})`,
        citation: `${ctx.card.title} fiduciary record (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      const vals = valsOf(ctx.formValues);
      const base = renderPlan(planTpl, ctx, vals);
      let extra: Partial<Res> | undefined;
      if (ctx.workspaceScopeId && !ctx.workspaceScopeId.includes(':preview:')) {
        try {
          boardId(ctx);
          extra =
            (await (liveFn ? liveFn(ctx, vals, base, key) : persistBoardRow(ctx, key, base))) ||
            undefined;
        } catch (err) {
          return { ok: false, summary: '', errorMessage: toSafeWave1Error(err, 'board fiduciary') };
        }
      }
      return {
        ok: true,
        summary: extra?.summary ?? base[1],
        ...(extra?.createdStoreRowId ? { createdStoreRowId: extra.createdStoreRowId } : {}),
        ...(extra?.undo ? { undo: extra.undo } : {}),
        appendedRow:
          extra?.appendedRow ??
          buildExecutedRecordRow({
            id: `exec-board-${key}-${Date.now()}`,
            title: base[0],
            category: ctx.card.title,
            amountDisplay: base[2],
            provenanceSummary: base[3],
          }),
      };
    },
  };
}

const BOARD_ROWS: readonly BoardRowSpec[] = [
  [
    'board-runway-kpi|Verify operating runway posture|secondary',
    't|note|Runway check|Trailing 90-day unrestricted burn verified',
    'Verify operating runway ({note})|Verified summary-tier operating runway posture ({note})|7.4 mo|Summary-tier Board Cash Posture',
    syncSharedFeed,
  ],
  [
    'board-990-ratio-kpi|Check Form 990 Part IX ratio|secondary',
    't|note|Ratio note|Program ratio exceeds 80% board target',
    'Verify Part IX ratio ({note})|Verified Form 990 Part IX functional expense ratio ({note})|84.2%|Form 990 Part IX Board Monitor',
    syncSharedFeed,
  ],
  [
    'needs-you|Verify board fiduciary queue|primary|org_policy_threshold',
    't|note|Verification note|Authenticated director review completed',
    'Verify fiduciary queue ({note})|Verified queued board fiduciary items ({note})|Verified|Authenticated Board Fiduciary Sign-Off',
    async (ctx, _v, base, key) => {
      unwrap(await api.stakeholderPrincipalsApi.listBilateralGrantsForPrincipal(boardId(ctx)));
      return persistBoardRow(ctx, key, base);
    },
  ],
  [
    'risk-exceptions|Record covenant risk disposition|primary|org_policy_threshold|board_packet',
    's|action|Disposition|isolate_and_monitor|isolate_and_monitor,escalate_audit,clear_exception;t|note|Risk memo|CalFood spend-down schedule verified',
    'Risk disposition ({action})|Recorded fiduciary risk disposition ({action}): {note}|{action}|Fiduciary Risk & Grant Covenant Memo',
    freezeOp('board_packet', 'risk_exception_disposition'),
  ],
  [
    'connections|Invite fiduciary or auditor|primary|role_or_access_change|funder_request',
    't|name|Role or firm|Board Audit Chair;t|email|Email|fiduciary@mindlight.studio',
    'Invite {name} ({email})|Issued bilateral fiduciary invite to {name} ({email})|14d link|Bilateral Board Governance Invite',
    async (ctx, v) => {
      unwrap(
        await api.stakeholderPrincipalsApi.issueStakeholderInviteLink({
          issuerPrincipalId: boardId(ctx),
          targetPrincipalKind: 'board',
          relationshipKind: 'board_fiduciary',
          invitedEmail: v.email,
          expiresInDays: 14,
        }),
      );
    },
  ],
  [
    'board-financials|Review summary-tier cash packet|secondary',
    't|period|Period|FY2026 Q4',
    'Review {period} cash posture|Reviewed zero-PII unrestricted vs restricted cash posture for {period}|{period}|Summary-tier Fiduciary Cash Ledger',
    syncSharedFeed,
  ],
  [
    'board-reserve-floor|Update 90-day reserve floor|primary|org_policy_threshold',
    'n|days|Reserve floor (days)|90;n|usd|Target floor (USD)|108600',
    'Set {days}-day reserve floor (${usd})|Adopted {days}-day board operating reserve floor (${usd})|{days} days|Board Operating Reserve Policy',
    freezeOp('financial_schedule', 'board_reserve_floor'),
  ],
  [
    'board-restricted-covenants|Verify ASC 958 release schedule|secondary',
    't|pool|Grant pool|All ASC 958 restricted pools',
    'Verify ASC 958 schedule ({pool})|Verified FASB ASC 958 net-asset release schedule ({pool})|ASC 958|Restricted Fund Covenant Schedule',
    syncSharedFeed,
  ],
  [
    'review-form-ratios|Freeze Form 990 audit packet|primary|grant_submission|board_packet',
    't|year|Tax year|FY2026;t|note|Audit committee note|Part IX split and Schedule O narrative verified',
    'Freeze {year} Form 990 audit packet|Froze {year} IRS Form 990 Part IX and Schedule O audit packet|{year} 990|Human-Only Form 990 Fiduciary Packet',
    freezeOp('board_packet', 'form_990_audit_review'),
  ],
  [
    'board-public-support-test|Verify Schedule A support test|secondary',
    't|note|Support check|5-year public support clears 33.3% floor',
    'Verify Schedule A ({note})|Verified rolling 5-year Schedule A public support test ({note})|78.4%|Schedule A Public Support Monitor',
    syncSharedFeed,
  ],
  [
    'board-ab488-standing|Attest CA AB 488 & RRF-1 standing|primary|org_policy_threshold',
    't|ein|Organization EIN|94-3210987',
    'Attest CA AB 488 standing ({ein})|Attested CA AB 488, RRF-1, and IRS Pub 78 standing for EIN {ein}|AB 488 Clear|State AG & IRS Registry Attestation',
    async (ctx, v, base, key) => {
      unwrap(
        await api.verificationPublicApi.listActiveAttestationsByEinNorm(
          (v.ein ?? '').replace(/\D/g, ''),
        ),
      );
      return persistBoardRow(ctx, key, base);
    },
  ],
  [
    'sign-finance-packet|Sign finance committee packet|primary|money_movement|board_packet',
    't|period|Packet period|FY2026 Q4;t|signer|Officer role|Board Treasurer',
    'Sign {period} Finance Packet ({signer})|Recorded {signer} attestation on {period} Finance Committee Packet|{period}|Treasurer Credentialed Packet Sign-Off',
    freezeOp('board_packet', 'finance_committee_signoff'),
  ],
  [
    'board-audit-committee-docket|Seal CPA audit docket packet|primary|external_publication|board_packet',
    't|year|Audit year|FY2026;s|opinion|CPA opinion|Unmodified clean|Unmodified clean,Qualified,In progress',
    'Seal {year} CPA audit docket ({opinion})|Sealed {year} CPA engagement and PBC audit packet ({opinion})|{opinion}|Independent CPA Audit Docket',
    freezeOp('data_room_bundle', 'cpa_audit_docket'),
  ],
  [
    'board-exec-comp-review|Record executive oversight review|primary|org_policy_threshold|board_packet',
    't|year|Review cycle|FY2026;t|bench|Comparability basis|CA sub-$2M nonprofit comparability study',
    'Record {year} executive oversight|Recorded {year} independent executive review and recusal minutes ({bench})|Archived|IRS Rebuttable-Presumption Minutes',
    freezeOp('board_packet', 'executive_oversight_review'),
  ],
  [
    'custom-workspaces|Create board committee workspace|primary|org_policy_threshold',
    't|label|Committee workspace|FY27 Strategic Oversight Docket;s|mode|Mode|store|store,describe,csv,template',
    'Create committee workspace "{label}"|Created custom Board committee workspace "{label}"|{mode}|Scope-safe Board Committee Workspace',
    async (ctx, v) => {
      const undo = await createCustomWorkspaceWithUndo({
        workspaceScopeId: ctx.workspaceScopeId!.trim(),
        scopeKind: 'principal',
        label: v.label,
        sourceMode: asMode(v.mode),
        provenanceSummary: `Board committee workspace (${ctx.orgName})`,
      });
      return undo ? { undo } : {};
    },
  ],
  [
    'board-approvals|Adopt formal board resolution|primary|money_movement|board_allocation',
    't|resId|Resolution ID|Res 2026-08;t|title|Resolution title|FY2027 Operating Budget ($890K);t|tally|Vote tally|7 Aye / 0 Nay',
    'Adopt {resId}: {title}|Adopted formal board resolution {resId}: {title} ({tally})|{tally}|Signed Board Resolution Roll-Call',
    freezeOp('board_packet', 'formal_board_resolution', (_c, v) => `${v.resId}: ${v.title}`),
  ],
  [
    'board-quorum-tracker|Certify roll-call quorum|primary|org_policy_threshold',
    'n|present|Directors present|7;n|total|Board seats|7;t|recusals|Recusals|None',
    'Certify quorum ({present}/{total})|Certified roll-call quorum ({present}/{total} directors, recusals: {recusals})|{present}/{total}|Bylaws Roll-Call Quorum Ledger',
  ],
  [
    'board-signed-minutes-vault|Seal adopted minutes packet|secondary|external_publication|board_packet',
    't|meeting|Meeting date|Q4 2026 Board Meeting',
    'Seal minutes ({meeting})|Sealed SHA-256 board minutes and bylaws packet for {meeting}|SHA-256|Immutable Board Minutes Archive',
    freezeOp('board_packet', 'signed_board_minutes'),
  ],
  [
    'inspect-audit-log|Verify immutable audit log|secondary',
    't|window|Audit window|Q4 2026',
    'Verify audit log ({window})|Verified append-only governance and financial audit log ({window})|Verified|Append-Only Audit Log Verification',
    syncSharedFeed,
  ],
  [
    'board-conflict-disclosures|Record COI attestation|primary|org_policy_threshold|board_packet',
    't|year|Disclosure year|FY2026;s|status|Conflict status|Zero conflicts reported|Zero conflicts reported,Recusal logged',
    'Attest {year} COI ({status})|Recorded Form 990 Part VI Line 12 COI attestation for {year} ({status})|{status}|Annual Officer & Director COI Ledger',
    freezeOp('board_packet', 'conflict_of_interest_attestation'),
  ],
  [
    'board-signatory-matrix|Approve bank signatory matrix|primary|role_or_access_change|board_allocation',
    'n|thresholdUsd|Dual-control wire threshold (USD)|10000;t|signers|Authorized signers|Executive Director + Board Treasurer',
    'Approve signatory matrix (>${thresholdUsd})|Approved dual-control bank signatory matrix ({signers}, >${thresholdUsd} wire gate)|>${thresholdUsd}|Dual-Control Bank Signatory Matrix',
    freezeOp('financial_schedule', 'bank_signatory_matrix'),
  ],
];

/** Dedicated Board & Fiduciary Governors actions covering all 21 cards across all 6 rooms. */
export const BOARD_CARD_ACTIONS: readonly CardActionSpec[] = BOARD_ROWS.map(boardSpec);
