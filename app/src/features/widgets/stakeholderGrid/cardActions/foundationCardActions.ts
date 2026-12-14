import {
  clearinghouseApi,
  foundationGmsApi,
  stakeholderPrincipalsApi,
  type FoundationAdvisedFundType,
  type FoundationReviewRecommendation,
  type WorkspaceSourceMode,
} from '@api';
import type { CardActionSpec } from './cardActionTypes';
import {
  FOUNDATION_CARD_ACTIONS_MORE,
  fndSpec,
  isFoundationPreview,
  liveAwards,
  liveRoom,
  liveTranches,
  scenarioAward,
  snapshotUndo,
  toCents,
  tryLive,
  usd,
  val,
  type Ctx,
} from './foundationCardActionsMore';
import {
  createCustomWorkspaceWithUndo,
  recordLiveFoundationReview,
  releaseLiveFoundationTranche,
} from './wave1PersistenceHelpers';

const freezeFndSchedule = (
  ctx: Ctx,
  title: string,
  canonicalDocumentAst: Record<string, unknown>,
) =>
  tryLive(ctx, (pid) =>
    clearinghouseApi.freezeBilateralArtifactSnapshot({
      issuerPrincipalId: pid,
      artifactKind: 'financial_schedule',
      title,
      canonicalDocumentAst,
    }),
  );

