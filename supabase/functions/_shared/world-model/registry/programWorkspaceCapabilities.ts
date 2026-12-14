/**
 * Program-workspace read capabilities: the verbs that let Phil answer about a
 * SINGLE open program, tab by tab.
 *
 *   get_program_detail          -> overview + spine + home tools + sources + activity
 *   list_program_artifacts      -> the artifacts tab (documents on this program)
 *   get_program_surface_activity-> the home tab's live record counts per tool
 *   list_program_campaigns      -> the campaigns tab (campaigns funding this program)
 *
 * Before these, the only program read was `list_active_programs`: at most ten
 * active programs, scalar columns only, and never `workspace_config`. That left
 * every workspace tab (overview, spine, home, artifacts, activity, sources)
 * unanswerable. These read the same `workspace_config` the UI renders from, via
 * the existing shared parsers, so Phil and the screen cannot disagree.
 *
 * SECURITY: every handler is tenant-scoped by `.eq('nonprofit_id',
 * ctx.nonprofitId!)`, exactly like every other workspace read verb. The
 * service-role client bypasses RLS by design; isolation is enforced here. A
 * program id belonging to another org returns not-found, never a row.
 *
 * PII: no beneficiary rows, no volunteer names, no field-worker phone numbers.
 * `get_program_surface_activity` deliberately returns COUNTS per tool rather
 * than record bodies, because a volunteer-shift or field-site record can carry
 * a person or a service location. Inventory quantities are aggregated, not
 * itemized by whoever received them.
 *
 * CITATIONS: `get_program_detail` yields a row-addressable `program` citation
 * and `list_program_campaigns` a `campaign` one. Artifacts and surface activity
 * map to COARSE framing sources (`citation: null`): there is no artifact or
 * record citation kind in the closed set, so the model may use them as context
 * but cannot forge a typed citation for them.
 *
 * No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler, CapabilityInputSchema } from './types.ts';
import { clampLimit, fmtDate, toNumber } from './helpers.ts';
import { buildProgramSpineFromRow } from '../../programSpineV1.ts';
import { parseProgramSurfaceV1 } from '../../programSurfaceV1.ts';

const SUMMARY_MAX = 280;

const boundText = (value: unknown, max = SUMMARY_MAX): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const PROGRAM_ID_INPUT: CapabilityInputSchema = {
  type: 'object',
  properties: {
    programId: {
      type: 'string',
      description:
        'The id of the program to read. When a program workspace is open its id is given in the ' +
        'system context; otherwise call list_active_programs first to resolve a name to an id.',
    },
  },
  required: ['programId'],
};

/** Bad or missing id, uniformly. Never leaks whether the row exists elsewhere. */
const badProgramId = { ok: false as const, error: 'A valid programId is required.' };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Accept only a uuid. Beyond rejecting nonsense, this is what makes the
 * `or(...)` filter in list_program_campaigns safe: no separator or paren can
 * survive the check, so a caller-supplied id cannot rewrite the filter.
 */
const readProgramId = (value: unknown): string | null => {
  const raw = typeof value === 'string' ? value.trim() : '';
  return UUID_RE.test(raw) ? raw : null;
};

// ─── 1. get_program_detail ──────────────────────────────────────────────

