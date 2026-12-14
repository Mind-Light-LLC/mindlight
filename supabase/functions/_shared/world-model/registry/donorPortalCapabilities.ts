/** Authenticated Donor Portal and Every.org giving read capabilities. */
import {
  buildEveryOrgDonateLink,
  EVERY_ORG_DEFAULT_SUCCESS_URL,
  EVERY_ORG_DESIGNATION_POLICY,
  lookupEveryOrgNonprofit,
  normalizeEveryOrgTarget,
} from '../../everyOrg/givingLink.ts';
import { moneyValue, recordedCurrency } from './financialEvidence.ts';
import { clampLimit, fmtDate } from './helpers.ts';
import type { CapabilityContext, CapabilityHandler } from './types.ts';

export type DonorGivingRail = 'every.org' | 'zeffy' | 'chariot' | 'stripe' | 'recorded';
export type DonorTaxBucket =
  'fully_deductible_501c3' | 'quid_pro_quo_split' | 'daf_grant_non_deductible';
type OrgInfo = { id: string; name: string; ein: string | null; publicContextEnabled: boolean };

const DONATION_SELECT_COLUMNS =
  'id, profile_id, nonprofit_id, amount, deductible_amount, currency, status, created_at, received_date, is_recurring, recurring_interval, source, integration_source, payment_method, gift_type, gift_category, external_id, program_id, fund, campaign, is_agency_transaction';

const requireDonorId = (ctx: CapabilityContext): string =>
  typeof ctx.userId === 'string' ? ctx.userId.trim() : '';
const roundCents = (n: number): number => Math.round(n * 100) / 100;
const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

export function normalizeDonorGivingRail(row: Record<string, unknown>): DonorGivingRail {
  const tokens = [row.integration_source, row.source, row.payment_method, row.gift_type]
    .map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
    .join(' ');
  if (tokens.includes('chariot') || tokens.includes('dafpay') || tokens.includes('daf'))
    return 'chariot';
  if (tokens.includes('every')) return 'every.org';
  if (tokens.includes('zeffy')) return 'zeffy';
  if (tokens.includes('stripe') || tokens.includes('mindlight')) return 'stripe';
  return 'recorded';
}

async function loadOrgsByIds(
  ctx: CapabilityContext,
  ids: readonly string[],
): Promise<Map<string, OrgInfo>> {
  const map = new Map<string, OrgInfo>();
  if (ids.length === 0) return map;
  const { data, error } = await ctx.db
    .from('nonprofits')
    .select('id, name, ein, public_context_enabled, status')
    .in('id', [...new Set(ids)]);
  if (error || !Array.isArray(data)) return map;
  for (const raw of data as Array<Record<string, unknown>>) {
    const id = strOrNull(raw.id);
    if (id)
      map.set(id, {
        id,
        name: strOrNull(raw.name) ?? id,
        ein: strOrNull(raw.ein),
        publicContextEnabled: raw.public_context_enabled === true,
      });
  }
  return map;
}

async function loadDonorCompletedGifts(
  ctx: CapabilityContext,
  donorId: string,
  targetOrg: string | null,
  year: number | null,
  limit: number,
) {
  let q = ctx.db
    .from('donations')
    .select(DONATION_SELECT_COLUMNS)
    .eq('profile_id', donorId)
    .eq('status', 'completed');
  if (targetOrg) q = q.eq('nonprofit_id', targetOrg);
  if (year !== null)
    q = q.gte('created_at', `${year}-01-01T00:00:00Z`).lte('created_at', `${year}-12-31T23:59:59Z`);
  const { data, error } = await q
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false as const, error: error.message || 'Failed to load donor gifts' };
  const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
  const orgMap = await loadOrgsByIds(
    ctx,
    rows.map((r) => String(r.nonprofit_id ?? '')).filter(Boolean),
  );
  return { ok: true as const, rows, orgMap };
}

