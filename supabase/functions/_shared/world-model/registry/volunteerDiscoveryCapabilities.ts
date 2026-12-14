/**
 * Volunteer opportunity discovery capability across active Mind Light nonprofits.
 *
 * Serves Donors, Volunteers, Public Discovery, and MCP read callers from one
 * governed capability (`domain: 'programs'`, `scope: 'public'`, `access: 'read'`).
 * Strict TypeScript: no `any`, no em dashes.
 */

import {
  buildEveryOrgDonateLink,
  EVERY_ORG_DEFAULT_SUCCESS_URL,
  normalizeEveryOrgTarget,
} from '../../everyOrg/givingLink.ts';
import { clampLimit, fmtDate } from './helpers.ts';
import type { Capability, CapabilityContext, CapabilityHandler, ParameterDef } from './types.ts';

export interface VolunteerDiscoveryItem {
  readonly opportunityId: string;
  readonly title: string;
  readonly description: string | null;
  readonly category: string | null;
  readonly nonprofitId: string;
  readonly organizationName: string;
  readonly ein: string | null;
  readonly location: string | null;
  readonly city: string | null;
  readonly state: string | null;
  readonly isVirtual: boolean;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly recurrence: string | null;
  readonly spotsOpen: number;
  readonly volunteersNeeded: number;
  readonly skillsNeeded: readonly string[];
  readonly requirements: string | null;
  readonly contactName: string | null;
  readonly contactEmail: string | null;
  readonly mapUrl: string;
  readonly everyOrgDonateUrl: string | null;
}

type OrgSummary = {
  id: string;
  name: string;
  ein: string | null;
  category: string | null;
  description: string | null;
  location: string | null;
  publicContextEnabled: boolean;
  status: string;
};

const STATE_PAIRS =
  'alabama:AL|alaska:AK|arizona:AZ|arkansas:AR|california:CA|colorado:CO|connecticut:CT|delaware:DE|florida:FL|georgia:GA|hawaii:HI|idaho:ID|illinois:IL|indiana:IN|iowa:IA|kansas:KS|kentucky:KY|louisiana:LA|maine:ME|maryland:MD|massachusetts:MA|michigan:MI|minnesota:MN|mississippi:MS|missouri:MO|montana:MT|nebraska:NE|nevada:NV|new hampshire:NH|new jersey:NJ|new mexico:NM|new york:NY|north carolina:NC|north dakota:ND|ohio:OH|oklahoma:OK|oregon:OR|pennsylvania:PA|rhode island:RI|south carolina:SC|south dakota:SD|tennessee:TN|texas:TX|utah:UT|vermont:VT|virginia:VA|washington:WA|west virginia:WV|wisconsin:WI|wyoming:WY|district of columbia:DC';

const US_STATE_CODES: Readonly<Record<string, string>> = Object.fromEntries(
  STATE_PAIRS.split('|').map((entry) => entry.split(':') as [string, string]),
);
const CODE_TO_STATE_NAME: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(US_STATE_CODES).map(([name, code]) => [code, name]),
);
const QUERY_STOP_WORDS = new Set(
  'a,an,and,at,for,from,help,helping,in,near,of,on,open,opportunities,opportunity,or,roles,role,shift,shifts,the,to,volunteer,volunteering,with'.split(
    ',',
  ),
);

const strOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

const stringArray = (v: unknown): string[] =>
  Array.isArray(v)
    ? v
        .filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
        .map((i) => i.trim())
    : [];

export function normalizeStateFilter(raw: string): {
  code: string | null;
  name: string | null;
  raw: string;
} {
  const upper = raw.trim().toUpperCase();
  const lower = raw.trim().toLowerCase();
  if (/^[A-Z]{2}$/.test(upper) && CODE_TO_STATE_NAME[upper]) {
    return { code: upper, name: CODE_TO_STATE_NAME[upper], raw: lower };
  }
  if (US_STATE_CODES[lower]) return { code: US_STATE_CODES[lower], name: lower, raw: lower };
  return { code: null, name: null, raw: lower };
}

function matchesState(
  stateFilter: string,
  rowState: string | null,
  rowLocation: string | null,
  orgLocation: string | null,
): boolean {
  const norm = normalizeStateFilter(stateFilter);
  const cs = (rowState ?? '').trim();
  if (cs) {
    if (norm.code && cs.toUpperCase() === norm.code) return true;
    if ((norm.name && cs.toLowerCase() === norm.name) || cs.toLowerCase() === norm.raw) return true;
  }
  for (const loc of [rowLocation, orgLocation].filter((v): v is string => Boolean(v))) {
    if (norm.code && new RegExp(`(?:,\\s*|\\b)${norm.code}\\b`, 'i').test(loc)) return true;
    if (norm.name && loc.toLowerCase().includes(norm.name)) return true;
    if (!norm.code && loc.toLowerCase().includes(norm.raw)) return true;
  }
  return false;
}

