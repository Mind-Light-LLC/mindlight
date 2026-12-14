/**
 * Backbone CRM capabilities for the Nonprofit World Model.
 *
 * Covers the universal CRM rail tables added in Wave 0:
 *   - list_crm_organizations    (public.crm_organizations)
 *   - list_donation_credits     (public.donation_credits hard/soft credits)
 *   - list_crm_pledges          (public.crm_pledges)
 *   - get_constituent_rollups   (public.crm_constituent_rollups view)
 *   - stage_crm_duplicate_merge (staged write; fail-closed on Edge)
 *
 * ZERO-PII BOUNDARY: Never queries `people` or confidential survivor/case
 * tables; never returns personal email, phone, street address, or restricted rows.
 */

import { clampLimit, fmtDate, toNumber } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';
import {
  asRecord,
  asString,
  CRM_ROLLUP_FILTER_COLUMNS,
  CRM_ROLLUP_SELECT_COLUMNS,
  isSafeActiveRow,
  LIMIT_50_PARAM,
  makeBackboneCap,
} from './backboneShared.ts';

const CRM_ORG_SELECT =
  'id, name, organization_kind, ein, website, address_city, address_state, parent_organization_id, linked_principal_id, tags, updated_at, deleted_at';

const listCrmOrganizationsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId!;
  const limit = clampLimit(args.limit, 1, 50, 20);
  const kindFilter = asString(args.organization_kind)?.toLowerCase() ?? null;
  const queryText = asString(args.query)?.toLowerCase() ?? null;

  let query = ctx.db
    .from('crm_organizations')
    .select(CRM_ORG_SELECT)
    .eq('nonprofit_id', nonprofitId)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (kindFilter) query = query.eq('organization_kind', kindFilter);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to list CRM organizations' };

  const organizations = (Array.isArray(data) ? data.map(asRecord) : [])
    .filter(isSafeActiveRow)
    .filter((row) => {
      if (!queryText) return true;
      return (
        (asString(row.name) ?? '').toLowerCase().includes(queryText) ||
        (asString(row.ein) ?? '').toLowerCase().includes(queryText)
      );
    })
    .slice(0, limit)
    .map((row) => ({
      id: String(row.id ?? ''),
      name: asString(row.name) ?? 'Unnamed organization',
      organizationKind: asString(row.organization_kind) ?? 'other',
      ein: asString(row.ein),
      website: asString(row.website),
      city: asString(row.address_city),
      state: asString(row.address_state),
      parentOrganizationId: asString(row.parent_organization_id),
      linkedPrincipalId: asString(row.linked_principal_id),
      tags: Array.isArray(row.tags)
        ? row.tags.filter((t): t is string => typeof t === 'string')
        : [],
      updatedAt: fmtDate(asString(row.updated_at)),
    }));

  return {
    ok: true,
    data: { count: organizations.length, organizations },
    provenance: {
      source: 'crm_organizations',
      sourceId: nonprofitId,
      asOf: new Date().toISOString(),
    },
  };
};

const DONATION_CREDITS_SELECT =
  'id, donation_id, credit_type, credit_reason, crm_contact_id, crm_organization_id, match_parent_donation_id, amount, currency, created_at, deleted_at';

const listDonationCreditsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId!;
  const limit = clampLimit(args.limit, 1, 50, 25);
  const creditType = asString(args.credit_type)?.toLowerCase() ?? null;
  const donationId = asString(args.donation_id);

  let query = ctx.db
    .from('donation_credits')
    .select(DONATION_CREDITS_SELECT)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (creditType === 'hard' || creditType === 'soft') query = query.eq('credit_type', creditType);
  if (donationId) query = query.eq('donation_id', donationId);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to list donation credits' };

  const credits = (Array.isArray(data) ? data.map(asRecord) : [])
    .filter(isSafeActiveRow)
    .slice(0, limit)
    .map((row) => ({
      id: String(row.id ?? ''),
      donationId: String(row.donation_id ?? ''),
      creditType: asString(row.credit_type) ?? 'hard',
      creditReason: asString(row.credit_reason) ?? 'direct',
      crmContactId: asString(row.crm_contact_id),
      crmOrganizationId: asString(row.crm_organization_id),
      matchParentDonationId: asString(row.match_parent_donation_id),
      amount: toNumber(row.amount, 0),
      currency: asString(row.currency) ?? 'USD',
      createdAt: fmtDate(asString(row.created_at)),
    }));

  const hardTotal = credits
    .filter((c) => c.creditType === 'hard')
    .reduce((s, c) => s + c.amount, 0);
  const softTotal = credits
    .filter((c) => c.creditType === 'soft')
    .reduce((s, c) => s + c.amount, 0);

  return {
    ok: true,
    data: { count: credits.length, hardTotal, softTotal, credits },
    provenance: {
      source: 'donation_credits',
      sourceId: nonprofitId,
      asOf: new Date().toISOString(),
    },
  };
};

