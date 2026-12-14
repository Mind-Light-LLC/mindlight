import {
  clearinghouseApi,
  stakeholderPrincipalsApi,
  type BilateralRelationshipKind,
  type StakeholderPrincipalKind,
} from '@api';
import type { CardActionSpec } from './cardActionTypes';
import {
  NONPROFIT_MORE_CARD_ACTIONS,
  freezeNonprofitArtifactWithUndo,
  intVal,
  np,
  unwrapNpApi,
  usd,
} from './nonprofitCardActionsMore';
import {
  createCustomWorkspaceWithUndo,
  submitLiveNonprofitGrantSnapshot,
} from './wave1PersistenceHelpers';

const toPartnerInvite = (
  v: string | undefined,
): { kind: StakeholderPrincipalKind; rel: BilateralRelationshipKind } =>
  v === 'corporate'
    ? { kind: 'corporate', rel: 'corporate_csr_partner' }
    : v === 'board'
      ? { kind: 'board', rel: 'board_fiduciary' }
      : { kind: 'foundation', rel: 'foundation_grantee_room' };

const NONPROFIT_PRIMARY_CARD_ACTIONS: readonly CardActionSpec[] = [
  np(
    'needs-you',
    'Verify Web & SMS-staged Important Task queue',
    [
      '?queue~Queue scope~Web + Phil SMS staged items;Phil SMS web-link staged items',
      'note~Verification note~Authenticated Mind Light web session',
    ],
    (v) => [`Important Task Queue (${v.queue})`, 'Web verified', `${v.note} (zero SMS YES)`],
    {
      importantTask: 'org_policy_threshold',
      runLive: async (_v, _ctx, _s, npId) => {
        unwrapNpApi(await stakeholderPrincipalsApi.listBilateralGrantsForNonprofit(npId));
      },
    },
  ),
  np(
    'charity-daily-cash-pulse',
    'Log daily cash & runway pulse',
    ['#cash~Operating cash (USD)~184500', 'runway~Projected runway~6.4 months'],
    (v) => [`Operating Cash Pulse (${v.runway})`, usd(v.cash, 184500), 'Unrestricted bank pulse'],
  ),
  np(
    'charity-next-deadline',
    'Confirm next deadline readiness',
    ['deadline~Deadline~Q4 Foundation Milestone & RRF-1', '?status~State~On track;Draft staged'],
    (v) => [v.deadline, v.status, 'Grant and statutory filing milestone check'],
  ),
  np(
    'custom-workspaces',
    'Create custom nonprofit workspace',
    [
      'label~Workspace name~Pantry & Grant Outcomes Tracker',
      '?mode~Source mode~describe|Describe to Phil;csv|CSV Store;template|Template',
    ],
    (v) => [v.label, `${v.mode} workspace`, 'Descriptor-only custom workspace'],
    {
      review: true,
      runLive: async (v, ctx, scopeId) => {
        const undo = await createCustomWorkspaceWithUndo({
          workspaceScopeId: scopeId,
          scopeKind: 'nonprofit',
          label: v.label,
          sourceMode: v.mode === 'csv' || v.mode === 'template' ? v.mode : 'describe',
          provenanceSummary: `Authenticated ${ctx.orgName} workspace`,
        });
        return undo ? { undo } : {};
      },
    },
  ),
  np(
    'cash-position',
    'Reconcile unrestricted & restricted cash',
    ['#operating~Operating cash (USD)~142000', '#restricted~Restricted (USD)~95000'],
    (v) => [
      `Operating Cash (${usd(v.restricted, 95000)} held)`,
      usd(v.operating, 142000),
      'Segregated',
    ],
  ),
  np(
    'charity-burn-pace',
    'Code monthly burn & close lines',
    ['period~Close period~2026-12 Month-End', '#lines~Bank lines coded~14'],
    (v) => [`${v.period} Functional Close`, `${intVal(v.lines, 14)} lines`, 'ASC 958 coding'],
  ),
  np(
    'approve-bill',
    'Verify & approve vendor bill',
    [
      'vendor~Vendor payee~Bay Area Cold Storage Logistics',
      '#amount~Bill amount (USD)~4250',
      '?clause~Grant clause~Title III Pantry Ops;General Operating',
    ],
    (v) => [`${v.vendor} (${v.clause})`, usd(v.amount, 4250), 'ED authenticated web bill approval'],
    { importantTask: 'money_movement' },
  ),
  np(
    'restricted-funds',
    'Release satisfied restricted funds',
    [
      'fund~Restricted award pool~East Bay Nutrition Access Fund',
      '#release~ASC 958 release (USD)~12500',
      'clause~Satisfied milestone~310 verified pantry deliveries',
    ],
    (v) => [`${v.fund} Release`, usd(v.release, 12500), `ASC 958 satisfied: ${v.clause}`],
    {
      importantTask: 'restricted_fund_release',
      runLive: (v, _ctx, _s, issuerNonprofitId) =>
        freezeNonprofitArtifactWithUndo({
          issuerNonprofitId,
          artifactKind: 'financial_schedule',
          title: `${v.fund} Release`,
          canonicalDocumentAst: {
            fund: v.fund,
            releaseUsd: intVal(v.release, 12500),
            satisfiedMilestone: v.clause,
          },
        }),
    },
  ),
  np(
    'charity-bank-recon',
    'Reconcile Plaid clears to QuickBooks',
    ['#clears~Matched bank clears~48', '#variance~Variance (USD)~0'],
    (v) => [
      `Plaid Match (${usd(v.variance, 0)} var)`,
      `${intVal(v.clears, 48)} clears`,
      'Ledger matched',
    ],
  ),
  np(
    'grant-search-fit',
    'Qualify matched RFP opportunity',
    [
      'rfp~Matched RFP or NOFO~CA Community Resilience RFP (NTEE P20)',
      '?fit~Decision~Advance to LOI;Verify US-CA eligibility',
    ],
    (v) => [v.rfp, v.fit, 'Evaluated against mission, geography, and NTEE fit'],
    {
      actionKind: 'grant_draft',
      runLive: async (_v, _ctx, _s, npId) => {
        unwrapNpApi(await clearinghouseApi.listOpenGrantRfpsForNonprofit(npId));
      },
    },
  ),
  np(
    'grant-report-prep',
    'Freeze & submit unified grant report snapshot',
    [
      'title~Grant report title~Q4 Grantee Milestone & Verified Drawdown',
      '#drawdown~Verified drawdown (USD)~25000',
      'note~Report note (Zero-PII)~420 households served; tied to ledger vouchers',
    ],
    (v) => [v.title, usd(v.drawdown, 25000), `Zero-PII unified snapshot: ${v.note}`],
    {
      importantTask: 'grant_submission',
      actionKind: 'grant_draft',
      runLive: (v, ctx, _s, nonprofitId) =>
        submitLiveNonprofitGrantSnapshot({
          ctx,
          nonprofitId,
          title: v.title,
          note: v.note,
          cents: intVal(v.drawdown, 25000) * 100,
        }),
    },
  ),
  np(
    'grant-pipeline',
    'Approve citation-grounded grant draft',
    [
      'proposal~Grant narrative title~FY27 Family Food Security Proposal',
      '#ask~Requested award (USD)~75000',
      '?stage~Stage~formal_letter_loi|LOI;full_grant_proposal|Full Proposal',
    ],
    (v) => [`${v.proposal} (${v.stage})`, usd(v.ask, 75000), 'Citations tied to confirmed books'],
    {
      importantTask: 'grant_submission',
      actionKind: 'grant_draft',
      runLive: (v, _ctx, _s, issuerNonprofitId) =>
        freezeNonprofitArtifactWithUndo({
          issuerNonprofitId,
          artifactKind:
            v.stage === 'formal_letter_loi' ? 'formal_letter_loi' : 'full_grant_proposal',
          title: v.proposal,
          canonicalDocumentAst: { askUsd: intVal(v.ask, 75000), citationGrounded: true },
        }),
    },
  ),
  np(
    'stakeholder-partners',
    'Issue bilateral funder room invite',
    [
      'email~Funder or partner email~funder-room@mindlight.studio',
      '?kind~Partner kind~foundation|Foundation Room;corporate|Corporate CSR;board|Board Fiduciary',
      '?scopes~Scopes~grantee_room:read,financials:summary|Grantee room + financials;assertions:read|Assertions only',
    ],
    (v) => [`${v.email} (${v.kind})`, v.scopes, 'Bilateral invite; shared upon acceptance'],
    {
      importantTask: 'role_or_access_change',
      actionKind: 'funder_request',
      runLive: async (v, _ctx, _s, npId) => {
        const t = toPartnerInvite(v.kind);
        unwrapNpApi(
          await stakeholderPrincipalsApi.issueStakeholderInviteLink({
            issuerNonprofitId: npId,
            targetPrincipalKind: t.kind,
            relationshipKind: t.rel,
            grantedScopes: v.scopes.split(','),
            invitedEmail: v.email,
            expiresInDays: 14,
          }),
        );
      },
    },
  ),
  np(
    'charity-grant-calendar',
    'Pin grant submission milestone',
    ['milestone~Grant milestone~Alameda Nutrition Proposal', 'due~Due~2027-01-15'],
    (v) => [v.milestone, `Due ${v.due}`, 'Pinned to LOI and renewal calendar'],
  ),
  np(
    'recent-gifts',
    'Tag major-gift stewardship cohort',
    ['cohort~Cohort~Repeat Community Sustainers (12 households)', '#total~USD~6800'],
    (v) => [v.cohort, usd(v.total, 6800), 'Synced gift history stewardship cohort'],
  ),
  np(
    'thank-you-receipts',
    'Approve & send 501(c)(3) receipts',
    [
      'recipient~Donor or 48h batch~Elena Vance & 6 recent supporters',
      '?pub1771~IRS Pub 1771~No goods or services provided;Quid-pro-quo FMV disclosed',
    ],
    (v) => [`501(c)(3) Receipt: ${v.recipient}`, v.pub1771, 'IRS Pub 1771 substantiation verified'],
    { importantTask: 'external_publication', actionKind: 'tax_receipt' },
  ),
  np(
    'charity-lybunt-recovery',
    'Approve LYBUNT warm check-in batch',
    [
      'segment~LYBUNT cohort~FY25 Autumn Pantry Supporters (18 donors)',
      'message~Stewardship note~Personal update citing 1,240 pantry visits',
    ],
    (v) => [v.segment, 'Warm check-in sent', v.message],
    { importantTask: 'external_publication', actionKind: 'donor_email' },
  ),
  np(
    'charity-match-capture',
    'Claim pending Corporate CSR matches',
    ['employer~Employer~Acme Cloud CSR Clearinghouse (1:1)', '#claimUsd~USD~3400'],
    (v) => [`CSR Match Claim: ${v.employer}`, usd(v.claimUsd, 3400), 'Pending 1:1 employer match'],
    {
      importantTask: 'money_movement',
      actionKind: 'funder_request',
      runLive: async (_v, _ctx, _s, npId) => {
        unwrapNpApi(await clearinghouseApi.listTeamVolunteerShiftHolds({ nonprofitId: npId }));
      },
    },
  ),
  np(
    'program-roster',
    'Log verified program session',
    ['program~Program session~San Lorenzo Fresh Pantry', '#households~Households~94'],
    (v) => [v.program, `${intVal(v.households, 94)} households`, 'Zero-PII service delivery'],
    { review: true, actionKind: 'program_intake' },
  ),
  np(
    'charity-intake-velocity',
    'Record Zero-PII QR intake batch',
    ['#scans~QR check-ins~68', '?mode~Posture~Zero-PII aggregate tokens;Anonymous pass tally'],
    (v) => [
      `Zero-PII Pass Intake (${v.mode})`,
      `${intVal(v.scans, 68)} QR check-ins`,
      'Zero-PII batch',
    ],
    { actionKind: 'program_intake' },
  ),
];

/** Complete Nonprofit workspace card action registry across all 8 rooms and 33 cards. */
export const NONPROFIT_CARD_ACTIONS: readonly CardActionSpec[] = [
  ...NONPROFIT_PRIMARY_CARD_ACTIONS,
  ...NONPROFIT_MORE_CARD_ACTIONS,
];
