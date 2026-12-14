/**
 * Read-coverage capabilities (S3b): three additional `access: 'read'`,
 * `scope: 'workspace'` capabilities that extend the aware loop's in-turn read
 * surface to the last three workspace activities without a dynamic read verb:
 *
 *   list_active_campaigns: the org's fundraising campaigns (campaigns)
 *   list_team_members:     the staff roster who run the org (nonprofit_team)
 *   list_volunteers:       the volunteer CRM roster (volunteer_people)
 *
 * Defined in a sibling module rather than appended to catalog.ts (which is
 * already well over the 400-line cap) following the writeCapabilities.ts
 * precedent: catalog.ts spreads READ_COVERAGE_CAPABILITIES into the frozen
 * CAPABILITY_CATALOG, so the registry, resolution, scope backstop, and adapters
 * all pick the three up with no further change.
 *
 * SECURITY: every handler is tenant-scoped. Each read is constrained by
 * `.eq('nonprofit_id', ctx.nonprofitId!)`, and invoke() has already rejected a
 * null nonprofitId for these workspace-scope capabilities (resolve.ts), so a
 * cross-tenant or null-workspace read can never return rows. The service-role
 * db bypasses RLS by design; tenant isolation is enforced in application code,
 * exactly as every existing P0 workspace read verb does.
 *
 * PII: these reads NEVER project raw PII. The team roster excludes salary,
 * phone, linkedin_url, bio, and alert preferences; the volunteer roster excludes
 * email, phone, address, city/state/zip, notes, and custom fields, and reduces
 * the surname to a single initial. Only the non-PII allowlist below is surfaced.
 *
 * All three map to COARSE framing sources in the turn retrieval set
 * (`citation: null`): there is no row-addressable PhilV3Citation kind for
 * campaigns, team, or volunteers, so the model can surface the data as context
 * but cannot forge a typed citation for it. This keeps the turn verifier honest
 * by construction.
 *
 * No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, fmtDate, toNumber } from './helpers.ts';
import { resolveSliceCoverage } from './programTotals.ts';

// ─── Helpers (local to this module) ─────────────────────────────────────

/** Statuses treated as not-active for campaigns (excluded by default). */
const ARCHIVED_CAMPAIGN_STATUSES = new Set(['archived', 'deleted', 'cancelled', 'canceled']);

/** Cap on a free-text summary field so a fat row cannot blow the context budget. */
const SUMMARY_MAX = 280;

/** Bound a free-text value to SUMMARY_MAX without an ellipsis character. */
const boundText = (value: unknown, max = SUMMARY_MAX): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
};

/** Read a string field from an unknown row, falling back when absent or blank. */
const readText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** Coerce a text[] column into a bounded array of trimmed strings. */
const readStringArray = (value: unknown, max = 25): string[] => {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    out.push(trimmed);
    if (out.length >= max) break;
  }
  return out;
};

/**
 * Reduce a `(first_name, last_name)` pair to a privacy-preserving display name:
 * the first name plus a single last initial (never the full surname, never an
 * email). Returns 'Volunteer' when no first name is present.
 */
const volunteerDisplayName = (firstRaw: unknown, lastRaw: unknown): string => {
  const first = readText(firstRaw);
  if (!first) return 'Volunteer';
  const last = readText(lastRaw);
  const initial = last ? last.charAt(0).toUpperCase() : '';
  return initial.length > 0 ? `${first} ${initial}.` : first;
};

// ─── 1. list_active_campaigns (workspace, read) ─────────────────────────

const listActiveCampaignsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 10, 5);
  const statusFilter =
    typeof args.status === 'string' && args.status.trim().length > 0
      ? args.status.trim().toLowerCase()
      : null;

  const { data, error } = await ctx.db
    .from('campaigns')
    .select(
      'id, name, status, campaign_type, goal, raised, donor_count, start_date, end_date, description, updated_at',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) return { ok: false, error: error.message || 'Failed to load campaigns' };

  const rows = Array.isArray(data) ? data : [];
  const campaigns = rows
    .map((row) => row as Record<string, unknown>)
    .filter((r) => {
      const status = (readText(r.status) ?? 'draft').toLowerCase();
      if (ARCHIVED_CAMPAIGN_STATUSES.has(status)) return false;
      if (statusFilter && status !== statusFilter) return false;
      return true;
    })
    .map((r) => ({
      id: String(r.id ?? ''),
      name: readText(r.name) ?? 'Untitled campaign',
      status: readText(r.status) ?? 'draft',
      campaignType: readText(r.campaign_type),
      goal: toNumber(r.goal, 0),
      raised: toNumber(r.raised, 0),
      donorCount: toNumber(r.donor_count, 0),
      startDate: fmtDate(r.start_date as string | null),
      endDate: fmtDate(r.end_date as string | null),
      summary: boundText(r.description),
      updatedAt: readText(r.updated_at),
    }));

  const filters = statusFilter
    ? { eq: [['status', statusFilter]] as const }
    : { neq: [...ARCHIVED_CAMPAIGN_STATUSES].map((s) => ['status', s] as const) };
  const slice = await resolveSliceCoverage(ctx, 'campaigns', {
    returnedCount: campaigns.length,
    rawFetchedCount: statusFilter && ARCHIVED_CAMPAIGN_STATUSES.has(statusFilter) ? 0 : rows.length,
    limit,
    authoritativeTotalTool: 'get_giving_summary',
    filters,
  });

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, ...slice, campaigns },
    provenance: { source: 'campaigns', asOf: new Date().toISOString() },
  };
};

const listActiveCampaigns: Capability = {
  name: 'list_active_campaigns',
  description:
    "Use when the user asks about THIS nonprofit's fundraising campaigns: current " +
    'campaigns, how much a campaign has raised against its goal, or the campaign list. ' +
    'Returns non-archived campaigns with id, name, status, campaignType, goal, raised, ' +
    'donorCount, startDate, endDate, summary. Do NOT use for one-off events (use ' +
    'list_recent_events) or for grants (use list_open_grants).',
  access: 'read',
  scope: 'workspace',
  domain: 'campaigns',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum campaigns to return (1-10). Default 5.',
        minimum: 1,
        maximum: 10,
      },
      status: {
        type: 'string',
        description:
          'Optional case-insensitive status filter (e.g. "active", "draft"). ' +
          'An unknown value simply returns no rows.',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'List of the workspace fundraising campaigns.',
    fields: { count: { type: 'number' }, campaigns: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['campaigns'], requiresAuth: true },
  handler: listActiveCampaignsHandler,
  tags: ['campaigns', 'fundraising'],
};

// ─── 2. list_team_members (workspace, read) ─────────────────────────────

const listTeamMembersHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);

  // NON-PII projection only: salary, phone, linkedin_url, bio, sms_opt_in, and
  // alert_preferences are deliberately NOT selected.
  const { data, error } = await ctx.db
    .from('nonprofit_team')
    .select('id, role, job_title, department, status, is_public, proposed_position, order_index')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .order('order_index', { ascending: true, nullsFirst: false })
    .limit(limit);

  if (error) return { ok: false, error: error.message || 'Failed to load team' };

  const rows = Array.isArray(data) ? data : [];
  const teamMembers = rows.map((row) => {
    const r = row as Record<string, unknown>;
    // No personal name is read: nonprofit_team has no name column and the joined
    // profiles row is PII out of allowlist. The label is the role/title only.
    const name =
      readText(r.job_title) ?? readText(r.proposed_position) ?? readText(r.role) ?? 'Team member';
    return {
      id: String(r.id ?? ''),
      name,
      role: readText(r.role) ?? 'staff',
      jobTitle: readText(r.job_title),
      department: readText(r.department),
      status: readText(r.status) ?? 'active',
      isPublic: Boolean(r.is_public),
      sourceSystem: readText(r.roster_source),
    };
  });

  const slice = await resolveSliceCoverage(ctx, 'nonprofit_team', {
    returnedCount: teamMembers.length,
    rawFetchedCount: rows.length,
    limit,
    authoritativeTotalTool: null,
  });

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, ...slice, teamMembers },
    provenance: { source: 'nonprofit_team', asOf: new Date().toISOString() },
  };
};

