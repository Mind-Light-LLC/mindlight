/**
 * list_grant_applications: the grant pipeline a nonprofit can actually see.
 *
 * WHY THIS EXISTS. `list_open_grants` (catalog.ts) reads `nonprofit_grants`,
 * which has held zero rows on production since it was created. The NOFO intake
 * and the Grants workspace both write `nonprofit_grant_applications`, and Home
 * and the Grants board were migrated onto it; the world-model catalog was not.
 * The result is that Phil reported an empty pipeline to every organization on
 * every turn while the board beside it showed real applications. Both relations
 * exist and both are readable, so nothing detected it. See
 * `src/api/domains/intelligence/structuredQuery.ts:257-262`, which records the
 * same finding for the structured-retrieval path.
 *
 * Attested at `.claude/plans/2026-07-30-phil-read-scope/schema-attestation.md`
 * (probed 2026-07-30: `nonprofit_grants` 0 rows, `nonprofit_grant_applications`
 * 5 rows across 3 organizations).
 *
 * OPEN IS DEFINED BY EXCLUSION, NEVER BY A WHITELIST. `status` is free text with
 * no CHECK constraint on prod, and the values actually present (`saved`,
 * `in_progress`) match none of the five statuses the legacy verb filtered on. An
 * inclusion list silently drops every value nobody thought of, which is how a
 * table swap alone would have reproduced the original defect on a new relation.
 * The terminal set below mirrors the product's own display model at
 * `src/features/grants/workspace-v2/portfolio/statusModel.ts:43-61`, where an
 * unmapped status falls back to a non-terminal "In progress" chip. Edge cannot
 * import from `src/`, so this is a deliberate mirror; keep the two in step.
 *
 * NAME, FUNDER AND DEADLINE: OPPORTUNITY FIRST, THEN THE APPLICATION. Until
 * 2026-11-30 the application carried none of the three, so the joined
 * `grant_opportunities` row was the only source. The one-grant-record fold
 * (`20261130171523_fold_nonprofit_grants_into_applications.sql`) gave the
 * application its own `title`, `funder_name` and `deadline`, and most
 * applications have no linked opportunity at all (12 of 16 on prod, 2026-12-02),
 * so reading only the join named every one "Untitled application" from "Unknown
 * funder" with no deadline, while the row said what it was. The opportunity
 * still wins when present, as on the Grants board. `reminder_date` is a user-set
 * nudge, not the funder deadline; it is never used as one.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, fmtDate } from './helpers.ts';

/**
 * Raw statuses that mean the application is finished, won or lost. Mirrors the
 * `terminal: true` display keys in the product's statusModel: `awarded` and
 * `declined`, plus the three raw values that map onto `declined`.
 *
 * Anything not listed here counts as OPEN, including null, empty, and any value
 * added later. That is the safe direction: a new active stage stays visible
 * without a code change, and only a genuinely terminal one needs an edit.
 */
const TERMINAL_APPLICATION_STATUSES: ReadonlySet<string> = new Set([
  'awarded',
  'declined',
  'rejected',
  'failed',
  'dismissed',
]);

/** Upper bound on rows pulled before filtering. Bounds a large pipeline. */
const SCAN_CAP = 100;

/** True when an application is still live in the pipeline. */
export function isOpenApplicationStatus(rawStatus: unknown): boolean {
  if (typeof rawStatus !== 'string') return true;
  const trimmed = rawStatus.trim().toLowerCase();
  if (trimmed === '') return true;
  return !TERMINAL_APPLICATION_STATUSES.has(trimmed);
}

/** The name, funder and deadline one application is known by. */
interface ApplicationIdentity {
  title: unknown;
  funderName: unknown;
  deadline: unknown;
}

/** Opportunity first, then the application's own column, per field. */
export function applicationIdentity(row: Record<string, unknown>): ApplicationIdentity {
  const opportunity = readOpportunity(row.grant_opportunity);
  const pick = (fromOpportunity: unknown, own: unknown): unknown =>
    asText(fromOpportunity, '') !== '' ? fromOpportunity : own;
  return {
    title: pick(opportunity.title, row.title),
    funderName: pick(opportunity.funder_name, row.funder_name),
    deadline: pick(opportunity.deadline, row.deadline),
  };
}

/** The embedded opportunity, as PostgREST returns it (object, or null). */
interface EmbeddedOpportunity {
  title?: unknown;
  funder_name?: unknown;
  deadline?: unknown;
}

/**
 * PostgREST returns an embedded to-one relation as an object, but returns an
 * array when it cannot prove the relation is to-one. Tolerate both rather than
 * trusting one shape.
 */