const CRM_PLEDGES_SELECT =
  'id, crm_contact_id, crm_organization_id, pledge_title, total_amount, currency, pledged_date, expected_fulfillment_date, status, fund_name, campaign_name, restriction_type, is_conditional, deleted_at';

const listCrmPledgesHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId!;
  const limit = clampLimit(args.limit, 1, 50, 25);
  const statusFilter = asString(args.status)?.toLowerCase() ?? null;

  let query = ctx.db
    .from('crm_pledges')
    .select(CRM_PLEDGES_SELECT)
    .eq('nonprofit_id', nonprofitId)
    .order('pledged_date', { ascending: false })
    .limit(limit);
  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to list CRM pledges' };

  const pledges = (Array.isArray(data) ? data.map(asRecord) : [])
    .filter(isSafeActiveRow)
    .slice(0, limit)
    .map((row) => ({
      id: String(row.id ?? ''),
      crmContactId: asString(row.crm_contact_id),
      crmOrganizationId: asString(row.crm_organization_id),
      pledgeTitle: asString(row.pledge_title) ?? 'Untitled pledge',
      totalAmount: toNumber(row.total_amount, 0),
      currency: asString(row.currency) ?? 'USD',
      pledgedDate: fmtDate(asString(row.pledged_date)),
      expectedFulfillmentDate: fmtDate(asString(row.expected_fulfillment_date)),
      status: asString(row.status) ?? 'active',
      fundName: asString(row.fund_name),
      campaignName: asString(row.campaign_name),
      restrictionType: asString(row.restriction_type) ?? 'unrestricted',
      isConditional: row.is_conditional === true,
    }));

  const totalPledged = pledges.reduce((sum, p) => sum + p.totalAmount, 0);
  return {
    ok: true,
    data: { count: pledges.length, totalPledged, pledges },
    provenance: { source: 'crm_pledges', sourceId: nonprofitId, asOf: new Date().toISOString() },
  };
};

const getConstituentRollupsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId!;
  const limit = clampLimit(args.limit, 1, 50, 20);
  const contactId = asString(args.crm_contact_id);

  let query = ctx.db
    .from('crm_constituent_rollups')
    .select(CRM_ROLLUP_SELECT_COLUMNS)
    .eq(CRM_ROLLUP_FILTER_COLUMNS.nonprofitId, nonprofitId)
    .order(CRM_ROLLUP_FILTER_COLUMNS.influenceTotal, { ascending: false })
    .limit(limit);
  if (contactId) query = query.eq(CRM_ROLLUP_FILTER_COLUMNS.contactId, contactId);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to read constituent rollups' };

  const rollups = (Array.isArray(data) ? data.map(asRecord) : [])
    .filter(isSafeActiveRow)
    .slice(0, limit)
    .map((row) => ({
      crmContactId: String(row.crm_contact_id ?? ''),
      entityType: asString(row.entity_type) ?? 'individual',
      directGiftCount: toNumber(row.direct_gift_count, 0),
      directHardTotal: toNumber(row.direct_hard_total, 0),
      ledgerHardCreditTotal: toNumber(row.ledger_hard_credit_total, 0),
      softCreditTotal: toNumber(row.soft_credit_total, 0),
      softCreditCount: toNumber(row.soft_credit_count, 0),
      combinedInfluenceTotal: toNumber(row.combined_influence_total, 0),
      largestGiftAmount:
        row.largest_gift_amount == null ? null : toNumber(row.largest_gift_amount, 0),
      firstGiftDate: fmtDate(asString(row.first_gift_date)),
      lastGiftDate: fmtDate(asString(row.last_gift_date)),
      activePledgeTotal: toNumber(row.active_pledge_total, 0),
      pledgePaidTotal: toNumber(row.pledge_paid_total, 0),
      openPledgeBalance: toNumber(row.open_pledge_balance, 0),
      activeAffiliationCount: toNumber(row.active_affiliation_count, 0),
      primaryOrganizationId: asString(row.primary_organization_id),
    }));

  return {
    ok: true,
    data: { count: rollups.length, piiRedacted: true, rollups },
    provenance: {
      source: 'crm_constituent_rollups',
      sourceId: nonprofitId,
      asOf: new Date().toISOString(),
    },
  };
};

const stageCrmDuplicateMergeHandler: CapabilityHandler = (args, _ctx) => {
  const entityKind = asString(args.entity_kind)?.toLowerCase() ?? '';
  const survivorId = asString(args.survivor_id) ?? '';
  const mergedId = asString(args.merged_id) ?? '';
  if (entityKind !== 'contact' && entityKind !== 'organization') {
    return Promise.resolve({
      ok: false,
      error:
        'Duplicate merge supports CRM contact or organization records only, never people/case records.',
    });
  }
  if (!survivorId || !mergedId || survivorId === mergedId) {
    return Promise.resolve({
      ok: false,
      error: 'survivor_id and merged_id must be distinct non-empty CRM record ids.',
    });
  }
  return Promise.resolve({
    ok: false,
    error:
      'CRM duplicate merge is staged for human approval only. Confirm in the CRM Dedupe queue; ' +
      'direct Edge execution is disabled.',
  });
};