const listTeamMembers: Capability = {
  name: 'list_team_members',
  description:
    "Use when the user asks who is on THIS nonprofit's staff team: the roster of people " +
    'who run the organization, their roles, titles, or departments. Returns id, name ' +
    '(a role or title label, not a personal name), role, jobTitle, department, status, ' +
    'isPublic. Does NOT return salary, phone, or other personal contact details, and does ' +
    'NOT cover volunteers (use list_volunteers).',
  access: 'read',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum team members to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'List of the workspace staff roster (non-PII fields only).',
    fields: { count: { type: 'number' }, teamMembers: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['team'], requiresAuth: true },
  handler: listTeamMembersHandler,
  tags: ['team', 'roster'],
};

// ─── 3. list_volunteers (workspace, read) ───────────────────────────────

const listVolunteersHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const statusFilter =
    typeof args.status === 'string' && args.status.trim().length > 0
      ? args.status.trim().toLowerCase()
      : null;

  // NON-PII projection only: email, phone, address, city, state, zip, notes, and
  // custom_fields are deliberately NOT selected. last_name is read only to derive
  // a single initial (never surfaced in full).
  const { data, error } = await ctx.db
    .from('volunteer_people')
    .select(
      'id, first_name, last_name, role, status, skills, total_hours, total_events, start_date, updated_at',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) return { ok: false, error: error.message || 'Failed to load volunteers' };

  const rows = Array.isArray(data) ? data : [];
  const volunteers = rows
    .map((row) => row as Record<string, unknown>)
    .filter((r) => !statusFilter || (readText(r.status) ?? 'active').toLowerCase() === statusFilter)
    .map((r) => ({
      id: String(r.id ?? ''),
      name: volunteerDisplayName(r.first_name, r.last_name),
      role: readText(r.role),
      status: readText(r.status) ?? 'active',
      skills: readStringArray(r.skills),
      totalHours: toNumber(r.total_hours, 0),
      totalEvents: toNumber(r.total_events, 0),
      startDate: fmtDate(r.start_date as string | null),
      sourceSystem: readText(r.source),
      updatedAt: readText(r.updated_at),
    }));

  const slice = await resolveSliceCoverage(ctx, 'volunteer_people', {
    returnedCount: volunteers.length,
    rawFetchedCount: rows.length,
    limit,
    authoritativeTotalTool: null,
    filters: statusFilter ? { eq: [['status', statusFilter]] } : undefined,
  });

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, ...slice, volunteers },
    provenance: { source: 'volunteer_people', asOf: new Date().toISOString() },
  };
};

const listVolunteers: Capability = {
  name: 'list_volunteers',
  description:
    "Use when the user asks about THIS nonprofit's volunteers: who volunteers, their " +
    'roles, skills, or hours contributed. Returns id, name (first name plus a last ' +
    'initial only), role, status, skills, totalHours, totalEvents, startDate. Does NOT ' +
    'return email, phone, address, or other personal contact details, and does NOT cover ' +
    'paid staff (use list_team_members).',
  access: 'read',
  scope: 'workspace',
  domain: 'team',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum volunteers to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
      status: {
        type: 'string',
        description:
          'Optional case-insensitive status filter (e.g. "active", "inactive"). ' +
          'An unknown value simply returns no rows.',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'List of the workspace volunteer roster (non-PII fields only).',
    fields: { count: { type: 'number' }, volunteers: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['team'], requiresAuth: true },
  handler: listVolunteersHandler,
  tags: ['team', 'volunteers'],
};

/**
 * The read-coverage capabilities (campaigns, team roster, volunteer roster).
 * Spread into CAPABILITY_CATALOG by catalog.ts.
 */
export const READ_COVERAGE_CAPABILITIES: readonly Capability[] = Object.freeze([
  listActiveCampaigns,
  listTeamMembers,
  listVolunteers,
]);