const getProgramDetailHandler: CapabilityHandler = async (args, ctx) => {
  const programId = readProgramId(args.programId);
  if (!programId) return badProgramId;

  const { data, error } = await ctx.db
    .from('nonprofit_programs')
    .select(
      'id, name, description, status, category, location, frequency, start_date, budget, ' +
        'staff_count, beneficiaries_served, nonprofit_id, kpis, workspace_config, updated_at, ' +
        'nonprofits(jurisdiction_code, country)',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .eq('id', programId)
    .limit(1);

  if (error) return { ok: false, error: error.message || 'Failed to load the program' };
  const found = Array.isArray(data) ? data[0] : null;
  if (!found) return { ok: false, error: 'No program with that id in this workspace.' };

  const row = found as Record<string, unknown>;
  const config = asRecord(row.workspace_config);
  const spine = buildProgramSpineFromRow(row);
  const surface = parseProgramSurfaceV1(config.program_surface_v1).surface;
  const spec = asRecord(config.program_spec_v1);
  const google = asRecord(config.google_workspace);

  const milestones = Array.isArray(config.milestones) ? config.milestones : [];
  const glossary = Array.isArray(config.glossary) ? config.glossary : [];

  const program = {
    id: String(row.id ?? ''),
    name: (row.name as string) || 'Untitled program',
    status: (row.status as string | null) ?? null,
    category: (row.category as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    frequency: (row.frequency as string | null) ?? null,
    startDate: fmtDate(row.start_date as string | null),
    summary: boundText(row.description),
    updatedAt: fmtDate(row.updated_at as string | null),

    // Overview tab: the narrative spec the wizard writes.
    overview: {
      problemStatement: boundText(spec.problem_statement),
      populationServed: boundText(spec.population_served),
      eligibility: boundText(spec.eligibility),
      geographyServiceArea: boundText(spec.geography_service_area),
      deliveryPhases: Array.isArray(spec.delivery_phases)
        ? spec.delivery_phases.filter((p): p is string => typeof p === 'string').slice(0, 12)
        : [],
      activitiesSummary: boundText(spec.activities_summary),
      milestoneCount: milestones.length,
      glossaryTermCount: glossary.length,
    },

    // Spine tab: outcomes, budget lines, beneficiaries served.
    spine: {
      revision: spine.spineRevision,
      population: boundText(spine.profile.population),
      deliveryModel: boundText(spine.profile.deliveryModel),
      beneficiariesServed: spine.beneficiaries.servedCount,
      rosterCount: spine.beneficiaries.rosterCount,
      budgetTotal: spine.budget.total,
      budgetCurrency: spine.budget.currency,
      budgetLines: spine.budget.lines
        .slice(0, 20)
        .map((line) => ({ category: line.category, amount: line.amount })),
      kpis: spine.outcomes.kpis.slice(0, 20).map((kpi) => ({
        metric: kpi.metric,
        target: kpi.target ?? null,
        current: kpi.current ?? null,
      })),
      lastMeasuredAt: fmtDate(spine.outcomes.lastMeasuredAt ?? null),
    },

    // Home tab: which operating tools this program's home is built from.
    home: {
      headline: surface?.headline ?? null,
      tools: (surface?.modules ?? []).map((module) => ({
        id: module.id,
        type: module.type,
        title: module.title,
      })),
      createdFromTemplate:
        typeof config.created_from_template === 'string' ? config.created_from_template : null,
    },

    // Sources tab: linked Google docs and sheets (counts, not the URLs).
    sources: {
      docCount: Array.isArray(google.doc_urls) ? google.doc_urls.length : 0,
      sheetCount: Array.isArray(google.sheet_urls) ? google.sheet_urls.length : 0,
    },
  };

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, count: 1, programs: [program] },
    provenance: { source: 'nonprofit_programs', asOf: new Date().toISOString() },
  };
};