export const BACKBONE_CRM_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'list_crm_organizations',
    description:
      'List non-PII institutional CRM accounts (foundations, corporations, DAFs, households) ' +
      'scoped to the active nonprofit workspace.',
    access: 'read',
    domain: 'donors',
    properties: {
      organization_kind: {
        type: 'string',
        description: 'Optional kind filter (foundation, corporation, daf).',
      },
      query: { type: 'string', description: 'Optional case-insensitive name or EIN substring.' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Non-PII CRM organization accounts.',
    outputFields: { count: { type: 'number' }, organizations: { type: 'array' } },
    requiredEntities: ['donations'],
    handler: listCrmOrganizationsHandler,
    tags: ['backbone', 'crm', 'donors', 'organizations'],
  }),
  makeBackboneCap({
    name: 'list_donation_credits',
    description:
      'List hard and soft donation credit ledger entries (including DAF advisor and match parent links) ' +
      'with sample totals and zero personal contact PII.',
    access: 'read',
    domain: 'donors',
    properties: {
      credit_type: {
        type: 'string',
        description: 'Optional filter: hard or soft.',
        enum: ['hard', 'soft'],
      },
      donation_id: { type: 'string', description: 'Optional donation UUID.' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Hard and soft donation credit ledger entries.',
    outputFields: {
      count: { type: 'number' },
      hardTotal: { type: 'number' },
      softTotal: { type: 'number' },
      credits: { type: 'array' },
    },
    requiredEntities: ['donations'],
    handler: listDonationCreditsHandler,
    tags: ['backbone', 'crm', 'donors', 'credits'],
  }),
  makeBackboneCap({
    name: 'list_crm_pledges',
    description:
      'List workspace donor pledges, multi-year commitments, restriction types, and fulfillment dates.',
    access: 'read',
    domain: 'donors',
    properties: {
      status: {
        type: 'string',
        description: 'Optional status filter (active, partially_fulfilled, fulfilled).',
      },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Workspace CRM pledges with totals.',
    outputFields: {
      count: { type: 'number' },
      totalPledged: { type: 'number' },
      pledges: { type: 'array' },
    },
    requiredEntities: ['donations'],
    handler: listCrmPledgesHandler,
    tags: ['backbone', 'crm', 'donors', 'pledges'],
  }),
  makeBackboneCap({
    name: 'get_constituent_rollups',
    description:
      'Read zero-PII constituent giving rollups (hard/soft credits, combined influence, open pledge balances, ' +
      'affiliations). Never returns names, emails, phones, or restricted beneficiary/survivor records.',
    access: 'read',
    domain: 'donors',
    properties: {
      crm_contact_id: { type: 'string', description: 'Optional CRM contact UUID.' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Zero-PII constituent rollup metrics.',
    outputFields: {
      count: { type: 'number' },
      piiRedacted: { type: 'boolean' },
      rollups: { type: 'array' },
    },
    requiredEntities: ['donations'],
    handler: getConstituentRollupsHandler,
    tags: ['backbone', 'crm', 'donors', 'rollups'],
  }),
]);

export const BACKBONE_CRM_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'stage_crm_duplicate_merge',
    description:
      'Stage a CRM duplicate merge proposal (contact or organization) for human review and approval. ' +
      'Never executes directly and never touches restricted people or survivor records.',
    access: 'write',
    domain: 'donors',
    properties: {
      entity_kind: {
        type: 'string',
        description: 'contact or organization.',
        enum: ['contact', 'organization'],
      },
      survivor_id: { type: 'string', description: 'Surviving CRM record UUID.' },
      merged_id: { type: 'string', description: 'Duplicate CRM record UUID to merge.' },
      reason: { type: 'string', description: 'Optional rationale for the merge.' },
    },
    required: ['entity_kind', 'survivor_id', 'merged_id'],
    outputDescription: 'Staged duplicate merge proposal.',
    outputFields: { staged: { type: 'boolean' }, entityKind: { type: 'string' } },
    requiredEntities: ['donations'],
    handler: stageCrmDuplicateMergeHandler,
    tags: ['backbone', 'crm', 'donors', 'dedupe', 'staged-write'],
  }),
]);

export const BACKBONE_CRM_CAPABILITIES: readonly Capability[] = Object.freeze([
  ...BACKBONE_CRM_READ_CAPABILITIES,
  ...BACKBONE_CRM_WRITE_CAPABILITIES,
]);
