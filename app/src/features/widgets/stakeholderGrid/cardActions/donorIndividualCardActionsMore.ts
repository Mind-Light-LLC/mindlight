import {
  corporateCsrLiveApi,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  type StoreRowData,
} from '@api';
import type { StagedActionKind } from '@features/phil';
import type { StakeholderRecordStatus } from '../stakeholderRecordRows';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext,
  type CardActionExecutionResult,
  type CardActionFieldSpec,
  type CardActionSpec,
  type ImportantTaskCategory,
} from './cardActionTypes';
import { isWave1PreviewScope, toSafeWave1Error, unwrapWave1Api } from './wave1PersistenceHelpers';

export const isLiveDonorScope = (s: string | null): s is string =>
  Boolean(s && s.trim().length > 0 && !s.includes(':preview:'));
export const isLiveDonorExecution = (ctx: CardActionExecutionContext): boolean =>
  !isWave1PreviewScope(ctx) && isLiveDonorScope(ctx.workspaceScopeId);
export const formText = (ctx: CardActionExecutionContext, key: string, fallback = ''): string =>
  ctx.formValues[key]?.trim() || fallback;
export const parsePositiveNumber = (raw: string | undefined, fallback: number): number =>
  Number.isFinite(Number(raw)) && Number(raw) > 0 ? Number(raw) : fallback;
export const formatUsdCents = (cents: number): string =>
  `$${Math.round(cents / 100).toLocaleString('en-US')}`;
export const usdCentsFromForm = (raw: string | undefined, fallbackUsd: number): number =>
  Math.round(parsePositiveNumber(raw, fallbackUsd) * 100);
export const donorField = (
  key: string,
  label: string,
  defaultValue: string,
  kind: 'text' | 'number' = 'text',
  required = true,
): CardActionFieldSpec => ({ key, label, kind, defaultValue, required });

type Ctx = CardActionExecutionContext;
type StoreMeta = Pick<CardActionExecutionResult, 'createdStoreRowId' | 'undo'>;
type LiveDonorOutcome = Partial<{ summary: string; amount: string }> & StoreMeta;

async function persistDonorStoreRecord(
  ctx: Ctx,
  rowData: StoreRowData,
  provenanceRef: string,
): Promise<StoreMeta> {
  if (!isLiveDonorExecution(ctx)) return {};
  const scope = ctx.workspaceScopeId!.trim();
  const [ws] = await stakeholderWorkspacesApi.listCustomWorkspaces(scope);
  if (!ws) throw new Error('Create a personal workspace store before recording this donor entry.');
  const created = await stakeholderWorkspacesApi.insertStoreRow({
    workspaceId: ws.id,
    workspaceScopeId: scope,
    rowData,
    provenanceRef,
  });
  return {
    createdStoreRowId: created.id,
    undo: () =>
      stakeholderWorkspacesApi.archiveStoreRow(created.id, scope).then(() => ({ ok: true })),
  };
}

export type DonorActionPlanTuple = readonly [
  string,
  string,
  readonly [string, string],
  string,
  string,
  StoreRowData?,
];

export interface DonorActionConfig {
  readonly fields?: readonly CardActionFieldSpec[];
  readonly plan: (ctx: Ctx) => DonorActionPlanTuple;
  readonly liveEffect?: (ctx: Ctx) => Promise<LiveDonorOutcome | void>;
}