const getProgramDetail: Capability = {
  name: 'get_program_detail',
  description:
    'Use when the user asks about ONE specific program in depth: its spec (problem, population, ' +
    'eligibility, delivery phases), its spine (outcome targets, budget lines, beneficiaries ' +
    'served), which operating tools its home page is built from, and whether it has linked ' +
    'sources. Requires a programId. Do NOT use for a list of programs (use list_active_programs).',
  access: 'read',
  scope: 'workspace',
  domain: 'programs',
  input: PROGRAM_ID_INPUT,
  output: {
    type: 'object',
    description: 'One program with its overview, spine, home tools, and source counts.',
    fields: { count: { type: 'number' }, programs: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['programs'], requiresAuth: true },
  handler: getProgramDetailHandler,
  tags: ['programs', 'workspace'],
};

// ─── 2. list_program_artifacts ──────────────────────────────────────────

const listProgramArtifactsHandler: CapabilityHandler = async (args, ctx) => {
  const programId = readProgramId(args.programId);
  if (!programId) return badProgramId;
  const limit = clampLimit(args.limit, 1, 25, 15);

  const { data, error } = await ctx.db
    .from('program_artifacts')
    .select(
      'id, title, artifact_type, lifecycle_state, visibility, stale, version, ' +
        'spine_revision_at_create, published_at, updated_at, deleted_at',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .eq('program_id', programId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) return { ok: false, error: error.message || 'Failed to load program documents' };

  // Soft-deleted drafts are filtered here rather than in the query: the shared
  // filter-builder type has no `is()`, and the row cap already bounds the read.
  const rows = (Array.isArray(data) ? data : []).filter(
    (raw) => (raw as Record<string, unknown>).deleted_at == null,
  );
  const artifacts = rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      title: (r.title as string) || 'Untitled document',
      type: (r.artifact_type as string | null) ?? null,
      state: (r.lifecycle_state as string | null) ?? null,
      visibility: (r.visibility as string | null) ?? null,
      // `stale` means the spine moved after this draft was written.
      stale: r.stale === true,
      version: toNumber(r.version, 1),
      publishedAt: fmtDate(r.published_at as string | null),
      updatedAt: fmtDate(r.updated_at as string | null),
    };
  });

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      programId,
      count: artifacts.length,
      staleCount: artifacts.filter((a) => a.stale).length,
      artifacts,
    },
    provenance: { source: 'program_artifacts', asOf: new Date().toISOString() },
  };
};

const listProgramArtifacts: Capability = {
  name: 'list_program_artifacts',
  description:
    'Use when the user asks what documents exist for a program, what is still in draft, what is ' +
    'published, or what went stale after the program changed. Returns titles, types, lifecycle ' +
    'state, and staleness. Requires a programId. Never returns document bodies.',
  access: 'read',
  scope: 'workspace',
  domain: 'programs',
  input: {
    type: 'object',
    properties: {
      ...PROGRAM_ID_INPUT.properties,
      // Bounds mirror the handler's own clamp (clampLimit(args.limit, 1, 25, 15)
      // at :210). Before this they lived only in the description, so the model
      // could ask for 500, get 25, and read that as the tool ignoring it.
      limit: {
        type: 'integer',
        description: 'Max documents to return (1 to 25, default 15).',
        minimum: 1,
        maximum: 25,
      },
    },
    required: ['programId'],
  } satisfies CapabilityInputSchema,
  output: {
    type: 'object',
    description: 'Documents attached to one program.',
    fields: { count: { type: 'number' }, artifacts: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['programs'], requiresAuth: true },
  handler: listProgramArtifactsHandler,
  tags: ['programs', 'documents'],
};

// ─── 3. get_program_surface_activity ────────────────────────────────────

const getProgramSurfaceActivityHandler: CapabilityHandler = async (args, ctx) => {
  const programId = readProgramId(args.programId);
  if (!programId) return badProgramId;

  const { data, error } = await ctx.db
    .from('program_surface_records')
    .select('id, module_id, module_type, updated_at')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .eq('program_id', programId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(500);

  if (error) return { ok: false, error: error.message || 'Failed to load program tool activity' };

  const rows = Array.isArray(data) ? data : [];
  const byModule = new Map<
    string,
    { moduleId: string; moduleType: string; recordCount: number; lastUpdatedAt: string | null }
  >();

  for (const raw of rows) {
    const r = raw as Record<string, unknown>;
    const moduleId = typeof r.module_id === 'string' ? r.module_id : 'unknown';
    const existing = byModule.get(moduleId);
    const updatedAt = typeof r.updated_at === 'string' ? r.updated_at : null;
    if (existing) {
      existing.recordCount += 1;
      continue;
    }
    byModule.set(moduleId, {
      moduleId,
      moduleType: typeof r.module_type === 'string' ? r.module_type : 'unknown',
      recordCount: 1,
      // Rows arrive newest first, so the first one seen is the latest.
      lastUpdatedAt: fmtDate(updatedAt),
    });
  }

  const tools = [...byModule.values()];

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      programId,
      count: tools.length,
      totalRecords: rows.length,
      tools,
    },
    provenance: { source: 'program_surface_records', asOf: new Date().toISOString() },
  };
};