function readOpportunity(value: unknown): EmbeddedOpportunity {
  if (Array.isArray(value)) return (value[0] ?? {}) as EmbeddedOpportunity;
  if (value && typeof value === 'object') return value as EmbeddedOpportunity;
  return {};
}

function asText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

/**
 * Epoch ms for sorting, with active/upcoming deadlines (`>= todayStartMs`)
 * sorted ahead of expired past deadlines (`< todayStartMs`), and unparseable or
 * absent deadlines last. This ensures live upcoming applications are never
 * pushed out of the top slice by stale past deadlines from earlier years.
 */
function deadlineSortKey(value: unknown, todayStartMs: number): [number, number] {
  if (typeof value !== 'string' || value.trim() === '') return [2, Number.POSITIVE_INFINITY];
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return [2, Number.POSITIVE_INFINITY];
  return parsed >= todayStartMs ? [0, parsed] : [1, parsed];
}

function amountOrNull(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

interface ApplicationMilestoneItem {
  id: string;
  title: string;
  kind: string;
  dueDate: string | null;
  status: string;
}

async function loadApplicationMilestones(
  ctx: Parameters<CapabilityHandler>[1],
  nonprofitId: string,
): Promise<Map<string, ApplicationMilestoneItem[]>> {
  const byApp = new Map<string, ApplicationMilestoneItem[]>();
  try {
    const { data, error } = await ctx.db
      .from('grant_milestones')
      .select('id, application_id, title, kind, due_date, status')
      .eq('nonprofit_id', nonprofitId)
      .order('due_date', { ascending: true })
      .limit(SCAN_CAP);
    if (error || !Array.isArray(data)) return byApp;
    for (const raw of data as Record<string, unknown>[]) {
      const appId = typeof raw.application_id === 'string' ? raw.application_id.trim() : '';
      const dueDate = fmtDate((raw.due_date as string | null) ?? null);
      if (!appId || !dueDate) continue;
      const list = byApp.get(appId) ?? [];
      list.push({
        id: String(raw.id ?? ''),
        title: asText(raw.title, 'Untitled milestone'),
        kind: asText(raw.kind, 'milestone'),
        dueDate,
        status: asText(raw.status, 'pending'),
      });
      byApp.set(appId, list);
    }
  } catch {
    // Fail-soft if a test fake does not model grant_milestones.
  }
  return byApp;
}

const listGrantApplicationsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 20);
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'nonprofitId required' };
  const statusScope = args.statusScope ?? 'all';
  if (typeof statusScope !== 'string' || !['all', 'open', 'awarded'].includes(statusScope)) {
    return { ok: false, error: 'statusScope must be all, open, or awarded' };
  }
  const applicationId = typeof args.applicationId === 'string' ? args.applicationId.trim() : null;
  if (args.applicationId !== undefined && !applicationId) {
    return { ok: false, error: 'applicationId must be a non-empty string' };
  }
  const funderFilter =
    typeof args.funder === 'string' && args.funder.trim().length > 0
      ? args.funder.trim().toLowerCase()
      : null;

  let query = ctx.db
    .from('nonprofit_grant_applications')
    // KNOWN GAP, deliberate and recorded. The schema-truth scanner matches
    // `.select('...')` only when the closing paren follows the string directly
    // (scripts/tools/schema/referenceScan.mjs:22). Prettier wraps a list this
    // long onto its own line with a trailing comma, which the regex does not
    // match, so the gate reports "relation attested, columns not verified here"
    // for this site and derives only the columns it sees elsewhere.
    //
    // Consequence to know about: adding a column HERE will not be caught by
    // `npm run schema:gate`. Every column below is attested by hand in
    // .claude/plans/2026-07-30-phil-read-scope/schema-attestation.md, probed
    // live on 2026-07-30. If you add one, attest it there in the same commit.
    .select(
      'id, status, amount_requested, amount_awarded, submitted_date, reminder_date, updated_at, title, funder_name, deadline, grant_opportunity:grant_opportunities(title, funder_name, deadline)',
    )
    .eq('nonprofit_id', nonprofitId);
  if (applicationId) query = query.eq('id', applicationId);
  if (statusScope === 'awarded') query = query.ilike('status', '%awarded%');
  const { data, error } = await query.order('updated_at', { ascending: false }).limit(SCAN_CAP + 1);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load grant applications' };
  }

  const fetched = Array.isArray(data) ? data : [];
  const scanComplete = fetched.length <= SCAN_CAP;
  const rows = fetched.slice(0, SCAN_CAP) as Record<string, unknown>[];

  // Filter and sort in memory rather than in the query. `status` is nullable
  // free text, so a `not.in` filter would drop NULL rows (SQL NOT IN over NULL
  // yields NULL, not true), and PostgREST cannot order on an embedded column.
  const open = rows.filter((row) => isOpenApplicationStatus(row.status));
  const statusMatched =
    statusScope === 'open'
      ? open
      : statusScope === 'awarded'
        ? rows.filter(
            (row) =>
              String(row.status ?? '')
                .trim()
                .toLowerCase() === 'awarded',
          )
        : [...rows];
  const matching = funderFilter
    ? statusMatched.filter((row) => {
        const known = applicationIdentity(row);
        const hay = `${asText(known.funderName, '')} ${asText(known.title, '')}`.toLowerCase();
        return hay.includes(funderFilter);
      })
    : statusMatched;

  const todayStartMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  matching.sort((a, b) => {
    const [bucketA, rankA] = deadlineSortKey(applicationIdentity(a).deadline, todayStartMs);
    const [bucketB, rankB] = deadlineSortKey(applicationIdentity(b).deadline, todayStartMs);
    return bucketA !== bucketB ? bucketA - bucketB : rankA - rankB;
  });

  const milestonesByApp = await loadApplicationMilestones(ctx, nonprofitId);
  const applications = matching.slice(0, limit).map((row) => {
    const known = applicationIdentity(row);
    const id = String(row.id ?? '');
    const appMilestones = milestonesByApp.get(id) ?? [];
    const nextReportDueDate =
      appMilestones.find((m) => m.kind === 'report' && m.status !== 'completed')?.dueDate ??
      appMilestones[0]?.dueDate ??
      null;
    return {
      id,
      name: asText(known.title, 'Untitled application'),
      funder: asText(known.funderName, 'Unknown funder'),
      status: asText(row.status, 'Unknown status'),
      amountRequested: amountOrNull(row.amount_requested),
      amountAwarded: amountOrNull(row.amount_awarded),
      deadline: fmtDate(typeof known.deadline === 'string' ? known.deadline : null),
      submitted: fmtDate((row.submitted_date as string | null) ?? null),
      ...(appMilestones.length > 0 ? { nextReportDueDate, milestones: appMilestones } : {}),
    };
  });

  return {
    ok: true,
    data: {
      nonprofitId,
      statusScope,
      count: applications.length,
      openTotal: scanComplete && !applicationId && statusScope !== 'awarded' ? open.length : null,
      coverage: {
        scanComplete,
        scanned: rows.length,
        hasMore: !scanComplete || matching.length > applications.length,
      },
      applications,
    },
    provenance: {
      source: 'nonprofit_grant_applications',
      asOf: new Date().toISOString(),
    },
  };
};