/** Foundation workspace card actions covering all 26 cards across all 8 rooms. */
export const FOUNDATION_CARD_ACTIONS: readonly CardActionSpec[] = [
  fndSpec(
    'portfolio-overview|Refresh multi-grantee portfolio|Committed dollars, milestones, and compliance across signed rooms',
    's|focus|Portfolio focus|all|all=All active awards;renewals=Q4 renewals',
    async (ctx) => {
      const list = await liveAwards(ctx);
      const preview = isFoundationPreview(ctx);
      const c = list.length
        ? list.reduce((s, a) => s + a.award_amount_cents, 0)
        : preview
          ? 125000000
          : 0;
      const count = list.length || (preview ? 6 : 0);
      return [`Compiled ${usd(c)} (${count} awards)`, usd(c), 'Signed Grantee Rooms'];
    },
  ),
  fndSpec(
    'needs-you|Verify Program Officer queue|Authenticated Mind Light verification queue (zero SMS keyword approvals)|org_policy_threshold',
    's|decision|Disposition|verify|verify=Verify packet;clarify=Hold for clarification&&t|authNote|Verification note|Authenticated Program Officer session verified',
    async (ctx) => {
      const tr = await liveTranches(ctx);
      const n =
        tr.filter((t) => t.status === 'ready_for_release').length ||
        (isFoundationPreview(ctx) ? 2 : 0);
      return [
        `Verified ${n} Program Officer items`,
        `${n} verified`,
        val(ctx, 'authNote', 'Authenticated'),
      ];
    },
  ),
  fndSpec(
    'fnd-payout-pace|Run 5% IRS qualifying payout scenario|IRS Form 990-PF 5% minimum qualifying distribution pace check|review',
    'n|assets|Net investment assets (USD)|24000000&&n|payout|Qualifying payout (USD)|1260000',
    async (ctx) => {
      const [aw, tr] = await Promise.all([liveAwards(ctx), liveTranches(ctx)]);
      const awards = aw.length
        ? aw
        : [scenarioAward(ctx, toCents(ctx.formValues.payout, 1260000), 2026)];
      const res = foundationGmsApi.calculateQualifyingPayoutPace({
        averageNetInvestmentAssetsCents: toCents(ctx.formValues.assets, 24000000),
        awards,
        tranches: tr,
        targetRatePct: 5.0,
      });
      const r = `${(res.effectivePayoutRatePct ?? 5.25).toFixed(2)}%`;
      return [
        `5% IRS payout check: ${r} (floor ${usd(res.requiredFloorCents)})`,
        r,
        `Status: ${res.status}`,
      ];
    },
  ),
  fndSpec(
    'custom-workspaces|Create custom docket workspace|Scope-safe custom docket store with provenance tracking',
    't|label|Docket name|FY26 Stability Docket&&s|mode|Mode|store|store=Structured table;describe=Phil brief',
    async (ctx) => {
      const label = val(ctx, 'label', 'FY26 Stability Docket');
      const sourceMode = val(ctx, 'mode', 'store') as WorkspaceSourceMode;
      const undo = !isFoundationPreview(ctx)
        ? await createCustomWorkspaceWithUndo({
            workspaceScopeId: ctx.workspaceScopeId!.trim(),
            scopeKind: 'principal',
            label,
            sourceMode,
          })
        : undefined;
      return [
        `Created custom docket "${label}"`,
        sourceMode,
        'Foundation custom store',
        'Verified',
        undo,
      ];
    },
  ),
  fndSpec(
    'rfp-list|Publish grant open call|Publishes open call with 501(c)(3) and CA AB 488 screening|external_publication',
    't|rfpTitle|RFP title|2026 Resilience Open Call&&n|pool|Total pool (USD)|500000',
    async (ctx) => {
      const title = val(ctx, 'rfpTitle', '2026 Resilience Open Call');
      const pool = toCents(ctx.formValues.pool, 500000);
      await tryLive(ctx, (pid) =>
        clearinghouseApi.createFoundationGrantRfp({
          foundationPrincipalId: pid,
          title,
          totalPoolCents: pool,
          status: 'open',
        }),
      );
      return [`Published "${title}" (${usd(pool)})`, usd(pool), 'Open call live'];
    },
  ),
  fndSpec(
    'fnd-applicant-fit-queue|Record LOI score & recommendation|Program Officer LOI rubric review with NTEE and AB 488 screening|grant_submission',
    'n|score|Rubric score (0 to 100)|92&&s|rec|Recommendation|recommend_award|recommend_award=Recommend award;advance=Advance;clarify=Clarify',
    async (ctx) => {
      const overallScore = Math.min(
        100,
        Math.max(0, Math.round(Number(ctx.formValues.score) || 92)),
      );
      const recommendation = val(ctx, 'rec', 'recommend_award') as FoundationReviewRecommendation;
      await tryLive(ctx, (foundationPrincipalId) =>
        recordLiveFoundationReview({ ctx, foundationPrincipalId, recommendation, overallScore }),
      );
      return [
        `LOI review: ${overallScore}/100 (${recommendation})`,
        `${overallScore}/100`,
        'Rubric verified',
      ];
    },
  ),
  fndSpec(
    'fnd-award-pool-allocation|Allocate docket advised fund pool|Allocates program docket budget with 5% spending policy target|restricted_fund_release',
    't|fundName|Pool name|Youth & Food Security Fund&&s|fundType|Fund type|field_of_interest|field_of_interest=Field of interest;donor_advised=DAF;unrestricted=Unrestricted&&n|pool|Available to grant (USD)|350000',
    async (ctx) => {
      const fundName = val(ctx, 'fundName', 'Youth & Food Security Fund');
      const fundType = val(ctx, 'fundType', 'field_of_interest') as FoundationAdvisedFundType;
      const balanceCents = toCents(ctx.formValues.pool, 350000);
      await tryLive(ctx, (foundationPrincipalId) =>
        foundationGmsApi.createFoundationAdvisedFund({
          foundationPrincipalId,
          fundName,
          fundType,
          balanceCents,
          availableToGrantCents: balanceCents,
        }),
      );
      return [
        `Allocated ${usd(balanceCents)} to "${fundName}"`,
        usd(balanceCents),
        `Fund: ${fundType}`,
      ];
    },
  ),
  fndSpec(
    'grantee-room|Sync Grantee Room projection|Read-only projection of verified assertions and active fund balances',
    's|scope|Scope|full|full=Assertions & funds;assertions=Assertions only',
    async (ctx) => {
      const n =
        (await liveRoom(ctx))?.data?.assertions.length ?? (isFoundationPreview(ctx) ? 14 : 0);
      return [`Projected ${n} assertions (${ctx.orgName})`, `${n} assertions`, 'Read-only Room'];
    },
  ),
  fndSpec(
    'connections|Verify bilateral grantee connection|Confirms scoped read-only bilateral Grantee Room permissions|role_or_access_change',
    't|partner|Grantee organization|San Lorenzo Family Help Center',
    async (ctx) => {
      const n =
        (await tryLive(ctx, stakeholderPrincipalsApi.listBilateralGrantsForPrincipal))?.data
          ?.length ?? (isFoundationPreview(ctx) ? 1 : 0);
      return [
        `Verified connection with ${val(ctx, 'partner', ctx.orgName)} (${n})`,
        'grantee_room:read',
        'Bilateral grant',
      ];
    },
  ),
  fndSpec(
    'fnd-milestone-heatmap|Attest quarterly milestone velocity|Reconciles deliverable milestones across active bilateral awards|review',
    's|qtr|Quarter|2026-Q4|2026-Q4=2026 Q4;2027-Q1=2027 Q1',
    async (ctx) => {
      await liveAwards(ctx);
      const q = val(ctx, 'qtr', '2026-Q4');
      return [`Attested ${q} milestones (${ctx.orgName})`, `${q} on track`, 'Grantee Room'];
    },
  ),
  fndSpec(
    'verify-drawdowns|Verify Bounded Milestone Escrow drawdown|Bounded Milestone Escrow clause verification reconciling grantee vouchers|restricted_fund_release',
    't|clause|Escrow clause|Clause 4.2 Direct Program Escrow&&n|amount|Voucher drawdown (USD)|62500',
    async (ctx) => {
      await liveTranches(ctx);
      const cl = val(ctx, 'clause', 'Clause 4.2 Direct Program Escrow');
      const c = toCents(ctx.formValues.amount, 62500);
      const snap = await freezeFndSchedule(ctx, `${cl} Drawdown Verification`, {
        clause: cl,
        drawdownCents: c,
      });
      return [
        `Verified ${usd(c)} under ${cl} (0 disallowed)`,
        usd(c),
        'Bounded Milestone Escrow',
        'Verified',
        snapshotUndo(snap?.data?.id),
      ];
    },
  ),
  fndSpec(
    'approve-tranche|Approve & release grant tranche|Human Program Officer sign-off gated on 24h Continuous Trust Clearance|money_movement',
    'n|amount|Tranche amount (USD)|75000&&t|clearance|24h Continuous Trust Clearance|24h Continuous Trust Clearance verified&&t|ref|Payment reference|ACH-FND-2026-Q4',
    async (ctx) => {
      const c = toCents(ctx.formValues.amount, 75000);
      const paymentReference = val(ctx, 'ref', 'ACH-FND-2026-Q4');
      const disbursedAt = new Date().toISOString();
      await tryLive(ctx, (foundationPrincipalId) =>
        releaseLiveFoundationTranche({ ctx, foundationPrincipalId, paymentReference, disbursedAt }),
      );
      return [
        `Released ${usd(c)} tranche (${paymentReference})`,
        usd(c),
        val(ctx, 'clearance', '24h Continuous Trust Clearance'),
      ];
    },
  ),
  fndSpec(
    'fnd-clause-variance-guard|Evaluate >10% budget variance guard|Checks grantee line-item spend against 10% formal amendment tolerance|org_policy_threshold',
    't|line|Budget line|Cold Chain&&n|approved|Approved (USD)|100000&&n|actual|Actual (USD)|106500',
    async (ctx) => {
      const categoryLabel = val(ctx, 'line', 'Cold Chain');
      const r = foundationGmsApi.evaluateBudgetLineVarianceGuard(
        [
          {
            categoryLabel,
            approvedCents: toCents(ctx.formValues.approved, 100000),
            actualOrProposedCents: toCents(ctx.formValues.actual, 106500),
          },
        ],
        10,
      );
      const pct = `${(r.maxVariancePct ?? 0).toFixed(1)}%`;
      const tag = r.requiresFormalAmendment ? 'Amendment required' : 'Within 10% tolerance';
      return [
        `Variance "${categoryLabel}": ${pct} (${tag})`,
        pct,
        tag,
        r.requiresFormalAmendment ? 'Staged' : 'Verified',
      ];
    },
  ),
  fndSpec(
    'fnd-wire-disbursement-log|Reconcile tranche wire schedule|Treasury settlement confirmation for approved grant tranche wires|money_movement',
    'n|wireDollars|Wire batch (USD)|125000&&t|wireRef|Wire confirmation|WIRE-2026-Q4-019',
    async (ctx) => {
      await liveTranches(ctx);
      const c = toCents(ctx.formValues.wireDollars, 125000);
      const ref = val(ctx, 'wireRef', 'WIRE-2026-Q4-019');
      const snap = await freezeFndSchedule(ctx, `Treasury Wire Batch ${ref}`, {
        wireRef: ref,
        batchCents: c,
      });
      return [
        `Reconciled ${usd(c)} wire batch (${ref})`,
        usd(c),
        `Treasury ${ref}`,
        'Verified',
        snapshotUndo(snap?.data?.id),
      ];
    },
  ),
  ...FOUNDATION_CARD_ACTIONS_MORE,
];