function describeGiftRow(r: Record<string, unknown>, orgMap: Map<string, OrgInfo>) {
  const nonprofitId = String(r.nonprofit_id ?? '');
  const org = orgMap.get(nonprofitId);
  return {
    nonprofitId,
    orgName: org?.name ?? nonprofitId,
    ein: org?.ein ?? null,
    amount: moneyValue(r.amount) ?? 0,
    rail: normalizeDonorGivingRail(r),
    receivedDate:
      fmtDate(r.received_date as string | null) || fmtDate(r.created_at as string | null),
  };
}

export const listMyDonationsHandler: CapabilityHandler = async (args, ctx) => {
  const donorId = requireDonorId(ctx);
  if (!donorId)
    return { ok: false, error: 'list_my_donations requires an authenticated donor userId' };
  const year = typeof args.year === 'number' && Number.isInteger(args.year) ? args.year : null;
  const targetOrg = strOrNull(args.nonprofitId) ?? ctx.nonprofitId ?? null;
  const loaded = await loadDonorCompletedGifts(
    ctx,
    donorId,
    targetOrg,
    year,
    clampLimit(args.limit, 1, 50, 25),
  );
  if (!loaded.ok) return loaded;

  let totalDonated = 0;
  let recurringCount = 0;
  const supportedOrgs = new Set<string>();
  const donations = loaded.rows.map((r) => {
    const g = describeGiftRow(r, loaded.orgMap);
    const isRecurring = Boolean(r.is_recurring);
    totalDonated = roundCents(totalDonated + g.amount);
    if (isRecurring) recurringCount += 1;
    if (g.nonprofitId) supportedOrgs.add(g.nonprofitId);
    return {
      id: String(r.id ?? ''),
      nonprofitId: g.nonprofitId,
      nonprofitName: g.orgName,
      ein: g.ein,
      amount: g.amount,
      currency: recordedCurrency(r.currency),
      receivedDate: g.receivedDate,
      rail: g.rail,
      paymentMethod: strOrNull(r.payment_method),
      isRecurring,
      recurringInterval: strOrNull(r.recurring_interval),
      programId: strOrNull(r.program_id),
      fund: strOrNull(r.fund),
      campaign: strOrNull(r.campaign),
      summary: `$${g.amount.toFixed(2)} to ${g.orgName} on ${g.receivedDate} via ${g.rail}`,
    };
  });

  return {
    ok: true,
    data: {
      count: donations.length,
      totalDonated,
      recurringCount,
      supportedOrgCount: supportedOrgs.size,
      year,
      donations,
    },
    provenance: { source: 'donations', asOf: new Date().toISOString() },
  };
};

export const listMyTaxReceiptsHandler: CapabilityHandler = async (args, ctx) => {
  const donorId = requireDonorId(ctx);
  if (!donorId)
    return { ok: false, error: 'list_my_tax_receipts requires an authenticated donor userId' };
  const taxYear =
    typeof args.taxYear === 'number' && Number.isInteger(args.taxYear)
      ? args.taxYear
      : new Date().getUTCFullYear();
  const targetOrg = strOrNull(args.nonprofitId) ?? ctx.nonprofitId ?? null;
  const loaded = await loadDonorCompletedGifts(
    ctx,
    donorId,
    targetOrg,
    taxYear,
    clampLimit(args.limit, 1, 50, 25),
  );
  if (!loaded.ok) return loaded;

  let deductibleTotal = 0;
  let nonDeductibleDafTotal = 0;
  let quidProQuoGoodsValueTotal = 0;
  const receipts = loaded.rows.map((r) => {
    const g = describeGiftRow(r, loaded.orgMap);
    const rawDeductible = moneyValue(r.deductible_amount);
    const isDaf =
      g.rail === 'chariot' ||
      Boolean(r.is_agency_transaction) ||
      String(r.gift_type ?? '').toLowerCase() === 'daf' ||
      String(r.gift_category ?? '').toLowerCase() === 'daf_grant';

    let taxBucket: DonorTaxBucket = 'fully_deductible_501c3';
    let deductibleAmount = g.amount;
    let goodsOrServicesValue = 0;
    if (isDaf) {
      taxBucket = 'daf_grant_non_deductible';
      deductibleAmount = 0;
      nonDeductibleDafTotal = roundCents(nonDeductibleDafTotal + g.amount);
    } else if (rawDeductible !== null && rawDeductible < g.amount) {
      taxBucket = 'quid_pro_quo_split';
      deductibleAmount = Math.max(0, rawDeductible);
      goodsOrServicesValue = roundCents(g.amount - deductibleAmount);
      deductibleTotal = roundCents(deductibleTotal + deductibleAmount);
      quidProQuoGoodsValueTotal = roundCents(quidProQuoGoodsValueTotal + goodsOrServicesValue);
    } else {
      deductibleTotal = roundCents(deductibleTotal + deductibleAmount);
    }
    return {
      donationId: String(r.id ?? ''),
      nonprofitId: g.nonprofitId,
      nonprofitName: g.orgName,
      ein: g.ein,
      receivedDate: g.receivedDate,
      grossAmount: g.amount,
      deductibleAmount,
      goodsOrServicesValue,
      currency: recordedCurrency(r.currency),
      rail: g.rail,
      taxBucket,
      requiresWrittenSubstantiation250Plus: !isDaf && g.amount >= 250,
      externalReceiptRef: strOrNull(r.external_id),
      summary: `${g.orgName} (${g.receivedDate}): $${g.amount.toFixed(2)} gross, $${deductibleAmount.toFixed(2)} deductible (${taxBucket})`,
    };
  });

  return {
    ok: true,
    data: {
      taxYear,
      count: receipts.length,
      deductibleTotal,
      nonDeductibleDafTotal,
      quidProQuoGoodsValueTotal,
      receipts,
    },
    provenance: { source: 'donations', asOf: new Date().toISOString() },
  };
};