function matchesQuery(query: string, haystack: string): boolean {
  const lower = query.trim().toLowerCase();
  if (!lower || haystack.includes(lower)) return true;
  const tokens = lower.split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !QUERY_STOP_WORDS.has(t));
  return tokens.length === 0 || tokens.every((token) => haystack.includes(token));
}

async function loadActiveOrgsByIds(
  ctx: CapabilityContext,
  ids: readonly string[],
): Promise<Map<string, OrgSummary>> {
  const out = new Map<string, OrgSummary>();
  if (ids.length === 0) return out;
  const { data, error } = await ctx.db
    .from('nonprofits')
    .select('id, name, ein, category, description, location, public_context_enabled, status')
    .in('id', [...new Set(ids)]);
  if (error || !Array.isArray(data)) return out;
  for (const raw of data as Array<Record<string, unknown>>) {
    const id = strOrNull(raw.id);
    const status = (strOrNull(raw.status) ?? 'active').toLowerCase();
    if (!id || status === 'suspended') continue;
    out.set(id, {
      id,
      name: strOrNull(raw.name) ?? id,
      ein: strOrNull(raw.ein),
      category: strOrNull(raw.category),
      description: strOrNull(raw.description),
      location: strOrNull(raw.location),
      publicContextEnabled: raw.public_context_enabled === true,
      status,
    });
  }
  return out;
}

const VOL_SELECT =
  'id, nonprofit_id, title, description, category, location, city, state, is_virtual, start_date, end_date, recurrence, volunteers_needed, volunteers_filled, skills_needed, requirements, contact_name, contact_email, status';

