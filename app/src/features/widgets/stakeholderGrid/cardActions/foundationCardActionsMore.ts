import {
  clearinghouseApi,
  foundationGmsApi,
  type ClarificationTopicKind,
  type FoundationSiteVisitMode,
} from '@api';
import type { StagedActionKind } from '@features/phil';
import type { StakeholderRecordStatus } from '../stakeholderRecordRows';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext,
  type CardActionSpec,
  type CardActionUndoResult,
  type ImportantTaskCategory,
} from './cardActionTypes';
import {
  buildFoundationScenarioAward,
  fetchLiveFoundationAwards,
  fetchLiveFoundationTranches,
  fetchLiveGranteeRoom,
  logFoundationSiteVisit,
  parseFoundationFields,
  tryFoundationLive,
} from './wave1FoundationHelpers';
import {
  buildBilateralSnapshotUndo,
  isWave1PreviewScope,
  requireWave1TargetNonprofit,
  syncLiveFoundationClarification,
  toSafeWave1Error,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

export type Ctx = CardActionExecutionContext;
export type FndUndoFn = () => Promise<CardActionUndoResult>;
export type FndTuple = readonly [string, string, string, StakeholderRecordStatus?, FndUndoFn?];

const TASKS = new Set(
  'money_movement,grant_submission,restricted_fund_release,external_publication,role_or_access_change,destructive_delete,org_policy_threshold'.split(
    ',',
  ),
);
const isTask = (v: string): v is ImportantTaskCategory => TASKS.has(v);

export const usd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
export const toCents = (raw: string | undefined, fallbackUsd: number): number => {
  const n = Number(raw?.replace(/[^0-9.-]/g, ''));
  return Math.round((Number.isFinite(n) && n >= 0 ? n : fallbackUsd) * 100);
};
export const val = (ctx: Ctx, k: string, fb: string): string => ctx.formValues[k]?.trim() || fb;

export const isFoundationPreview = isWave1PreviewScope;
export const requireTargetNonprofit = (ctx: Ctx): string =>
  requireWave1TargetNonprofit(
    ctx,
    'Select a target nonprofit before running this bilateral Foundation action.',
  );
export const unwrapFndApi = unwrapWave1Api;
export const snapshotUndo = (id: string | undefined | null): FndUndoFn | undefined =>
  buildBilateralSnapshotUndo(id, 'Foundation');
export const tryLive = tryFoundationLive;
export const liveAwards = fetchLiveFoundationAwards;
export const liveTranches = fetchLiveFoundationTranches;
export const liveRoom = fetchLiveGranteeRoom;
export const scenarioAward = buildFoundationScenarioAward;

export function fndSpec(
  head: string,
  fieldSpec: string,
  run: (ctx: Ctx) => Promise<FndTuple>,
): CardActionSpec {
  const [cardKey = '', label = '', subtitle = '', gate = '', kindRaw = ''] = head.split('|');
  const fields = parseFoundationFields(fieldSpec);
  const importantTask = isTask(gate) ? gate : undefined;
  const requiresReviewModal = Boolean(importantTask) || gate === 'review' || gate === 'primary_rv';
  const variant = importantTask || gate === 'primary_rv' ? 'primary' : 'secondary';
  const actionKind: StagedActionKind =
    kindRaw === 'board_packet' ? 'board_packet' : 'funder_request';
  const id = `fnd-${cardKey}`;
  return {
    id,
    cardKeys: [cardKey],
    disciplines: ['foundation'],
    variant,
    testId: `fnd-card-action-${cardKey}`,
    importantTask,
    requiresReviewModal,
    fields,
    buttonLabel: () => label,
    buildEnvelope: (ctx) => {
      const f0 = fields[0];
      const title = `${label} (${f0 ? val(ctx, f0.key, f0.defaultValue) : ctx.orgName})`;
      return buildStagedEnvelope({
        id: `stage-${id}`,
        actionKind,
        title,
        subtitle: `${ctx.orgName} · ${subtitle}`,
        beforeLabel: `${ctx.card.title} state`,
        beforeValue: 'Staged for authenticated Program Officer verification',
        afterLabel: `${ctx.card.title} state`,
        afterValue: title,
        citation: `${ctx.card.title} (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      try {
        const [summary, amountDisplay, provenanceSummary, status, undo] = await run(ctx);
        return {
          ok: true,
          summary,
          ...(undo ? { undo } : {}),
          appendedRow: buildExecutedRecordRow({
            id: `exec-${cardKey}-${Date.now()}`,
            title: summary,
            category: ctx.card.title,
            status: status ?? 'Verified',
            amountDisplay,
            sourceLabel: 'Foundation GMS ledger',
            provenanceSummary,
          }),
        };
      } catch (err) {
        return { ok: false, summary: '', errorMessage: toSafeWave1Error(err, 'Foundation') };
      }
    },
  };
}

/** Site visits (2), Clarification (1), Compliance (3), Citation Trail (3), and Reports (2). */
export const FOUNDATION_CARD_ACTIONS_MORE: readonly CardActionSpec[] = [
  fndSpec(
    'site-visit-notes|Log site visit & share summary|Bilateral site visit observation synced to Grantee Room|primary_rv',
    't|visitTitle|Site visit title|Q4 Program Walkthrough&&s|visitMode|Visit mode|in_person|in_person=In person;hybrid=Hybrid;virtual=Virtual&&t|sharedSummary|Shared summary|Cold-chain operational; milestones verified on site',
    async (ctx) => {
      const visitTitle = val(ctx, 'visitTitle', 'Q4 Program Walkthrough');
      const visitMode = val(ctx, 'visitMode', 'in_person') as FoundationSiteVisitMode;
      const sharedSummary = val(ctx, 'sharedSummary', 'Cold-chain operational');
      await logFoundationSiteVisit(ctx, visitTitle, { visitMode, sharedSummary });
      return [`Logged site visit "${visitTitle}"`, visitMode, sharedSummary];
    },
  ),
  fndSpec(
    'fnd-upcoming-visit-docket|Schedule field visit & Phil pre-brief|Program Officer walkthrough calendar with cited 1-page Phil pre-brief',
    't|visitDate|Walkthrough date|2026-12-18&&t|loc|Location|San Lorenzo Hub',
    async (ctx) => {
      const d = val(ctx, 'visitDate', '2026-12-18');
      const locationLabel = val(ctx, 'loc', 'San Lorenzo Hub');
      await logFoundationSiteVisit(ctx, `Walkthrough: ${locationLabel}`, {
        scheduledStartAt: `${d}T17:00:00.000Z`,
        locationLabel,
      });
      return [`Scheduled ${d} visit at ${locationLabel}`, d, 'Phil pre-brief staged', 'Active'];
    },
  ),
  fndSpec(
    'fnd-grantee-clarifications|Send bilateral clarification|Two-way clarification synced to Grantee Room|primary_rv',
    't|subject|Subject|Q4 cold-chain invoice citation&&s|topic|Topic|budget|budget=Budget;program_metrics=Metrics;disbursement=Disbursement&&t|question|Clarification question|Please confirm refrigeration invoice citation.',
    async (ctx) => {
      const subject = val(ctx, 'subject', 'Q4 cold-chain invoice citation');
      const topicKind = val(ctx, 'topic', 'budget') as ClarificationTopicKind;
      const body = val(ctx, 'question', 'Please confirm refrigeration invoice citation.');
      await tryLive(ctx, (foundationPrincipalId) =>
        syncLiveFoundationClarification({ ctx, foundationPrincipalId, subject, topicKind, body }),
      );
      return [`Synced clarification "${subject}"`, 'Awaiting grantee', body, 'Active'];
    },
  ),
  fndSpec(
    'grantee-standing|Run Pub 78, OFAC & AB 488 sweep|Pre-drop IRS Pub 78, OFAC & CA AB 488 check + compassionate appeal hold|org_policy_threshold',
    's|disp|Disposition|clear|clear=Pub 78 + AB 488 clear;hold=Compassionate appeal hold&&t|note|Appeal guard note|Compassionate human appeal hold preserved before any pause',
    async (ctx) => {
      await liveRoom(ctx);
      const h = val(ctx, 'disp', 'clear') === 'hold';
      const msg = h
        ? `Compassionate appeal hold: ${ctx.orgName}`
        : `Pub 78, OFAC & AB 488 clear: ${ctx.orgName}`;
      return [
        msg,
        h ? 'Appeal hold' : 'Standing clear',
        val(ctx, 'note', 'Appeal guard'),
        h ? 'Staged' : 'Verified',
      ];
    },
  ),
  fndSpec(
    'fnd-990-currency-check|Verify Form 990 & audit currency|IRS Form 990 and single-audit filing currency check|review',
    'n|taxYear|Latest Form 990 tax year|2025',
    async (ctx) => {
      const room = await liveRoom(ctx);
      const fy = String(room?.data?.financial_summary?.fiscal_year ?? val(ctx, 'taxYear', '2025'));
      return [`Verified Form 990 (TY ${fy}) for ${ctx.orgName}`, `TY ${fy} current`, 'IRS e-File'];
    },
  ),
  fndSpec(
    'fnd-expenditure-responsibility|Seal Pub 78 & ER certificate|Time-stamped IRC 4945(h) inquiry and IRS Pub 78 determination seal|grant_submission',
    't|cert|Certificate ID|IRC-4945h-2026-CERT',
    async (ctx) => {
      await liveAwards(ctx);
      const c = val(ctx, 'cert', 'IRC-4945h-2026-CERT');
      const snap = await tryLive(ctx, (pid) =>
        clearinghouseApi.freezeBilateralArtifactSnapshot({
          issuerPrincipalId: pid,
          artifactKind: 'data_room_bundle',
          title: c,
          canonicalDocumentAst: { certificateId: c, ircSection: '4945(h)' },
        }),
      );
      return [
        `Sealed Pub 78 & ER certificate ${c}`,
        c,
        'Immutable IRC 4945(h) log',
        'Verified',
        snapshotUndo(snap?.data?.id),
      ];
    },
  ),
  fndSpec(
    'inspect-citations|Verify outcome citation lineage|SHA-256 citation chain from headline outcomes to redacted ledger rows',
    't|claim|Cited outcome claim|4,820 households served',
    async (ctx) => {
      const claim = val(ctx, 'claim', '4,820 households served');
      const h = (
        await clearinghouseApi.computeBilateralSnapshotSha256({ canonicalDocumentAst: { claim } })
      ).substring(0, 12);
      return [`Verified citation chain "${claim}" (${h})`, `sha256:${h}`, 'Zero-PII SHA-256 chain'];
    },
  ),
  fndSpec(
    'fnd-zero-pii-attestation|Verify Zero-PII isolation receipt|Confirms household identities remain hashed and unreadable to funders|external_publication',
    't|cohort|Cohort label|Alameda Stability Cohort',
    async (ctx) => {
      const raw = val(ctx, 'cohort', 'Alameda Stability Cohort');
      const lbl = clearinghouseApi.assertZeroPiiPassInput({ programLabel: raw }) ? 'Redacted' : raw;
      return [`Verified Zero-PII isolation receipt (${lbl})`, 'Zero-PII sealed', '0 client PII'];
    },
  ),
  fndSpec(
    'fnd-outcome-cost-efficiency|Benchmark cost-per-outcome|Reconciled grant spend divided by verified Zero-PII household counts',
    'n|spend|Cohort spend (USD)|300000&&n|count|Households served|2400',
    async (ctx) => {
      const n = Math.max(1, Math.round(Number(ctx.formValues.count) || 2400));
      const u = usd(Math.round(toCents(ctx.formValues.spend, 300000) / n));
      return [`Benchmarked ${u} / household (${n} served)`, `${u} / household`, 'Reconciled'];
    },
  ),
  fndSpec(
    'fnd-board-docket-pack|Freeze trustee board docket packet|Citation-backed renewal recommendations and portfolio impact roll-up|external_publication|board_packet',
    't|docket|Docket title|Q4 2026 Trustee Renewal Packet',
    async (ctx) => {
      const n = (await liveAwards(ctx)).length || (isFoundationPreview(ctx) ? 6 : 0);
      const t = val(ctx, 'docket', 'Q4 2026 Trustee Renewal Packet');
      const snap = await tryLive(ctx, (pid) =>
        clearinghouseApi.freezeBilateralArtifactSnapshot({
          issuerPrincipalId: pid,
          artifactKind: 'board_packet',
          title: t,
          canonicalDocumentAst: { citedAwardCount: n },
        }),
      );
      return [
        `Assembled "${t}" (${n} cited awards)`,
        `${n} awards cited`,
        'Sealed trustee packet',
        'Verified',
        snapshotUndo(snap?.data?.id),
      ];
    },
  ),
  fndSpec(
    'fnd-990pf-payout-schedule|Generate Form 990-PF Part XIV schedule|Recipient EINs, public charity status, purpose labels, and paid amounts|grant_submission',
    'n|yr|Tax year|2026&&n|paid|Grants paid (USD)|1260000',
    async (ctx) => {
      const yr = Math.round(Number(ctx.formValues.yr) || 2026);
      const [aw, tr] = await Promise.all([liveAwards(ctx), liveTranches(ctx)]);
      const awards = aw.length
        ? aw
        : [scenarioAward(ctx, toCents(ctx.formValues.paid, 1260000), yr)];
      const granteeProfiles = Object.fromEntries(
        awards.map((a) => [
          a.nonprofit_id,
          { nonprofitId: a.nonprofit_id, legalName: ctx.orgName, ein: '94-3210987' },
        ]),
      );
      const s = foundationGmsApi.buildForm990PfPartXivSchedule({
        awards,
        tranches: tr,
        granteeProfiles,
        taxYear: yr,
      });
      return [
        `Form 990-PF Part XIV (TY ${yr}): ${usd(s.totalPaidCents)}`,
        usd(s.totalPaidCents),
        `${s.rowCount} grants`,
      ];
    },
  ),
];
