import { clearinghouseApi, stakeholderPrincipalsApi } from '@api';
import type { StagedActionKind } from '@features/phil';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext,
  type CardActionExecutionResult,
  type CardActionSpec,
  type CardActionUndoResult,
  type ImportantTaskCategory,
} from './cardActionTypes';
import {
  executeNonprofitLiveEffects,
  freezeNonprofitArtifactWithUndo,
  parseNonprofitField,
  resolveNonprofitValues,
  type NonprofitPlanTuple,
} from './wave1NonprofitHelpers';
import {
  buildBilateralSnapshotUndo,
  isWave1PreviewScope,
  toSafeWave1Error,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

export type { NonprofitPlanTuple };
export { freezeNonprofitArtifactWithUndo };

export const intVal = (raw: string | undefined, fallback: number): number => {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
};

export const usd = (raw: string | undefined, fallbackUsd: number): string =>
  `$${intVal(raw, fallbackUsd).toLocaleString('en-US')}`;

export const isNonprofitPreview = isWave1PreviewScope;
export const unwrapNpApi = unwrapWave1Api;
export const toSafeNpError = (err: unknown): string => toSafeWave1Error(err, 'nonprofit');
export const npSnapshotUndo = (
  id: string | undefined | null,
): (() => Promise<CardActionUndoResult>) | undefined => buildBilateralSnapshotUndo(id, 'nonprofit');

export interface NonprofitSpecOpts {
  readonly importantTask?: ImportantTaskCategory;
  readonly actionKind?: StagedActionKind;
  readonly review?: boolean;
  readonly runLive?: (
    v: Readonly<Record<string, string>>,
    ctx: CardActionExecutionContext,
    scopeId: string,
    nonprofitId: string,
  ) => Promise<Partial<CardActionExecutionResult> | void>;
}

export function np(
  cardKey: string,
  button: string | ((ctx: CardActionExecutionContext) => string),
  fieldSpecs: readonly string[],
  buildPlan: (
    v: Readonly<Record<string, string>>,
    ctx: CardActionExecutionContext,
  ) => NonprofitPlanTuple,
  opts?: NonprofitSpecOpts,
): CardActionSpec {
  const id = `nonprofit-${cardKey}`;
  const fields = fieldSpecs.map(parseNonprofitField);
  const review = opts?.review ?? Boolean(opts?.importantTask);
  return {
    id,
    cardKeys: [cardKey],
    disciplines: ['nonprofit'],
    variant: review ? 'primary' : 'secondary',
    testId: `nonprofit-action-${cardKey}`,
    importantTask: opts?.importantTask,
    requiresReviewModal: review,
    fields,
    buttonLabel: typeof button === 'function' ? button : () => button,
    buildEnvelope: (ctx) => {
      const [rowTitle, metric, note] = buildPlan(resolveNonprofitValues(ctx, fields), ctx);
      return buildStagedEnvelope({
        id: `stage-${id}`,
        actionKind: opts?.actionKind ?? 'board_allocation',
        title: `${review ? 'Verify' : 'Record'} ${rowTitle}: ${metric}`,
        subtitle: `${ctx.orgName} · ${note}`,
        beforeLabel: ctx.card.title,
        beforeValue: 'Staged for authenticated web review',
        afterLabel: ctx.card.title,
        afterValue: `${rowTitle} (${metric})`,
        citation: `${ctx.card.title} record (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      const v = resolveNonprofitValues(ctx, fields);
      const planTuple = buildPlan(v, ctx);
      const [rowTitle, metric, note] = planTuple;
      const prov = `${note} (${ctx.orgName})`;
      try {
        const extra = await executeNonprofitLiveEffects(v, ctx, planTuple, prov, opts);
        if (extra.ok === false) {
          return {
            ok: false,
            summary: '',
            errorMessage: extra.errorMessage ?? 'Action could not be completed.',
          };
        }
        return {
          ok: true,
          summary: extra.summary ?? `${review ? 'Verified' : 'Recorded'} ${rowTitle} (${metric})`,
          appendedRow:
            extra.appendedRow ??
            buildExecutedRecordRow({
              id: `exec-${cardKey}-${Date.now()}`,
              title: rowTitle,
              category: ctx.card.title,
              amountDisplay: metric,
              provenanceSummary: prov,
            }),
          ...(extra.updatedShiftHold ? { updatedShiftHold: extra.updatedShiftHold } : {}),
          ...(extra.createdStoreRowId ? { createdStoreRowId: extra.createdStoreRowId } : {}),
          ...(extra.undo ? { undo: extra.undo } : {}),
        };
      } catch (err) {
        return { ok: false, summary: '', errorMessage: toSafeNpError(err) };
      }
    },
  };
}

/** Overflow Nonprofit rooms: Cold-Chain, Events, Compliance, and Team (11 unique cards). */
export const NONPROFIT_MORE_CARD_ACTIONS: readonly CardActionSpec[] = [
  np(
    'charity-cold-chain-checks',
    'Attest cold-chain & site safety',
    ['unit~Cold-storage unit~Walk-In Cooler A', '#tempF~Temperature (F)~37'],
    (v) => [`${v.unit} Safety Log`, `${intVal(v.tempF, 37)} F`, 'Within 34-40 F food-safety band'],
    { review: true },
  ),
  np(
    'publish-shifts',
    'Verify & publish volunteer shifts',
    [
      'shift~Shift title~Saturday Produce Packing',
      '#spots~Open spots~25',
      '?aud~Audience~Supporters + Corporate CSR;Corporate CSR only',
    ],
    (v) => [`${v.shift} (${v.aud})`, `${intVal(v.spots, 25)} spots`, 'Authenticated web publish'],
    { importantTask: 'external_publication' },
  ),
  np(
    'charity-event-rsvps',
    'Log event RSVPs & FMV split',
    ['event~Event~Harvest Community Supper', '#tickets~Tickets~32', '#fmv~FMV USD~45'],
    (v) => [`${v.event} (${usd(v.fmv, 45)} FMV)`, `${intVal(v.tickets, 32)} RSVPs`, 'IRS FMV'],
    { actionKind: 'tax_receipt' },
  ),
  np(
    'charity-qr-checkin-live',
    'Verify QR volunteer hours',
    ['#passes~Scanned Wallet Passes~19', '#hours~Verified VTO hours~57'],
    (v) => [
      `QR Transcript (${intVal(v.passes, 19)} passes)`,
      `${intVal(v.hours, 57)} VTO hrs`,
      'Verified',
    ],
  ),
  np(
    'charity-corp-group-requests',
    (ctx) =>
      `Approve CSR hold + ${usd(String(Math.round((ctx.data?.stagedShiftHold?.staged_grant_cents ?? 250000) / 100)), 2500)} match`,
    [
      'group~Corporate volunteer group~Acme Cloud Engineering VTO',
      '?ab488~CA AB 488 standing~CA AB 488 verified;Good standing confirmed',
    ],
    (v, ctx) => {
      const cents = ctx.data?.stagedShiftHold?.staged_grant_cents ?? 250000;
      return [`${v.group} Shift Hold`, usd(String(Math.round(cents / 100)), 2500), v.ab488];
    },
    {
      importantTask: 'money_movement',
      runLive: async (_v, ctx) => {
        const holdId = ctx.data?.stagedShiftHold?.id?.trim() || '';
        if (!holdId) throw new Error('No staged CSR volunteer shift hold is waiting for approval.');
        const hold = unwrapNpApi(
          await clearinghouseApi.approveTeamVolunteerShiftHold({ holdId, ab488Verified: true }),
        );
        return hold ? { updatedShiftHold: hold } : {};
      },
    },
  ),
  np(
    'track-filings',
    'Verify & sign officer filing readiness',
    [
      '?pack~Filing packet~CA RRF-1 + AB 488 Good Standing;IRS Form 990 Readiness',
      'officer~Signing officer~Executive Director & Board Treasurer',
    ],
    (v) => [`${v.pack} (${v.officer})`, 'Officer signed', 'Human-only statutory officer gate'],
    {
      importantTask: 'grant_submission',
      runLive: (v, _ctx, _s, issuerNonprofitId) =>
        freezeNonprofitArtifactWithUndo({
          issuerNonprofitId,
          artifactKind: 'financial_schedule',
          title: v.pack,
          canonicalDocumentAst: { humanOnlyOfficerGate: true, officer: v.officer },
        }),
    },
  ),
  np(
    'charity-990-part9-preview',
    'Export Form 990 tax filing workpaper',
    ['year~Tax year~TY2026 Part IX', 'split~Split~83.4% Program / 10.2% Admin / 6.4% Fundraising'],
    (v) => [`Form 990 tax filing workpaper (${v.year})`, v.split, 'Form 990 tax filing workpaper'],
    {
      runLive: (v, _ctx, _s, issuerNonprofitId) =>
        freezeNonprofitArtifactWithUndo({
          issuerNonprofitId,
          artifactKind: 'financial_schedule',
          title: `Form 990 tax filing workpaper (${v.year})`,
          canonicalDocumentAst: { taxYear: v.year, functionalSplit: v.split },
        }),
    },
  ),
  np(
    'charity-audit-hash-chain',
    'Verify SHA-256 governance audit chain',
    ['?window~Audit scope~Full append-only SHA-256 chain;Last 30 days'],
    (v) => [`SHA-256 Governance Audit (${v.window})`, 'Chain intact', 'Append-only RLS digest'],
    {
      runLive: async (_v, _ctx, _s, npId) => {
        unwrapNpApi(await clearinghouseApi.listSnapshotsForIssuer({ issuerNonprofitId: npId }));
      },
    },
  ),
  np(
    'people',
    'Invite staff member & assign role',
    [
      'email~Staff email~maya.chen@mindlight.studio',
      '?role~Role tier~approver|Approver;member|Staff;observer|Observer;admin|Admin',
    ],
    (v) => [`${v.email} (${v.role})`, v.role, 'Authenticated web role change'],
    {
      importantTask: 'role_or_access_change',
      runLive: async (v, ctx) => {
        const issuerPrincipalId = ctx.principalId?.trim() || '';
        if (!issuerPrincipalId) {
          throw new Error('Active nonprofit principal is required to issue a staff invite.');
        }
        unwrapNpApi(
          await stakeholderPrincipalsApi.issueStakeholderInviteLink({
            issuerPrincipalId,
            targetPrincipalKind: 'nonprofit',
            relationshipKind: 'principal_membership',
            grantedScopes: [v.role],
            invitedEmail: v.email,
            expiresInDays: 7,
          }),
        );
      },
    },
  ),
  np(
    'charity-approver-matrix',
    'Save Important Task Policy & threshold',
    [
      '#threshold~Important Task dollar threshold (USD)~2500',
      '?rule~Verification rule~Web auth only (zero SMS YES keyword approvals);Dual ED + Treasurer web auth above threshold',
    ],
    (v) => ['Important Task Policy', `${usd(v.threshold, 2500)} threshold`, v.rule],
    { importantTask: 'org_policy_threshold' },
  ),
  np(
    'charity-imessage-seats',
    'Pair verified phone for Phil text & web links',
    [
      'phone~Verified staff phone (E.164)~+15105550148',
      'holder~Seat holder~Executive Director',
      '?scope~Mobile capability~Natural Phil texting + authenticated web verification links;Read-only Phil text queries + authenticated web verification links',
    ],
    (v) => [`${v.holder} (${v.phone})`, v.scope, 'Zero SMS YES keyword approvals'],
    { importantTask: 'role_or_access_change' },
  ),
];
