import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, fmtDateTime, toNumber } from './helpers.ts';

// ─── 7. list_recent_events (workspace) ──────────────────────────────────

const listRecentEventsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 10, 5);
  const windowDays = clampLimit(args.windowDays, 1, 730, 180);
  const now = Date.now();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const fromIso = new Date(now - windowMs).toISOString();
  const toIso = new Date(now + windowMs).toISOString();

  const { data, error } = await ctx.db
    .from('nonprofit_events')
    .select(
      'id, title, description, event_date, location, event_type, ticket_price, is_virtual, is_published',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .eq('is_published', true)
    .gte('event_date', fromIso)
    .lte('event_date', toIso)
    .order('event_date', { ascending: true })
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load events' };
  }

  const rows = Array.isArray(data) ? data : [];
  const events = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      title: (r.title as string) || 'Untitled event',
      summary: (r.description as string | null) ?? null,
      eventDate: fmtDateTime(r.event_date as string | null),
      location: (r.location as string | null) ?? null,
      isVirtual: Boolean(r.is_virtual),
      type: (r.event_type as string | null) ?? 'free',
      ticketPrice: toNumber(r.ticket_price, 0),
    };
  });

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: events.length,
      events,
      windowDays,
    },
    provenance: { source: 'nonprofit_events', asOf: new Date().toISOString() },
  };
};

const listRecentEvents: Capability = {
  name: 'list_recent_events',
  description:
    'Use when the user asks about events THIS nonprofit is hosting — galas, fundraisers, workshops. ' +
    'Returns published events with id, title, eventDate, location, type. ' +
    'Do NOT use for events by other organizations.',
  access: 'read',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum events (1-10). Default 5.',
        minimum: 1,
        maximum: 10,
      },
      windowDays: {
        type: 'integer',
        description: 'Date window in days (1-730). Default 180.',
        minimum: 1,
        maximum: 730,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Event list.',
    fields: { count: { type: 'number' }, events: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['events'], requiresAuth: true },
  handler: listRecentEventsHandler,
  tags: ['events', 'calendar'],
};

// ─── 8. search_nonprofits (public) ──────────────────────────────────────

const searchNonprofitsHandler: CapabilityHandler = async (args, ctx) => {
  const query = typeof args.query === 'string' ? (args.query as string).trim() : '';
  const limit = clampLimit(args.limit, 1, 20, 10);

  if (!query) return { ok: false, error: 'query is required' };

  const { data, error } = await ctx.db
    .from('nonprofits')
    .select('id, name, ein, mission_statement, category, location')
    .eq('public_context_enabled', true)
    .ilike('name', `%${query}%`)
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to search nonprofits' };
  }

  const rows = Array.isArray(data) ? data : [];
  const results = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      name: (r.name as string) || 'Unknown',
      ein: (r.ein as string | null) ?? null,
      mission: (r.mission_statement as string | null) ?? null,
      category: (r.category as string | null) ?? null,
      location: (r.location as string | null) ?? null,
    };
  });

  return {
    ok: true,
    data: { count: results.length, results },
    provenance: { source: 'nonprofits', asOf: new Date().toISOString() },
  };
};

const searchNonprofits: Capability = {
  name: 'search_nonprofits',
  description:
    'Use to search for nonprofits in the public directory by name. ' +
    'Returns public-safe profiles only (orgs with public_context_enabled). ' +
    'Do NOT use for workspace-internal queries about a specific org.',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search term to match against nonprofit names.',
      },
      limit: {
        type: 'integer',
        description: 'Maximum results (1-20). Default 10.',
        minimum: 1,
        maximum: 20,
      },
    },
    required: ['query'],
  },
  output: {
    type: 'object',
    description: 'Public nonprofit search results.',
    fields: { count: { type: 'number' }, results: { type: 'array' } },
  },
  preconditions: { requiresAuth: false },
  handler: searchNonprofitsHandler,
  tags: ['discovery', 'search', 'public'],
};

// ─── 9. get_nonprofit_profile (public) ──────────────────────────────────

const getNonprofitProfileHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId =
    typeof args.nonprofit_id === 'string' ? (args.nonprofit_id as string).trim() : '';
  if (!nonprofitId) return { ok: false, error: 'nonprofit_id is required' };

  const { data, error } = await ctx.db
    .from('nonprofits')
    .select(
      'id, name, ein, mission_statement, tagline, description, issue, solution, category, location, latitude, longitude, website_url, founded_year, public_context_enabled',
    )
    .eq('id', nonprofitId)
    .eq('public_context_enabled', true)
    .limit(1);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load nonprofit' };
  }

  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) {
    return { ok: false, error: 'Nonprofit not found or not public' };
  }

  const r = rows[0] as Record<string, unknown>;
  const mission =
    (r.mission_statement as string | null) ||
    (r.issue as string | null) ||
    (r.solution as string | null) ||
    (r.description as string | null) ||
    null;

  const latitude = toNumber(r.latitude, Number.NaN);
  const longitude = toNumber(r.longitude, Number.NaN);

  return {
    ok: true,
    data: {
      id: String(r.id ?? ''),
      name: (r.name as string) || 'Unknown',
      ein: (r.ein as string | null) ?? null,
      mission,
      tagline: (r.tagline as string | null) ?? null,
      description: (r.description as string | null) ?? null,
      category: (r.category as string | null) ?? null,
      location: (r.location as string | null) ?? null,
      geo: Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null,
      websiteUrl: (r.website_url as string | null) ?? null,
      foundedYear: typeof r.founded_year === 'number' ? r.founded_year : null,
    },
    provenance: {
      source: 'nonprofits',
      sourceId: String(r.id ?? ''),
      asOf: new Date().toISOString(),
    },
  };
};

const getNonprofitProfile: Capability = {
  name: 'get_nonprofit_profile',
  description:
    'Use to fetch a single nonprofit public profile by ID. Returns toPublicProfile projection. ' +
    'Only returns data for orgs with public_context_enabled=true. ' +
    'Do NOT use for workspace-internal data about your own org.',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      nonprofit_id: {
        type: 'string',
        description: 'The nonprofit ID to look up.',
      },
    },
    required: ['nonprofit_id'],
  },
  output: {
    type: 'object',
    description: 'Public nonprofit profile.',
    fields: {
      id: { type: 'string' },
      name: { type: 'string' },
      mission: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: false },
  handler: getNonprofitProfileHandler,
  tags: ['discovery', 'profile', 'public'],
};

// ─── 10. find_nonprofit_prospects (staff) ───────────────────────────────

const findNonprofitProspectsHandler: CapabilityHandler = async (args, ctx) => {
  const count = clampLimit(args.count, 1, 50, 10);

  const criteria: Record<string, unknown> = { count };
  for (const key of ['region', 'cause', 'category', 'size']) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) {
      criteria[key] = value.trim();
    }
  }

  const jobId = crypto.randomUUID();
  const { error } = await ctx.db.from('prospecting_jobs').insert({
    id: jobId,
    requested_by: ctx.userId,
    status: 'pending',
    criteria,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Failed to enqueue prospecting job',
    };
  }

  return {
    ok: true,
    data: {
      jobId,
      status: 'pending',
      criteria,
      message:
        'Prospecting job queued. The discovery worker will scrape public sources for up to ' +
        `${count} high-fit nonprofit(s) matching the criteria and add them to the staff ` +
        'review queue as recruitment leads.',
    },
    provenance: {
      source: 'prospecting_jobs',
      sourceId: jobId,
      asOf: new Date().toISOString(),
    },
  };
};

const findNonprofitProspects: Capability = {
  name: 'find_nonprofit_prospects',
  description:
    'Use when Mind Light staff want to discover new nonprofits to recruit onto the platform. ' +
    'Enqueues a background job that scrapes public sources (IRS / ProPublica / 990s), scores ' +
    'candidates against the canonical nonprofit spec, and adds them to the staff review queue ' +
    'as recruitment leads. Returns the job id and queued criteria. ' +
    'Do NOT use to search the existing public directory (use search_nonprofits) — and note that ' +
    'prospects become real nonprofit accounts only when the org chooses to self-onboard.',
  access: 'write',
  scope: 'staff',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      region: {
        type: 'string',
        description: 'Geographic focus — a US state or metro, e.g. "California" or "Los Angeles".',
      },
      cause: {
        type: 'string',
        description: 'Cause or issue area to target, e.g. "youth homelessness".',
      },
      category: {
        type: 'string',
        description: 'Nonprofit category / NTEE area, e.g. "Education".',
      },
      size: {
        type: 'string',
        description: 'Optional budget size band: "small", "medium", or "large".',
      },
      count: {
        type: 'integer',
        description: 'Maximum prospects to discover (1-50). Default 10.',
        minimum: 1,
        maximum: 50,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Queued prospecting job.',
    fields: {
      jobId: { type: 'string' },
      status: { type: 'string' },
      criteria: { type: 'object' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: findNonprofitProspectsHandler,
  tags: ['discovery', 'recruitment', 'staff'],
};

export const DISCOVERY_CAPABILITIES: readonly Capability[] = [
  listRecentEvents,
  searchNonprofits,
  getNonprofitProfile,
  findNonprofitProspects,
];
