import { clearinghouseApi, stakeholderWorkspacesApi, type StoreRowData } from '@api';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext,
  type CardActionExecutionResult,
  type CardActionFieldSpec,
  type CardActionSpec,
  type ImportantTaskCategory,
} from './cardActionTypes';
import type { StakeholderRecordStatus } from '../stakeholderRecordRows';
import {
  isWave1PreviewScope,
  requireWave1TargetNonprofit,
  toSafeWave1Error,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

const RAW_SSN_9_PATTERN = /\b\d{9}\b/;
const RAW_DOB_PATTERN =
  /\b(?:dob|date\s*of\s*birth)\b|\b(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](?:19|20)\d{2}\b/i;

export const isLiveBeneficiaryScope = (scopeId: string | null): scopeId is string =>
  Boolean(scopeId && !scopeId.includes(':preview:'));
export const isLiveBeneficiaryExecution = (ctx: CardActionExecutionContext): boolean =>
  !isWave1PreviewScope(ctx) && isLiveBeneficiaryScope(ctx.workspaceScopeId);
export const formatBeneficiaryUsd = (cents: number): string =>
  `$${Math.round(cents / 100).toLocaleString('en-US')}`;
export const dollarsToCents = (raw: string | undefined, fallback: number, min: number): number =>
  Math.max(min, Math.round((Number(raw) || fallback) * 100));

export const selectField = (
  k: string,
  l: string,
  vals: readonly string[],
): CardActionFieldSpec => ({
  key: k,
  label: l,
  kind: 'select',
  defaultValue: vals[0] ?? '',
  options: vals.map((value) => ({ value, label: value })),
});
export const textField = (
  key: string,
  label: string,
  defaultValue: string,
  kind: 'text' | 'number' = 'text',
): CardActionFieldSpec => ({ key, label, kind, defaultValue });

export function enforceZeroPiiGuard(
  formValues: Readonly<Record<string, string>>,
  extraLabel = '',
): Error | null {
  const combined = [extraLabel, ...Object.values(formValues)].join(' ').trim();
  return (
    clearinghouseApi.assertZeroPiiPassInput({ ...formValues, programLabel: combined }) ??
    (RAW_SSN_9_PATTERN.test(combined) || RAW_DOB_PATTERN.test(combined)
      ? new Error('Zero-PII violation: raw SSN or date of birth patterns are prohibited.')
      : null)
  );
}

type StoreMeta = Pick<CardActionExecutionResult, 'createdStoreRowId' | 'undo'>;

async function persistZeroPiiHouseholdRow(
  ctx: CardActionExecutionContext,
  rowData: StoreRowData,
): Promise<StoreMeta> {
  if (!isLiveBeneficiaryExecution(ctx)) return {};
  const scope = ctx.workspaceScopeId!.trim();
  const [ws] = await stakeholderWorkspacesApi.listCustomWorkspaces(scope);
  if (!ws) throw new Error('No household workspace store available for this Zero-PII record.');
  const created = await stakeholderWorkspacesApi.insertStoreRow({
    workspaceId: ws.id,
    workspaceScopeId: scope,
    rowData: { card_key: ctx.card.key, visibility_tier: 'restricted_never_share', ...rowData },
    sourceOrigin: 'manual',
    provenanceRef: `beneficiary-zero-pii:${ctx.card.key}`,
  });
  return {
    createdStoreRowId: created.id,
    undo: async () => {
      await stakeholderWorkspacesApi.archiveStoreRow(created.id, scope);
      return { ok: true };
    },
  };
}

export const okZeroPiiResult = (
  ctx: CardActionExecutionContext,
  title: string,
  amountDisplay: string,
  summary: string,
  status: StakeholderRecordStatus = 'Verified',
  sourceLabel = 'Zero-PII household vault',
  extra?: StoreMeta,
): CardActionExecutionResult => ({
  ok: true,
  summary,
  ...extra,
  appendedRow: buildExecutedRecordRow({
    id: `exec-${ctx.card.key}-${Date.now()}`,
    title,
    category: ctx.card.title,
    status,
    amountDisplay,
    sourceLabel,
    provenanceSummary: 'Household-private RLS (restricted_never_share to funders)',
  }),
});

export async function stageLivePassCredit(
  ctx: CardActionExecutionContext,
  programLabel: string,
  mcc: string,
  allowanceCents: number,
  passStatus: 'staged' | 'active' = 'active',
) {
  const beneficiaryPrincipalId = ctx.principalId?.trim() || '';
  if (!beneficiaryPrincipalId) throw new Error('Authenticated household principal is required.');
  const data = unwrapWave1Api(
    await clearinghouseApi.stageBeneficiaryPassAllowance({
      beneficiaryPrincipalId,
      sponsoringNonprofitId: requireWave1TargetNonprofit(
        ctx,
        'Select a sponsoring nonprofit before staging a Mind Light Pass allowance.',
      ),
      programLabel,
      allowedMccCategories: [mcc],
      allowanceCents,
      passStatus,
    }),
  );
  if (!data) throw new Error('Unable to stage Mind Light Pass allowance.');
  return data;
}

export type HouseholdOutcomeTuple = readonly [string, string, string, StoreRowData];

export interface HouseholdSpecOpts {
  readonly review?: boolean;
  readonly importantTask?: ImportantTaskCategory;
  readonly status?: StakeholderRecordStatus;
  readonly buttonLabel?: (ctx: CardActionExecutionContext) => string;
  readonly runLive?: (v1: string, v2: string, ctx: CardActionExecutionContext) => Promise<void>;
  readonly customExecute?: (
    v1: string,
    v2: string,
    ctx: CardActionExecutionContext,
  ) => Promise<CardActionExecutionResult>;
}

export function householdSpec(
  cardKey: string,
  label: string,
  subtitle: string,
  before: readonly [string, string],
  fields: readonly CardActionFieldSpec[],
  outcome: (v1: string, v2: string, ctx: CardActionExecutionContext) => HouseholdOutcomeTuple,
  opts: HouseholdSpecOpts = {},
): CardActionSpec {
  const id = `beneficiary-action-${cardKey}`;
  const requiresReview = opts.review ?? Boolean(opts.importantTask);
  const readPair = (ctx: CardActionExecutionContext): readonly [string, string] => [
    fields[0] ? ctx.formValues[fields[0].key]?.trim() || fields[0].defaultValue : '',
    fields[1] ? ctx.formValues[fields[1].key]?.trim() || fields[1].defaultValue : '',
  ];
  return {
    id,
    cardKeys: [cardKey],
    disciplines: ['beneficiary'],
    variant: requiresReview ? 'primary' : 'secondary',
    testId: id,
    importantTask: opts.importantTask,
    requiresReviewModal: requiresReview,
    fields,
    buttonLabel: opts.buttonLabel ?? (() => label),
    buildEnvelope: (ctx) => {
      const [v1, v2] = readPair(ctx);
      const [title, amount] = outcome(v1, v2, ctx);
      return buildStagedEnvelope({
        id: `stage-${id}`,
        actionKind: 'program_intake',
        title: `${label}: ${title}`,
        subtitle: `${ctx.orgName} · ${subtitle}`,
        beforeLabel: before[0],
        beforeValue: before[1],
        afterLabel: before[0],
        afterValue: `${title} (${amount})`,
        citation: `${ctx.card.title} household-private record (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      const [v1, v2] = readPair(ctx);
      const [title, amount, summary, cells] = outcome(v1, v2, ctx);
      const piiErr = enforceZeroPiiGuard(ctx.formValues, title);
      if (piiErr) return { ok: false, summary: '', errorMessage: piiErr.message };
      try {
        if (opts.customExecute) return await opts.customExecute(v1, v2, ctx);
        if (opts.runLive && isLiveBeneficiaryExecution(ctx)) await opts.runLive(v1, v2, ctx);
        const storeRes = await persistZeroPiiHouseholdRow(ctx, cells);
        return okZeroPiiResult(
          ctx,
          title,
          amount,
          summary,
          opts.status ?? 'Verified',
          undefined,
          storeRes,
        );
      } catch (err) {
        return { ok: false, summary: '', errorMessage: toSafeWave1Error(err, 'beneficiary') };
      }
    },
  };
}

/** Beneficiary Zero-PII actions for Appointments and Documents. */
export const BENEFICIARY_CARD_ACTIONS_MORE: readonly CardActionSpec[] = [
  householdSpec(
    'ben-imessage-reschedule',
    'Save EN/ES text-to-reschedule',
    'Authenticated Mind Light session required (zero SMS YES keyword approvals)',
    ['Text-to-reschedule', 'Default English reminders'],
    [selectField('lang', 'Language', ['Bilingual EN/ES', 'English (EN)', 'Cantonese (ZH)'])],
    (lang) => [
      `${lang} text-to-reschedule`,
      'Zero SMS approvals',
      `Saved ${lang} text-to-reschedule (zero SMS YES keyword approvals)`,
      { language_pair: lang, sms_keyword_approvals: 'blocked_fail_closed' },
    ],
    { importantTask: 'role_or_access_change', review: true },
  ),
  householdSpec(
    'ben-transit-voucher-ride',
    'Activate appointment transit pass',
    'Transit MCC 4111/4131 fare credit unlocked for check-in day',
    ['Transit credit', '$0 unlocked'],
    [
      selectField('route', 'Transit pass', ['BART + AC Transit Round-Trip', 'Local Bus Day Pass']),
      textField('fareDollars', 'Transit credit ($)', '12', 'number'),
    ],
    (route, fareRaw) => {
      const amt = formatBeneficiaryUsd(dollarsToCents(fareRaw, 12, 200));
      return [route, amt, `Activated ${amt} ${route} credit`, { transit: route, credit: amt }];
    },
    {
      review: true,
      status: 'Active',
      runLive: (route, fareRaw, ctx) =>
        stageLivePassCredit(ctx, route, 'transit', dollarsToCents(fareRaw, 12, 200)).then(
          () => undefined,
        ),
    },
  ),
  householdSpec(
    'household-document-vault',
    'Index encrypted vault document',
    'Human-only encrypted vault reference (restricted_never_share)',
    ['Vault index', 'Unindexed'],
    [selectField('docRef', 'Document', ['Utility Relief Approval', 'County Residency Proof'])],
    (doc) => [
      `${doc} (Encrypted)`,
      'Vault locked',
      `Indexed "${doc}" in private vault (restricted_never_share)`,
      { document_reference: doc, encryption_tier: 'restricted_never_share' },
    ],
    { importantTask: 'role_or_access_change', review: true },
  ),
  householdSpec(
    'ben-reusable-eligibility-proof',
    'Issue verify-once Zero-PII badge',
    'Boolean eligibility proof without transmitting raw household files',
    ['Proof status', 'Not issued'],
    [selectField('proof', 'Badge', ['Verified Residency + Income Tier', 'Verified Utility Aid'])],
    (proof) => [
      `${proof} Badge`,
      '0 files shared',
      `Issued verify-once Zero-PII "${proof}" badge`,
      { proof_scope: proof, raw_documents_exposed: 0 },
    ],
  ),
  householdSpec(
    'ben-sharing-consent-log',
    'Revoke external sharing consent',
    'Immediate 1-click consent revocation under Human-Only household authority',
    ['Sharing consent', 'Partner badge active'],
    [selectField('revokeScope', 'Scope', ['Revoke all partner shares', 'Lock vault to household'])],
    (scope) => [
      'Household consent revoked',
      '0 active shares',
      `Executed 1-click consent revocation (${scope})`,
      { consent_status: 'revoked', revocation_scope: scope, active_shares: 0 },
    ],
    {
      importantTask: 'role_or_access_change',
      review: true,
      runLive: async (_scope, _v2, ctx) => {
        const snapshotId = ctx.formValues.snapshotId?.trim();
        if (snapshotId)
          unwrapWave1Api(await clearinghouseApi.revokeBilateralSnapshot({ snapshotId }));
      },
    },
  ),
];