export const listSupportedOrgUpdatesHandler: CapabilityHandler = async (args, ctx) => {
  const donorId = requireDonorId(ctx);
  if (!donorId)
    return {
      ok: false,
      error: 'list_supported_org_updates requires an authenticated donor userId',
    };
  const limit = clampLimit(args.limit, 1, 25, 12);
  const explicitOrg = strOrNull(args.nonprofitId) ?? ctx.nonprofitId ?? null;
  const empty = () => ({
    ok: true as const,
    data: { count: 0, programs: [] },
    provenance: { source: 'nonprofit_programs', asOf: new Date().toISOString() },
  });

  let candidateOrgIds: string[] = [];
  if (explicitOrg) {
    candidateOrgIds = [explicitOrg];
  } else {
    const [donated, saved] = await Promise.all([
      ctx.db
        .from('donations')
        .select('nonprofit_id, created_at')
        .eq('profile_id', donorId)
        .eq('status', 'completed')
        .order('created_at', { ascending: false })
        .limit(25),
      ctx.db
        .from('saved_nonprofits')
        .select('nonprofit_id, saved_at')
        .eq('profile_id', donorId)
        .order('saved_at', { ascending: false })
        .limit(25),
    ]);
    const rows = ((donated.data as Array<Record<string, unknown>> | null) ?? []).concat(
      (saved.data as Array<Record<string, unknown>> | null) ?? [],
    );
    candidateOrgIds = [
      ...new Set(rows.map((r) => strOrNull(r.nonprofit_id)).filter(Boolean)),
    ] as string[];
  }
  if (candidateOrgIds.length === 0) return empty();

  const orgMap = await loadOrgsByIds(ctx, candidateOrgIds);
  const publicOrgIds = candidateOrgIds.filter(
    (id) => orgMap.get(id)?.publicContextEnabled === true,
  );
  if (publicOrgIds.length === 0) return empty();

  const { data, error } = await ctx.db
    .from('nonprofit_programs')
    .select(
      'id, nonprofit_id, name, description, public_blurb, category, location, beneficiaries_served, status, show_in_public_profile, confidential, updated_at',
    )
    .in('nonprofit_id', publicOrgIds)
    .eq('status', 'active')
    .eq('show_in_public_profile', true)
    .eq('confidential', false)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) return { ok: false, error: error.message || 'Failed to load program updates' };

  const programs = ((Array.isArray(data) ? data : []) as Array<Record<string, unknown>>)
    .filter((r) => r.show_in_public_profile === true && r.confidential === false)
    .map((r) => {
      const nonprofitId = String(r.nonprofit_id ?? '');
      const orgName = orgMap.get(nonprofitId)?.name ?? nonprofitId;
      const name = strOrNull(r.name) ?? 'Program';
      const blurb =
        strOrNull(r.public_blurb) ?? strOrNull(r.description) ?? 'Active public program';
      return {
        id: String(r.id ?? ''),
        nonprofitId,
        nonprofitName: orgName,
        name,
        summary: `${orgName}: ${name} (${blurb})`,
        publicBlurb: blurb,
        category: strOrNull(r.category),
        location: strOrNull(r.location),
        beneficiariesServed:
          typeof r.beneficiaries_served === 'number' ? r.beneficiaries_served : null,
        updatedAt: fmtDate(r.updated_at as string | null),
      };
    });

  return {
    ok: true,
    data: { count: programs.length, programs },
    provenance: { source: 'nonprofit_programs', asOf: new Date().toISOString() },
  };
};

