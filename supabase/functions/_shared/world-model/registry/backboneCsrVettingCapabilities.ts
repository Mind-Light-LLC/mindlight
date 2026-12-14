/**
 * Backbone Corporate CSR, Email Drop, and Live Vetting capabilities.
 *
 *   - list_corporate_employee_roster   (public.corporate_employee_roster, zero-PII)
 *   - list_corporate_match_requests    (public.corporate_match_requests)
 *   - list_corporate_payout_batches    (public.corporate_payout_batches)
 *   - list_corporate_volunteer_logs    (public.corporate_volunteer_logs)
 *   - list_connector_email_drops       (public.connector_email_drops, no token_hash)
 *   - check_nonprofit_vetting_standing (live IRS + CA AB 488 + OFAC SDN fail-closed)
 *   - stage_corporate_payout_batch     (staged write; fail-closed on Edge)
 *
 * ZERO-PII BOUNDARY: Never queries `people` or confidential survivor/case
 * tables; never selects `work_email_hash`, `external_employee_id`, or `token_hash`.
 */

import { clampLimit, fmtDate, toNumber } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';
import {
  asRecord,
  asString,
  centsToUsd,
  evaluateVettingAttestations,
  extractSafeRows,
  LIMIT_50_PARAM,
  makeBackboneCap,
  normalizeEinDigits,
} from './backboneShared.ts';

const listCorporateEmployeeRosterHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 25);
  const principalId = asString(args.corporate_principal_id) ?? ctx.nonprofitId!;
  const department = asString(args.department);
  let query = ctx.db
    .from('corporate_employee_roster')
    .select(
      'id, corporate_principal_id, department, office_location, employment_status, annual_match_cap_override_cents, annual_match_used_cents, annual_volunteer_hours_logged, deleted_at',
    )
    .eq('corporate_principal_id', principalId)
    .order('annual_match_used_cents', { ascending: false })
    .limit(limit);
  if (department) query = query.eq('department', department);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list corporate employee roster' };

  const members = extractSafeRows(data, limit).map((row) => ({
    rosterId: String(row.id ?? ''),
    department: asString(row.department),
    officeLocation: asString(row.office_location),
    employmentStatus: asString(row.employment_status) ?? 'active',
    annualMatchCapOverrideUsd:
      row.annual_match_cap_override_cents == null
        ? null
        : centsToUsd(toNumber(row.annual_match_cap_override_cents, 0)),
    annualMatchUsedUsd: centsToUsd(toNumber(row.annual_match_used_cents, 0)),
    annualVolunteerHoursLogged: toNumber(row.annual_volunteer_hours_logged, 0),
  }));
  return {
    ok: true,
    data: { count: members.length, piiRedacted: true, members },
    provenance: {
      source: 'corporate_employee_roster',
      sourceId: principalId,
      asOf: new Date().toISOString(),
    },
  };
};

const listCorporateMatchRequestsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 25);
  const principalId = asString(args.corporate_principal_id);
  const statusFilter = asString(args.status)?.toLowerCase() ?? null;
  let query = ctx.db
    .from('corporate_match_requests')
    .select(
      'id, corporate_principal_id, nonprofit_id, payout_batch_id, donation_date, employee_donation_cents, requested_match_cents, approved_match_cents, match_ratio_applied, receipt_verified, ab488_verified, status, deleted_at',
    )
    .order('donation_date', { ascending: false })
    .limit(limit);
  query = principalId
    ? query.eq('corporate_principal_id', principalId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);
  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list corporate match requests' };

  const requests = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    corporatePrincipalId: String(row.corporate_principal_id ?? ''),
    nonprofitId: String(row.nonprofit_id ?? ''),
    payoutBatchId: asString(row.payout_batch_id),
    donationDate: fmtDate(asString(row.donation_date)),
    employeeDonationUsd: centsToUsd(toNumber(row.employee_donation_cents, 0)),
    requestedMatchUsd: centsToUsd(toNumber(row.requested_match_cents, 0)),
    approvedMatchUsd:
      row.approved_match_cents == null ? null : centsToUsd(toNumber(row.approved_match_cents, 0)),
    matchRatioApplied: toNumber(row.match_ratio_applied, 1),
    receiptVerified: row.receipt_verified === true,
    ab488Verified: row.ab488_verified === true,
    status: asString(row.status) ?? 'submitted',
  }));
  return {
    ok: true,
    data: { count: requests.length, requests },
    provenance: {
      source: 'corporate_match_requests',
      sourceId: principalId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listCorporatePayoutBatchesHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 20);
  const principalId = asString(args.corporate_principal_id);
  const statusFilter = asString(args.status)?.toLowerCase() ?? null;
  let query = ctx.db
    .from('corporate_payout_batches')
    .select(
      'id, corporate_principal_id, nonprofit_id, batch_reference, period_start, period_end, total_amount_cents, item_count, payment_rail, status, ab488_batch_verified, approved_at, settled_at, deleted_at',
    )
    .order('period_end', { ascending: false })
    .limit(limit);
  query = principalId
    ? query.eq('corporate_principal_id', principalId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);
  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list corporate payout batches' };

  const batches = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    corporatePrincipalId: String(row.corporate_principal_id ?? ''),
    nonprofitId: asString(row.nonprofit_id),
    batchReference: asString(row.batch_reference) ?? 'UNSET',
    periodStart: fmtDate(asString(row.period_start)),
    periodEnd: fmtDate(asString(row.period_end)),
    totalAmountUsd: centsToUsd(toNumber(row.total_amount_cents, 0)),
    itemCount: toNumber(row.item_count, 0),
    paymentRail: asString(row.payment_rail) ?? 'ach',
    status: asString(row.status) ?? 'draft',
    ab488BatchVerified: row.ab488_batch_verified === true,
    approvedAt: fmtDate(asString(row.approved_at)),
    settledAt: fmtDate(asString(row.settled_at)),
  }));
  return {
    ok: true,
    data: { count: batches.length, batches },
    provenance: {
      source: 'corporate_payout_batches',
      sourceId: principalId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listCorporateVolunteerLogsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 25);
  const principalId = asString(args.corporate_principal_id);
  let query = ctx.db
    .from('corporate_volunteer_logs')
    .select(
      'id, corporate_principal_id, nonprofit_id, shift_hold_id, payout_batch_id, activity_date, activity_title, hours_logged, dollars_for_doers_cents, status, verified_at, approved_at, deleted_at',
    )
    .order('activity_date', { ascending: false })
    .limit(limit);
  query = principalId
    ? query.eq('corporate_principal_id', principalId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list corporate volunteer logs' };

  const logs = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    corporatePrincipalId: String(row.corporate_principal_id ?? ''),
    nonprofitId: String(row.nonprofit_id ?? ''),
    shiftHoldId: asString(row.shift_hold_id),
    payoutBatchId: asString(row.payout_batch_id),
    activityDate: fmtDate(asString(row.activity_date)),
    activityTitle: asString(row.activity_title) ?? 'Volunteer activity',
    hoursLogged: toNumber(row.hours_logged, 0),
    dollarsForDoersUsd: centsToUsd(toNumber(row.dollars_for_doers_cents, 0)),
    status: asString(row.status) ?? 'logged',
    verifiedAt: fmtDate(asString(row.verified_at)),
    approvedAt: fmtDate(asString(row.approved_at)),
  }));
  return {
    ok: true,
    data: { count: logs.length, totalHours: logs.reduce((s, l) => s + l.hoursLogged, 0), logs },
    provenance: {
      source: 'corporate_volunteer_logs',
      sourceId: principalId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listConnectorEmailDropsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 20);
  const principalId = asString(args.principal_id);
  let query = ctx.db
    .from('connector_email_drops')
    .select(
      'id, nonprofit_id, principal_id, token_prefix, drop_kind, label, allowed_sender_domains, is_active, last_received_at, received_count, expires_at, deleted_at',
    )
    .order('created_at', { ascending: false })
    .limit(limit);
  query = principalId
    ? query.eq('principal_id', principalId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to list connector email drops' };

  const drops = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    dropKind: asString(row.drop_kind) ?? 'general',
    label: asString(row.label) ?? 'Email drop',
    tokenPrefix: asString(row.token_prefix) ?? '',
    allowedSenderDomains: Array.isArray(row.allowed_sender_domains)
      ? row.allowed_sender_domains.filter((d): d is string => typeof d === 'string')
      : [],
    isActive: row.is_active === true,
    receivedCount: toNumber(row.received_count, 0),
    lastReceivedAt: fmtDate(asString(row.last_received_at)),
    expiresAt: fmtDate(asString(row.expires_at)),
  }));
  return {
    ok: true,
    data: { count: drops.length, drops },
    provenance: {
      source: 'connector_email_drops',
      sourceId: principalId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const checkNonprofitVettingStandingHandler: CapabilityHandler = async (args, ctx) => {
  const targetNonprofitId = asString(args.nonprofit_id) ?? ctx.nonprofitId!;
  let einNorm = normalizeEinDigits(asString(args.ein));

  if (!einNorm) {
    const npRes = await ctx.db
      .from('nonprofits')
      .select('id, ein, ein_norm')
      .eq('id', targetNonprofitId)
      .limit(1);
    if (npRes.error)
      return { ok: false, error: npRes.error.message || 'Failed to resolve nonprofit EIN' };
    const npRow =
      Array.isArray(npRes.data) && npRes.data.length > 0 ? asRecord(npRes.data[0]) : null;
    einNorm = normalizeEinDigits(asString(npRow?.ein_norm) ?? asString(npRow?.ein));
  }

  if (!einNorm) {
    return {
      ok: true,
      data: {
        verified: false,
        reason: 'unverified_ein',
        einNorm: null,
        irsGoodStanding: false,
        caAb488GoodStanding: false,
        ofacCleared: false,
      },
      provenance: {
        source: 'verification_attestations',
        sourceId: targetNonprofitId,
        asOf: new Date().toISOString(),
      },
    };
  }

  const attRes = await ctx.db
    .from('verification_attestations')
    .select('claim_type, claim_value, source, status, expires_at')
    .eq('ein_norm', einNorm)
    .eq('status', 'active')
    .limit(50);
  if (attRes.error)
    return { ok: false, error: attRes.error.message || 'Failed to read attestations' };

  const verdict = evaluateVettingAttestations(einNorm, attRes.data);
  return {
    ok: true,
    data: { ...verdict },
    provenance: {
      source: 'verification_attestations',
      sourceId: einNorm,
      asOf: new Date().toISOString(),
    },
  };
};

const stageCorporatePayoutBatchHandler: CapabilityHandler = (args, _ctx) => {
  if (!asString(args.batch_id)) {
    return Promise.resolve({ ok: false, error: 'batch_id is required to stage a payout batch.' });
  }
  return Promise.resolve({
    ok: false,
    error:
      'Corporate CSR payout batch release is staged for human approver sign-off and ' +
      'server-side AB 488 / OFAC verification only; direct Edge execution is disabled.',
  });
};

const CORP_ID_PARAM = {
  type: 'string' as const,
  description: 'Optional corporate principal UUID.',
};

export const BACKBONE_CSR_VETTING_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'list_corporate_employee_roster',
    description:
      'List zero-PII corporate CSR roster metrics (department, match caps, match used, VTO hours). ' +
      'Never returns names, emails, email hashes, or external employee IDs.',
    access: 'read',
    domain: 'team',
    properties: {
      corporate_principal_id: CORP_ID_PARAM,
      department: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Zero-PII corporate employee CSR participation metrics.',
    outputFields: {
      count: { type: 'number' },
      piiRedacted: { type: 'boolean' },
      members: { type: 'array' },
    },
    handler: listCorporateEmployeeRosterHandler,
    tags: ['backbone', 'corporate', 'csr', 'roster'],
  }),
  makeBackboneCap({
    name: 'list_corporate_match_requests',
    description: 'List employee gift matching requests, receipt verification, and CA AB 488 flags.',
    access: 'read',
    domain: 'finance',
    properties: {
      corporate_principal_id: CORP_ID_PARAM,
      status: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Corporate match requests.',
    outputFields: { count: { type: 'number' }, requests: { type: 'array' } },
    handler: listCorporateMatchRequestsHandler,
    tags: ['backbone', 'corporate', 'csr', 'matching'],
  }),
  makeBackboneCap({
    name: 'list_corporate_payout_batches',
    description: 'List corporate CSR payout batches, payment rails, and AB 488 batch verification.',
    access: 'read',
    domain: 'finance',
    properties: {
      corporate_principal_id: CORP_ID_PARAM,
      status: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Corporate CSR payout batches.',
    outputFields: { count: { type: 'number' }, batches: { type: 'array' } },
    handler: listCorporatePayoutBatchesHandler,
    tags: ['backbone', 'corporate', 'csr', 'payouts'],
  }),
  makeBackboneCap({
    name: 'list_corporate_volunteer_logs',
    description: 'List corporate VTO and Dollars-for-Doers volunteer hour logs.',
    access: 'read',
    domain: 'events',
    properties: { corporate_principal_id: CORP_ID_PARAM, limit: LIMIT_50_PARAM },
    outputDescription: 'Corporate volunteer logs.',
    outputFields: {
      count: { type: 'number' },
      totalHours: { type: 'number' },
      logs: { type: 'array' },
    },
    handler: listCorporateVolunteerLogsHandler,
    tags: ['backbone', 'corporate', 'csr', 'volunteers'],
  }),
  makeBackboneCap({
    name: 'list_connector_email_drops',
    description:
      'List inbound connector email drop inboxes for receipts, grant notices, or payout reports. ' +
      'Never exposes raw tokens or token hashes.',
    access: 'read',
    domain: 'general',
    properties: { principal_id: { type: 'string' }, limit: LIMIT_50_PARAM },
    outputDescription: 'Connector email drop metadata (token hashes redacted).',
    outputFields: { count: { type: 'number' }, drops: { type: 'array' } },
    handler: listConnectorEmailDropsHandler,
    tags: ['backbone', 'connectors', 'email-drops'],
  }),
  makeBackboneCap({
    name: 'check_nonprofit_vetting_standing',
    description:
      'Verify live IRS 501(c)(3), California AG AB 488 good standing, and US Treasury OFAC SDN ' +
      'screening from authoritative verification attestations. Always fails closed.',
    access: 'read',
    domain: 'grants',
    properties: { nonprofit_id: { type: 'string' }, ein: { type: 'string' } },
    outputDescription: 'Fail-closed IRS, CA AB 488, and OFAC SDN standing verdict.',
    outputFields: {
      verified: { type: 'boolean' },
      reason: { type: 'string' },
      einNorm: { type: ['string', 'null'] },
      irsGoodStanding: { type: 'boolean' },
      caAb488GoodStanding: { type: 'boolean' },
      ofacCleared: { type: 'boolean' },
    },
    handler: checkNonprofitVettingStandingHandler,
    tags: ['backbone', 'vetting', 'ca-ab488', 'ofac-sdn'],
  }),
]);

export const BACKBONE_CSR_VETTING_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'stage_corporate_payout_batch',
    description:
      'Stage a corporate CSR payout batch for human approver sign-off and AB 488 / OFAC vetting. ' +
      'Never executes directly.',
    access: 'write',
    domain: 'finance',
    properties: {
      batch_id: { type: 'string', description: 'UUID of the corporate payout batch.' },
      payment_rail: {
        type: 'string',
        enum: ['ach', 'wire', 'check', 'every_org', 'daf_clearinghouse'],
      },
    },
    required: ['batch_id'],
    outputDescription: 'Staged corporate payout batch.',
    outputFields: { staged: { type: 'boolean' }, batchId: { type: 'string' } },
    handler: stageCorporatePayoutBatchHandler,
    tags: ['backbone', 'corporate', 'csr', 'payouts', 'staged-write'],
  }),
]);

export const BACKBONE_CSR_VETTING_CAPABILITIES: readonly Capability[] = Object.freeze([
  ...BACKBONE_CSR_VETTING_READ_CAPABILITIES,
  ...BACKBONE_CSR_VETTING_WRITE_CAPABILITIES,
]);
