import * as api from '@api';
import type { StagedActionKind } from '@features/phil';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionExecutionContext as Ctx,
  type CardActionExecutionResult as Res,
  type CardActionFieldSpec,
  type CardActionSpec,
  type ImportantTaskCategory,
} from './cardActionTypes';
import { buildCorporateCardActionsMore } from './corporateCardActionsMore';
import { toSafeWave1Error, unwrapWave1Api as unwrap } from './wave1PersistenceHelpers';

export const formatUsd = (c: number): string => `$${Math.round(c / 100).toLocaleString('en-US')}`;
export const usdCents = (raw: string | undefined, fb: number): number => {
  const n = Number((raw ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : fb;
};
export const asQuarter = (r: string | undefined): api.FiscalQuarter =>
  r === 'Q1' || r === 'Q2' || r === 'Q3' || r === 'Q4' ? r : 'Q4';
export const corpId = (ctx: Ctx): string => {
  const id = ctx.principalId?.trim() || '';
  if (!id) throw new Error('Corporate principal ID is required for live CSR actions.');
  return id;
};

export type CorporatePlanTuple = readonly [string, string, string, string];
export type CorporateLiveFn = (
  ctx: Ctx,
  v: Readonly<Record<string, string>>,
  base: CorporatePlanTuple,
  key: string,
) => Promise<Partial<Res> | void>;

export async function persistCorpStoreRow(
  ctx: Ctx,
  cardKey: string,
  [title, , amount, provenanceRef]: CorporatePlanTuple,
  discipline = 'corporate CSR',
): Promise<Partial<Res>> {
  const scope = ctx.workspaceScopeId?.trim() || '';
  if (!scope || scope.includes(':preview:')) return {};
  const first = (await api.stakeholderWorkspacesApi.listCustomWorkspaces(scope))[0];
  if (!first) return {};
  const created = await api.stakeholderWorkspacesApi.insertStoreRow({
    workspaceId: first.id,
    workspaceScopeId: scope,
    rowData: { cardKey, title, amount, status: 'Verified', piiTier: 'zero_client_pii' },
    sourceOrigin: 'manual',
    provenanceRef,
  });
  return {
    createdStoreRowId: created.id,
    undo: () =>
      api.stakeholderWorkspacesApi
        .archiveStoreRow(created.id, scope)
        .then(() => ({ ok: true as const }))
        .catch((err) => ({ ok: false as const, errorMessage: toSafeWave1Error(err, discipline) })),
  };
}

export const syncOp =
  (fn: (id: string) => Promise<{ data: unknown; error: unknown }>): CorporateLiveFn =>
  async (ctx, _v, base, key) => {
    unwrap(await fn(corpId(ctx)));
    return persistCorpStoreRow(ctx, key, base);
  };

export const upsertCorpPolicy = async (
  ctx: Ctx,
  patch: Omit<api.UpsertCorporateCsrPolicyInput, 'principalId'>,
): Promise<void> => {
  unwrap(
    await api.clearinghouseApi.upsertCorporateCsrPolicy({
      principalId: corpId(ctx),
      requireCaAb488Verified: true,
      ...patch,
    }),
  );
};

export function parseCardFields(joined: string): readonly CardActionFieldSpec[] | undefined {
  if (!joined.trim()) return undefined;
  return joined.split(';').map((raw) => {
    const [k = 't', key = 'note', label = 'Value', defaultValue = '', opts = ''] = raw.split('|');
    const kind = k === 's' ? 'select' : k === 'n' ? 'number' : 'text';
    const options = k === 's' ? opts.split(',').map((v) => ({ value: v, label: v })) : undefined;
    return { key, label, kind, defaultValue, options };
  });
}

function renderPlan(
  tpl: string | ((ctx: Ctx, v: Readonly<Record<string, string>>) => string),
  ctx: Ctx,
  v: Readonly<Record<string, string>>,
): CorporatePlanTuple {
  const raw =
    typeof tpl === 'function'
      ? tpl(ctx, v)
      : tpl
          .replace(/\{\$(\w+)\}/g, (_m, k: string) => formatUsd(usdCents(v[k], 10000)))
          .replace(/\{(\w+)\}/g, (_m, k: string) => (k === 'orgName' ? ctx.orgName : (v[k] ?? '')));
  const [t = '', s = '', a = 'Verified', p = 'Verified ledger'] = raw.split('|');
  return [t, s, a, p];
}

export function corpSpec(
  header: string,
  fieldSpec: string,
  planTpl: string | ((ctx: Ctx, v: Readonly<Record<string, string>>) => string),
  liveFn?: CorporateLiveFn,
  dynamicLabel?: (ctx: Ctx) => string,
): CardActionSpec {
  const [key = '', label = '', variant = 'primary', task = '', kind = '', testId = ''] =
    header.split('|');
  const fields = parseCardFields(fieldSpec);
  const valsOf = (raw: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries((fields ?? []).map((f) => [f.key, raw[f.key]?.trim() || f.defaultValue]));
  return {
    id: testId ? 'approve-shift-hold-match' : `corp-action-${key}`,
    cardKeys: [key],
    disciplines: ['corporate'],
    variant: variant === 'secondary' ? 'secondary' : 'primary',
    ...(testId ? { testId } : {}),
    importantTask: (task || undefined) as ImportantTaskCategory | undefined,
    requiresReviewModal: true,
    fields,
    buttonLabel: (ctx) => (dynamicLabel ? dynamicLabel(ctx) : label),
    buildEnvelope: (ctx) => {
      const [title, , amount] = renderPlan(planTpl, ctx, valsOf(ctx.formValues));
      return buildStagedEnvelope({
        id: `stage-corp-${key}`,
        actionKind: ((kind || undefined) as StagedActionKind | undefined) ?? 'board_allocation',
        title,
        subtitle: `${ctx.orgName} · Authenticated Mind Light CSR verification`,
        beforeLabel: `${ctx.card.title} state`,
        beforeValue: ctx.data?.headlineValue || 'Staged for review',
        afterLabel: `${ctx.card.title} state`,
        afterValue: `${title} (${amount})`,
        citation: `${ctx.card.title} record (${ctx.orgName})`,
        latestRecordUpdatedAtIso:
          ctx.data?.stagedShiftHold?.updated_at ?? ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      const vals = valsOf(ctx.formValues);
      const base = renderPlan(planTpl, ctx, vals);
      let extra: Partial<Res> | undefined;
      if (ctx.workspaceScopeId && !ctx.workspaceScopeId.includes(':preview:')) {
        try {
          corpId(ctx);
          extra =
            (await (liveFn ? liveFn(ctx, vals, base, key) : persistCorpStoreRow(ctx, key, base))) ||
            undefined;
        } catch (err) {
          return { ok: false, summary: '', errorMessage: toSafeWave1Error(err, 'corporate CSR') };
        }
      }
      return {
        ok: true,
        summary: extra?.summary ?? base[1],
        ...extra,
        appendedRow:
          extra?.appendedRow ??
          buildExecutedRecordRow({
            id: `exec-${key}-${Date.now()}`,
            title: base[0],
            category: ctx.card.title,
            amountDisplay: base[2],
            provenanceSummary: base[3],
          }),
      };
    },
  };
}

const holdAmt = (ctx: Ctx): string =>
  (ctx.data?.stagedShiftHold?.staged_grant_cents ?? 0) > 0
    ? formatUsd(ctx.data!.stagedShiftHold!.staged_grant_cents)
    : '$2,500';

export const CORPORATE_CARD_ACTIONS: readonly CardActionSpec[] = [
  corpSpec(
    'corp-budget-pulse|Update annual CSR budget|primary|org_policy_threshold',
    'n|poolUsd|Annual CSR pool (USD)|250000;n|ratio|Match ratio|1.0',
    'Set CSR budget to {$poolUsd} ({ratio}x)|Updated {orgName} CSR budget to {$poolUsd}|{$poolUsd}|Corporate CSR Policy Ledger',
    (ctx, v) =>
      upsertCorpPolicy(ctx, {
        annualPoolCents: usdCents(v.poolUsd, 25000000),
        matchRatio: Number(v.ratio) || 1.0,
      }),
  ),
  corpSpec(
    'corp-participation-rate|Set participation target|secondary',
    'n|pct|Target (%)|65;t|drive|Campaign|Q4 Giving Drive',
    'Set {pct}% participation ({drive})|Recorded {pct}% CSR target for {drive}|{pct}%|Employee Giving Roster',
    syncOp((id) => api.corporateCsrLiveApi.listCorporateEmployeeRoster(id)),
  ),
  corpSpec(
    'needs-you|Approve staged CSR item|primary|org_policy_threshold',
    't|note|Verification note|CA AB 488 and CSR headroom verified',
    'Approve queued CSR governance item|Approved queued CSR item ({note})|Approved|Authenticated corporate approver sign-off',
    async (ctx, _v, b, key) => {
      const holds = unwrap(
        await api.clearinghouseApi.listTeamVolunteerShiftHolds({
          corporatePrincipalId: corpId(ctx),
        }),
      );
      const st = ctx.data?.stagedShiftHold ?? holds?.find((h) => h.status === 'staged');
      if (st) {
        unwrap(
          await api.clearinghouseApi.approveTeamVolunteerShiftHold({
            holdId: st.id,
            ab488Verified: true,
          }),
        );
      }
      return persistCorpStoreRow(ctx, key, b);
    },
  ),
  corpSpec(
    'corp-quarterly-velocity|Lock quarterly CSR pacing|secondary',
    's|q|Quarter|Q4|Q1,Q2,Q3,Q4;n|usd|Target (USD)|75000',
    'Lock {q} CSR pacing at {$usd}|Locked {q} matching and VTO pacing at {$usd}|{$usd}|Quarterly Giving Velocity Ledger',
    syncOp((id) => api.corporateCsrLiveApi.listCorporateMatchRequests(id)),
  ),
  corpSpec(
    'connections|Invite nonprofit partner|primary|role_or_access_change|funder_request',
    't|org|Nonprofit|San Lorenzo Family Help Center;t|email|Email|partners@mindlight.studio',
    'Invite {org} as CSR partner|Issued bilateral CSR invite to {org} ({email})|14d link|Bilateral CSR partner invite ledger',
    async (ctx, v) => {
      unwrap(
        await api.stakeholderPrincipalsApi.issueStakeholderInviteLink({
          issuerPrincipalId: corpId(ctx),
          targetPrincipalKind: 'nonprofit',
          relationshipKind: 'corporate_csr_partner',
          invitedEmail: v.email,
          expiresInDays: 14,
        }),
      );
    },
  ),
  corpSpec(
    'csr-pool|Configure matching pool|primary|money_movement',
    'n|poolUsd|Pool (USD)|500000;n|capUsd|Cap (USD)|2000;n|ratio|Match ratio|1.0',
    'Authorize {$poolUsd} matching pool ({$capUsd} cap)|Authorized {$poolUsd} 1:1 matching pool ({$capUsd} cap)|{$poolUsd}|Controller-signed CSR matching policy',
    (ctx, v) =>
      upsertCorpPolicy(ctx, {
        annualPoolCents: usdCents(v.poolUsd, 50000000),
        perEmployeeCapCents: usdCents(v.capUsd, 200000),
        matchRatio: Number(v.ratio) || 1.0,
        coverProcessingFees: true,
      }),
  ),
  corpSpec(
    'corp-employee-caps|Update per-employee cap|secondary|org_policy_threshold',
    'n|capUsd|Employee cap (USD)|2500;s|fees|Fee coverage|enabled|enabled,disabled',
    'Set employee match cap to {$capUsd}|Updated employee cap to {$capUsd} (fees {fees})|{$capUsd}|Employee Matching Cap Ledger',
    (ctx, v) =>
      upsertCorpPolicy(ctx, {
        perEmployeeCapCents: usdCents(v.capUsd, 250000),
        coverProcessingFees: v.fees !== 'disabled',
      }),
  ),
  corpSpec(
    'match-ledger|Stage employee gift match|primary|money_movement',
    't|name|Charity|San Lorenzo Family Help Center;t|ein|EIN|94-3210987;n|usd|Gift (USD)|500;t|chg|Charge ID|eo_chg_101',
    'Stage {$usd} match for {name}|Staged {$usd} Every.org match to {name} ({ein})|{$usd}|AB 488 and OFAC verified match',
    async (ctx, v) => {
      unwrap(
        await api.corporateCsrLiveApi.submitEveryOrgAutoMatch({
          corporatePrincipalId: corpId(ctx),
          employeeId: 'emp-roster-1',
          nonprofitId: ctx.targetNonprofitId,
          recipientName: v.name,
          recipientEin: v.ein,
          everyOrgChargeId: v.chg,
          employeeGiftCents: usdCents(v.usd, 50000),
          ab488Verified: true,
          ofacCleared: true,
          clampToEmployeeCap: true,
        }),
      );
    },
  ),
  corpSpec(
    'shift-holds|Approve shift hold|primary|money_movement||approve-shift-hold-trigger',
    '',
    (ctx) =>
      `Approve shift hold + ${holdAmt(ctx)} match|Approved volunteer shift hold + ${holdAmt(ctx)} match|${holdAmt(ctx)}|California AB 488 verified CSR shift match`,
    async (ctx) => {
      const approved = unwrap(
        await api.clearinghouseApi.approveTeamVolunteerShiftHold({
          holdId: ctx.data?.stagedShiftHold?.id ?? 'hold-staged-1',
          ab488Verified: true,
        }),
      );
      return approved
        ? {
            summary: `Approved ${approved.shift_title} + ${holdAmt(ctx)} match`,
            updatedShiftHold: approved,
          }
        : undefined;
    },
    (ctx) => `Approve shift hold + ${holdAmt(ctx)} match`,
  ),
  ...buildCorporateCardActionsMore(),
];