export const prepareGivingLinkHandler: CapabilityHandler = async (args, ctx) => {
  const donorId = requireDonorId(ctx);
  if (!donorId) return { ok: false, error: 'prepare_giving_link requires an authenticated userId' };
  const query = strOrNull(args.query);
  const explicitOrgId = strOrNull(args.nonprofitId);
  const targetOrgId = explicitOrgId ?? (query ? '' : (ctx.nonprofitId ?? ''));
  if (!targetOrgId && !query)
    return { ok: false, error: 'prepare_giving_link requires a nonprofitId or query' };

  const org = targetOrgId ? (await loadOrgsByIds(ctx, [targetOrgId])).get(targetOrgId) : undefined;
  const liveOrg = query
    ? await lookupEveryOrgNonprofit(query)
    : !org
      ? await lookupEveryOrgNonprofit(targetOrgId)
      : null;
  if (query && !liveOrg && !org) {
    return { ok: false, error: `No Every.org charity found matching "${query}"` };
  }

  const resolvedOrgId = org?.id ?? targetOrgId ?? liveOrg?.slug ?? '';
  const ein = org?.ein ?? liveOrg?.ein ?? null;
  const identifier = normalizeEveryOrgTarget(ein, resolvedOrgId || (query ?? ''), liveOrg?.slug);
  const programId = strOrNull(args.programId) ?? '';
  const partnerDonationId = `ml_donor_${identifier.slice(0, 16)}_${Date.now().toString(36)}`;
  const built = buildEveryOrgDonateLink({
    identifier,
    amountDollars: typeof args.amountDollars === 'number' ? args.amountDollars : null,
    frequency: strOrNull(args.frequency),
    designation: strOrNull(args.designation),
    partnerDonationId,
    partnerMetadata: {
      donor_profile_id: donorId,
      mindlight_user_id: donorId,
      ...(resolvedOrgId ? { nonprofit_id: resolvedOrgId } : {}),
      source: ctx.callerScope === 'workspace' ? 'workspace_phil' : 'donor_portal_phil',
      ...(programId ? { program_id: programId } : {}),
      ...(strOrNull(args.designation) ? { designation: strOrNull(args.designation)! } : {}),
    },
    successUrl: EVERY_ORG_DEFAULT_SUCCESS_URL,
  });

  return {
    ok: true,
    data: {
      nonprofitId: resolvedOrgId || liveOrg?.slug || identifier,
      nonprofitName: org?.name ?? liveOrg?.name ?? (resolvedOrgId || identifier),
      everyOrgSlug: liveOrg?.slug ?? null,
      ein,
      description: liveOrg?.description ?? null,
      amountDollars: built.amountDollars,
      frequency: built.frequency,
      programId: programId || null,
      designation: built.designation,
      designationPolicy: EVERY_ORG_DESIGNATION_POLICY,
      webhookConfigured: built.webhookConfigured,
      supportedRails: ['card', 'ach', 'dafpay_chariot', 'stocks', 'crypto'],
      donateUrl: built.donateUrl,
      returnUrl: built.returnUrl,
      partnerDonationId,
    },
    provenance: { source: 'every.org_donate_link', asOf: new Date().toISOString() },
  };
};