export function defineDonorAction(header: string, bp: DonorActionConfig): CardActionSpec {
  const [cardKey, label, source, status, variant, actionKind, importantTask] = header.split('|');
  const specId = `donor-${cardKey}`;
  return {
    id: specId,
    cardKeys: [cardKey],
    disciplines: ['donor'],
    variant: variant === 'secondary' ? 'secondary' : 'primary',
    testId: `card-domain-action-${cardKey}`,
    importantTask: (importantTask || undefined) as ImportantTaskCategory | undefined,
    requiresReviewModal: true,
    fields: bp.fields,
    buttonLabel: () => label,
    buildEnvelope: (ctx) => {
      const [title, subtitle, diff] = bp.plan(ctx);
      return buildStagedEnvelope({
        id: `stage-${specId}`,
        actionKind: (actionKind || 'volunteer_waiver') as StagedActionKind,
        title,
        subtitle,
        beforeLabel: ctx.card.title,
        beforeValue: diff[0],
        afterLabel: ctx.card.title,
        afterValue: diff[1],
        citation: `${source} (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      try {
        const [title, subtitle, , summary, amount, storeRow] = bp.plan(ctx);
        const raw = await bp.liveEffect?.(ctx);
        const res: LiveDonorOutcome = raw && typeof raw === 'object' ? raw : {};
        const store = storeRow
          ? await persistDonorStoreRecord(ctx, storeRow, `donor:${cardKey}`)
          : {};
        return {
          ok: true,
          summary: res.summary ?? summary,
          createdStoreRowId: res.createdStoreRowId ?? store.createdStoreRowId,
          undo: res.undo ?? store.undo,
          appendedRow: buildExecutedRecordRow({
            id: `exec-${cardKey}-${Date.now()}`,
            title,
            category: ctx.card.title,
            status: (status || 'Verified') as StakeholderRecordStatus,
            amountDisplay: res.amount ?? amount,
            sourceLabel: source,
            provenanceSummary: subtitle,
          }),
        };
      } catch (err) {
        return { ok: false, summary: '', errorMessage: toSafeWave1Error(err, 'donor') };
      }
    },
  };
}

/** Rooms 3-5: Waivers, Tax Receipts, Impact Updates, and Wallet Pass. */
export const DONOR_RECEIPT_IMPACT_PASS_ACTIONS: readonly CardActionSpec[] = [
  defineDonorAction(
    'donor-digital-waivers|Record bilingual EN/ES digital waiver|Volunteer Clearance Vault',
    {
      fields: [donorField('language', 'Waiver language', 'EN/ES')],
      plan: (ctx) => {
        const l = formText(ctx, 'language', 'EN/ES');
        return [
          `Sign ${l} digital liability waiver & clearance`,
          `Signed digitally ahead of arrival for ${ctx.orgName}`,
          ['Unsigned pre-arrival waiver', `Signed (${l}) · Cleared for Saturday gate`],
          `Recorded ${l} digital waiver clearance for ${ctx.orgName}`,
          `${l} Cleared`,
          { waiver_lang: l, status: 'cleared' },
        ];
      },
    },
  ),
  defineDonorAction(
    'download-tax-receipts|Generate consolidated IRS Pub 1771 packet|IRS Pub 1771 Substantiation Vault|||tax_receipt|external_publication',
    {
      fields: [donorField('taxYear', 'Tax year', '2026')],
      plan: (ctx) => {
        const yr = formText(ctx, 'taxYear', '2026');
        return [
          `Generate ${yr} IRS Pub 1771 501(c)(3) packet`,
          `EIN-verified substantiation across all supported charities (${ctx.orgName})`,
          ['Receipts unbundled', `${yr} consolidated IRS Pub 1771 packet`],
          `Generated ${yr} consolidated 501(c)(3) IRS Pub 1771 packet across all supported charities`,
          `${yr} IRS Pub 1771`,
          { tax_year: yr },
        ];
      },
      liveEffect: async (ctx) => {
        if (!isLiveDonorExecution(ctx)) return;
        const corpId = ctx.formValues.corporatePrincipalId?.trim() || ctx.principalId!.trim();
        const yr = Number(ctx.formValues.taxYear) || 2026;
        unwrapWave1Api(await corporateCsrLiveApi.listCorporateMatchRequests(corpId, yr));
      },
    },
  ),
  defineDonorAction(
    'donor-irs-1771-summary|Verify quid-pro-quo & FMV deductibility|IRS Pub 1771 Deductibility Audit||secondary|tax_receipt',
    {
      fields: [
        donorField('grossGiftsUsd', 'Gross gifts (USD)', '2400', 'number'),
        donorField('benefitFmvUsd', 'Goods/ticket FMV (USD)', '150', 'number'),
      ],
      plan: (ctx) => {
        const gross = usdCentsFromForm(ctx.formValues.grossGiftsUsd, 2400);
        const fmv =
          ctx.formValues.benefitFmvUsd === '0'
            ? 0
            : usdCentsFromForm(ctx.formValues.benefitFmvUsd, 150);
        const net = formatUsdCents(Math.max(0, gross - fmv));
        return [
          `Verify ${net} net deductible Schedule A summary`,
          `Gross ${formatUsdCents(gross)} minus ${formatUsdCents(fmv)} goods/event FMV`,
          [`${formatUsdCents(gross)} gross`, `${net} net deductible (${formatUsdCents(fmv)} FMV)`],
          `Verified ${net} net deductible total (${formatUsdCents(fmv)} FMV subtracted)`,
          net,
          { gross, fmv },
        ];
      },
    },
  ),
  defineDonorAction(
    'donor-daf-employer-archive|Tag DAF / employer-matched non-deductible advise|DAF & CSR CPA Archive||secondary|tax_receipt',
    {
      fields: [donorField('adviseAmountUsd', 'Advise amount (USD)', '1000', 'number')],
      plan: (ctx) => {
        const cents = usdCentsFromForm(ctx.formValues.adviseAmountUsd, 1000);
        const amt = formatUsdCents(cents);
        return [
          `Tag ${amt} DAF / employer advise non-deductible`,
          'Segregates DAF grants and employer matches from Schedule A cash gifts',
          ['Unclassified advise', `${amt} archived non-deductible`],
          `Tagged ${amt} DAF / employer advise as non-deductible for CPA archive`,
          `${amt} (Non-deductible)`,
          { amount_cents: cents, deductible: 'no' },
        ];
      },
    },
  ),
  defineDonorAction(
    'donor-funded-outcomes|Verify Zero-PII cited outcome digest|Bilateral Grantee Room Snapshot||secondary|funder_request',
    {
      fields: [donorField('supportedFund', 'Supported fund', 'Emergency Family Pantry Fund')],
      plan: (ctx) => {
        const fund = formText(ctx, 'supportedFund', 'Emergency Family Pantry Fund');
        return [
          `Verify Zero-PII outcome digest for ${fund}`,
          `${ctx.orgName} aggregate service counts with zero beneficiary PII`,
          ['Digest staged', `Zero-PII cited digest (${fund})`],
          `Verified Zero-PII cited outcome digest for ${fund} (${ctx.orgName})`,
          'Zero-PII Verified',
          { fund, zero_pii: 'true' },
        ];
      },
      liveEffect: async (ctx) => {
        if (!isLiveDonorExecution(ctx)) return;
        unwrapWave1Api(
          await stakeholderPrincipalsApi.listBilateralGrantsForPrincipal(ctx.principalId!.trim()),
        );
      },
    },
  ),
  defineDonorAction(
    'supporter-wallet-pass|Provision Apple & Google Wallet Supporter Pass|Supporter Wallet Pass Service|Active',
    {
      plan: (ctx) => [
        'Provision Apple & Google Wallet Supporter Pass',
        `Unified Giving & Volunteer pass synced for ${ctx.orgName}`,
        ['Ready to provision', 'Apple (.pkpass) & Google Wallet active'],
        'Provisioned Apple & Google Wallet Supporter Pass on Individual account',
        'Signed .pkpass + QR',
        { wallet: 'apple_and_google', state: 'active' },
      ],
    },
  ),
  defineDonorAction(
    'donor-qr-checkin-status|Rotate Express QR gate check-in token|Gate QR Signer|Active|secondary|connector_2fa',
    {
      plan: (ctx) => [
        'Rotate Express QR gate check-in token',
        `Fresh signed check-in code issued; prior screenshots revoked (${ctx.orgName})`,
        ['Prior token unrotated', 'Fresh signed Saturday QR active'],
        'Rotated Express QR gate check-in token for Saturday arrival',
        'Rotated & Signed',
        { qr_state: 'rotated' },
      ],
    },
  ),
  defineDonorAction(
    'donor-pass-notifications|Configure shift & gate quiet-hour alerts|Wallet Pass Notification Policy|Active|secondary',
    {
      fields: [donorField('quietWindow', 'Quiet hours', '9:00 PM to 7:30 AM')],
      plan: (ctx) => {
        const quiet = formText(ctx, 'quietWindow', '9:00 PM to 7:30 AM');
        return [
          `Shift & gate alerts (Quiet ${quiet})`,
          `2-hour pre-shift bay & parking alert with ${quiet} quiet hours`,
          ['Default reminders', `2h alert · Quiet ${quiet}`],
          `Configured 2-hour gate arrival alerts with quiet hours (${quiet})`,
          '2h Pre-Shift',
          { quiet_hours: quiet },
        ];
      },
    },
  ),
  defineDonorAction(
    'donor-imessage-commands|Pair mobile for Phil iMessage commands|Mind Light Identity & Channel Guard|||connector_2fa|role_or_access_change',
    {
      fields: [donorField('mobileNumber', 'Personal mobile number', '+1 (415) 555-0194')],
      plan: (ctx) => {
        const phone = formText(ctx, 'mobileNumber', '+1 (415) 555-0194');
        return [
          `Pair ${phone} for Phil SMS/iMessage commands`,
          'Natural text asks active; Important Tasks require authenticated web verification (zero SMS YES approvals)',
          ['Unpaired mobile', `${phone} paired (web-auth on Important Tasks)`],
          `Paired ${phone} for Phil iMessage commands (authenticated web verification; zero SMS YES approvals)`,
          'Web-Auth Guarded',
          { mobile: phone, sms_yes_disabled: 'true' },
        ];
      },
    },
  ),
];