const getProgramSurfaceActivity: Capability = {
  name: 'get_program_surface_activity',
  description:
    "Use when the user asks whether a program's operating tools are actually being used: how many " +
    'entries each tool on the program home holds and when it was last touched. Requires a ' +
    'programId. Returns COUNTS per tool, never the entries themselves, because those can name ' +
    'people or service locations. Pair with get_program_detail to name each tool.',
  access: 'read',
  scope: 'workspace',
  domain: 'programs',
  input: PROGRAM_ID_INPUT,
  output: {
    type: 'object',
    description: 'Per-tool record counts for one program home.',
    fields: { count: { type: 'number' }, tools: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['programs'], requiresAuth: true },
  handler: getProgramSurfaceActivityHandler,
  tags: ['programs', 'workspace'],
};

// ─── 4. list_program_campaigns ──────────────────────────────────────────

const listProgramCampaignsHandler: CapabilityHandler = async (args, ctx) => {
  const programId = readProgramId(args.programId);
  if (!programId) return badProgramId;

  const COLUMNS =
    'id, name, status, campaign_type, goal, raised, donor_count, start_date, end_date, updated_at';
  // Canonical column plus the legacy one, mirroring getCampaignLinkedProgramId on
  // the client so Phil sees exactly the campaigns the Campaigns tab lists. Two
  // reads rather than one `or()` filter, which the shared builder type lacks.
  const readBy = (column: string) =>
    ctx.db
      .from('campaigns')
      .select(COLUMNS)
      .eq('nonprofit_id', ctx.nonprofitId!)
      .eq(column, programId)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(20);

  const [canonical, legacy] = await Promise.all([
    readBy('linked_program_id'),
    readBy('program_id'),
  ]);
  const error = canonical.error ?? legacy.error;
  if (error) return { ok: false, error: error.message || 'Failed to load linked campaigns' };

  // A campaign carrying both columns appears in both reads; keep it once.
  const seen = new Set<string>();
  const rows = [
    ...(Array.isArray(canonical.data) ? canonical.data : []),
    ...(Array.isArray(legacy.data) ? legacy.data : []),
  ].filter((raw) => {
    const id = String((raw as Record<string, unknown>).id ?? '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const campaigns = rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      name: (r.name as string) || 'Untitled campaign',
      status: (r.status as string | null) ?? null,
      type: (r.campaign_type as string | null) ?? null,
      goal: toNumber(r.goal, 0),
      raised: toNumber(r.raised, 0),
      donorCount: toNumber(r.donor_count, 0),
      startDate: fmtDate(r.start_date as string | null),
      endDate: fmtDate(r.end_date as string | null),
    };
  });

  const moneyIn = campaigns.reduce((sum, c) => sum + c.raised, 0);

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, programId, count: campaigns.length, moneyIn, campaigns },
    provenance: { source: 'campaigns', asOf: new Date().toISOString() },
  };
};

const listProgramCampaigns: Capability = {
  name: 'list_program_campaigns',
  description:
    'Use when the user asks which campaigns fund a specific program, or how much that program has ' +
    'raised. Returns only campaigns linked to the given programId, plus their total raised. ' +
    'Requires a programId. Use list_active_campaigns for org-wide campaigns instead.',
  access: 'read',
  scope: 'workspace',
  domain: 'programs',
  input: PROGRAM_ID_INPUT,
  output: {
    type: 'object',
    description: 'Campaigns linked to one program, with total raised.',
    fields: {
      count: { type: 'number' },
      moneyIn: { type: 'number' },
      campaigns: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['campaigns'], requiresAuth: true },
  handler: listProgramCampaignsHandler,
  tags: ['programs', 'campaigns'],
};

/** Spread into CAPABILITY_CATALOG by catalog.ts. */
export const PROGRAM_WORKSPACE_CAPABILITIES: readonly Capability[] = Object.freeze([
  getProgramDetail,
  listProgramArtifacts,
  getProgramSurfaceActivity,
  listProgramCampaigns,
]);