export const discoverVolunteerOpportunitiesHandler: CapabilityHandler = async (args, ctx) => {
  const query = strOrNull(args.query);
  const city = strOrNull(args.city);
  const state = strOrNull(args.state);
  const isVirtual = typeof args.isVirtual === 'boolean' ? args.isVirtual : null;
  const category = strOrNull(args.category);
  const skill = strOrNull(args.skill);
  const explicitNonprofitId = strOrNull(args.nonprofitId);
  const includeFull = args.includeFull === true;
  const limit = clampLimit(args.limit, 1, 25, 10);

  let dbQuery = ctx.db.from('volunteer_opportunities').select(VOL_SELECT).eq('status', 'active');
  if (explicitNonprofitId) dbQuery = dbQuery.eq('nonprofit_id', explicitNonprofitId);
  if (isVirtual !== null) dbQuery = dbQuery.eq('is_virtual', isVirtual);

  const { data, error } = await dbQuery
    .order('start_date', { ascending: true, nullsFirst: false })
    .limit(100);
  if (error) return { ok: false, error: error.message || 'Failed to load volunteer opportunities' };

  const rawRows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
  const orgIds = rawRows
    .map((r) => strOrNull(r.nonprofit_id))
    .filter((id): id is string => Boolean(id));
  const orgMap = await loadActiveOrgsByIds(ctx, orgIds);
  const callerUserId = strOrNull(ctx.userId);
  const opportunities: VolunteerDiscoveryItem[] = [];

  for (const r of rawRows) {
    if (String(r.status ?? '').toLowerCase() !== 'active') continue;
    const org = orgMap.get(strOrNull(r.nonprofit_id) ?? '');
    if (!org) continue;
    const isSeated =
      ctx.callerScope !== 'public' && Boolean(ctx.nonprofitId) && org.id === ctx.nonprofitId;
    if (!isSeated && !org.publicContextEnabled) continue;

    const volunteersNeeded =
      typeof r.volunteers_needed === 'number' && Number.isFinite(r.volunteers_needed)
        ? Math.max(0, Math.floor(r.volunteers_needed))
        : 1;
    const volunteersFilled =
      typeof r.volunteers_filled === 'number' && Number.isFinite(r.volunteers_filled)
        ? Math.max(0, Math.floor(r.volunteers_filled))
        : 0;
    const spotsOpen = Math.max(0, volunteersNeeded - volunteersFilled);
    if (!includeFull && volunteersFilled >= volunteersNeeded) continue;

    const rowVirtual = Boolean(r.is_virtual);
    if (isVirtual !== null && rowVirtual !== isVirtual) continue;

    const rowCity = strOrNull(r.city);
    const rowState = strOrNull(r.state);
    const rowLocation = strOrNull(r.location);
    const cityBlob = [rowCity, rowLocation, org.location].filter(Boolean).join(' ').toLowerCase();
    if (city && !cityBlob.includes(city.toLowerCase())) continue;
    if (state && !matchesState(state, rowState, rowLocation, org.location)) continue;

    const rowCategory = strOrNull(r.category) ?? org.category;
    const catBlob = [r.category, org.category].filter(Boolean).join(' ').toLowerCase();
    if (category && !catBlob.includes(category.toLowerCase())) continue;

    const skillsNeeded = stringArray(r.skills_needed);
    const requirements = strOrNull(r.requirements);
    const skillBlob = [...skillsNeeded, requirements, strOrNull(r.description)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (skill && !skillBlob.includes(skill.toLowerCase())) continue;

    if (query) {
      const haystack = [
        strOrNull(r.title),
        strOrNull(r.description),
        rowCategory,
        skillBlob,
        org.name,
        org.category,
        org.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!matchesQuery(query, haystack)) continue;
    }

    const oppId = String(r.id ?? '');
    const einDigits = (org.ein ?? '').replace(/\D/g, '');
    const everyOrgDonateUrl =
      einDigits.length === 9
        ? buildEveryOrgDonateLink({
            identifier: normalizeEveryOrgTarget(org.ein, org.id, null),
            partnerDonationId: `ml_vol_${einDigits}_${oppId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'opp'}`,
            partnerMetadata: {
              source: 'volunteer_discovery',
              nonprofit_id: org.id,
              ...(callerUserId
                ? { donor_profile_id: callerUserId, mindlight_user_id: callerUserId }
                : {}),
            },
            successUrl: EVERY_ORG_DEFAULT_SUCCESS_URL,
          }).donateUrl
        : null;

    opportunities.push({
      opportunityId: oppId,
      title: strOrNull(r.title) ?? 'Volunteer Opportunity',
      description: strOrNull(r.description),
      category: rowCategory,
      nonprofitId: org.id,
      organizationName: org.name,
      ein: org.ein,
      location: rowLocation ?? org.location,
      city: rowCity,
      state: rowState,
      isVirtual: rowVirtual,
      startDate: fmtDate(r.start_date as string | null) || null,
      endDate: fmtDate(r.end_date as string | null) || null,
      recurrence: strOrNull(r.recurrence),
      spotsOpen,
      volunteersNeeded,
      skillsNeeded,
      requirements,
      contactName: strOrNull(r.contact_name),
      contactEmail: strOrNull(r.contact_email),
      mapUrl: `https://mindlight.studio/map?org=${encodeURIComponent(org.id)}`,
      everyOrgDonateUrl,
    });
    if (opportunities.length >= limit) break;
  }

  return {
    ok: true,
    data: { count: opportunities.length, opportunities },
    provenance: { source: 'volunteer_opportunities', asOf: new Date().toISOString() },
  };
};

const strProp = (description: string): ParameterDef => ({ type: 'string', description });
const boolProp = (description: string): ParameterDef => ({ type: 'boolean', description });

export const discoverVolunteerOpportunitiesCap: Capability = {
  name: 'discover_volunteer_opportunities',
  description:
    'Use when a donor, volunteer, or community member wants to find open volunteering opportunities across active Mind Light nonprofits by city, state, virtual/remote availability, skill, category, or cause keywords. Returns open spots, dates, recurrence, skills needed, signup contact info, Mind Light map link, and 1-tap Every.org donate link.',
  access: 'read',
  scope: 'public',
  domain: 'programs',
  input: {
    type: 'object',
    properties: {
      query: strProp('Optional cause, role, or keyword search across shift and org details.'),
      city: strProp('Optional city filter (case-insensitive match, e.g. "Oakland").'),
      state: strProp('Optional US state code or name filter (e.g. "CA" or "California").'),
      isVirtual: boolProp('Optional filter for virtual/remote (true) or in-person (false) shifts.'),
      category: strProp('Optional opportunity or nonprofit category filter.'),
      skill: strProp('Optional skill filter matched against skills_needed and requirements.'),
      nonprofitId: strProp('Optional nonprofit ID to scope opportunities to one organization.'),
      includeFull: boolProp('When true, also return shifts whose open spots are currently 0.'),
      limit: {
        type: 'integer',
        description: 'Maximum opportunities to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Open volunteer opportunities across active Mind Light nonprofits.',
    fields: { count: { type: 'number' }, opportunities: { type: 'array' } },
  },
  preconditions: { requiresAuth: false },
  handler: discoverVolunteerOpportunitiesHandler,
  tags: ['volunteers', 'discovery', 'programs'],
};

export const VOLUNTEER_DISCOVERY_CAPABILITIES: readonly Capability[] = Object.freeze([
  discoverVolunteerOpportunitiesCap,
]);