const listGrantApplications: Capability = {
  name: 'list_grant_applications',
  description:
    'Use when the user asks about grants this nonprofit is working on: the pipeline, ' +
    'what is due next, which funders they have applied to, or the status of an ' +
    'application, including awarded and declined applications. Default statusScope is all; ' +
    'use open for the active pipeline and awarded for awards. Use applicationId to look up ' +
    'an exact application even when it is older than the bounded list. Reads the SAME table ' +
    'as the Grants board, so the answer matches ' +
    'what the user sees on screen. Returns id, name, funder, status, amountRequested, ' +
    'amountAwarded (null when unknown), deadline, submitted, ordered by deadline soonest first. ' +
    'coverage.hasMore means the displayed list is incomplete; never infer organization-wide ' +
    'absence or totals from it. openTotal is null when not known. ' +
    'Do NOT use for generic external grant opportunities the nonprofit has not saved.',
  access: 'read',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      statusScope: {
        type: 'string',
        enum: ['all', 'open', 'awarded'],
        description: 'Application lifecycle scope. Default all; open excludes terminal decisions.',
      },
      applicationId: {
        type: 'string',
        description: 'Optional exact application id within this nonprofit.',
      },
      funder: {
        type: 'string',
        description: 'Optional funder or opportunity title substring filter.',
      },
      limit: {
        type: 'integer',
        description: 'Maximum applications to return (1-25). Default 20.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description:
      'Grant applications in the requested lifecycle scope, with explicit list coverage.',
    fields: {
      count: { type: 'number' },
      openTotal: { type: ['number', 'null'] },
      applications: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: ['grants'], requiresAuth: true },
  handler: listGrantApplicationsHandler,
  tags: ['pipeline', 'deadlines', 'grants'],
};

export const GRANT_APPLICATION_CAPABILITIES: readonly Capability[] = Object.freeze([
  listGrantApplications,
]);
