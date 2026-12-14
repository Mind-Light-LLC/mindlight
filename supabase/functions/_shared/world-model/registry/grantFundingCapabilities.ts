/**
 * The funding-to-work arrow, as two governed writes Phil can stage.
 *
 * `nonprofit_grant_applications` is the unified grant record across discovery,
 * applications, awards, and `grant_allocations.grant_id`.
 *
 * STAGE, NEVER EXECUTE. Both writes are `access: 'write'`, so `createActionTools`
 * wraps them as stage-only tools carrying `commits_on_approve`. The handler below
 * runs only after a human approves the staged action through the existing work-item
 * path. Nothing here writes at stage time.
 *
 * TENANT GUARDS ARE THE POINT OF THE HANDLERS. Every id the model supplies is
 * re-read scoped to `ctx.nonprofitId` before it is used, so a model that
 * hallucinates an id, or is talked into naming another organization's grant,
 * writes nothing. The model's arguments are never trusted as authorization.
 *
 * No `any`. No em dashes.
 */

import type {
  Capability,
  CapabilityContext,
  CapabilityHandler,
  CapabilityResult,
} from './types.ts';
import { resolveAwardedGrantsCoverage } from './programTotals.ts';

/** The status an application must carry before it can fund allocations. */
const AWARDED_STATUS = 'awarded';

/** Allocation statuses the table's own check constraint allows. */
const ALLOCATION_PROPOSED = 'proposed';

type AwardRecord = { id: string; funder_name: string; amount: number | null };

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null =>
  v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null;

function awardResult(
  award: AwardRecord,
  applicationId: string,
  existing: boolean,
): CapabilityResult {
  return {
    ok: true,
    data: {
      grantId: award.id,
      funderName: award.funder_name,
      amount: award.amount,
      message: existing
        ? `The awarded grant from ${award.funder_name} is already recorded.`
        : `Recorded ${award.funder_name} as an awarded grant. It can now fund a program.`,
    },
    provenance: {
      source: 'nonprofit_grant_applications',
      sourceId: applicationId,
      asOf: new Date().toISOString(),
    },
  };
}

/**
 * Ensure an AWARDED application has funder/award metadata populated on the unified
 * grant record so allocations can reference it cleanly.
 */
const recordAwardedGrantHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };

  const applicationId = str(args.grant_application_id) ?? '';
  if (!applicationId) return { ok: false, error: 'grant_application_id is required' };

  const { data: appRows, error: appError } = await ctx.db
    .from('nonprofit_grant_applications')
    .select(
      'id,nonprofit_id,status,funder_name,grant_name,title,amount_awarded,amount_requested,program_id,grant_opportunity_id',
    )
    .eq('id', applicationId)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);

  if (appError) return { ok: false, error: 'Could not read that grant application.' };
  const app = (Array.isArray(appRows) ? appRows[0] : null) as Record<string, unknown> | null;
  if (!app) return { ok: false, error: 'Grant application not found in this workspace' };

  if (app.status !== AWARDED_STATUS) {
    return {
      ok: false,
      error: `That application is "${String(app.status)}", not awarded. Only an awarded application becomes a grant record.`,
    };
  }

  const existingFunder = str(app.funder_name);
  const overrideFunder = str(args.funder_name);
  const existingGrantName = str(app.grant_name);
  const existingTitle = str(app.title);
  const opportunityId = str(app.grant_opportunity_id) ?? '';

  let oppFunder: string | null = null;
  let oppTitle: string | null = null;
  if (
    opportunityId &&
    ((!existingFunder && !overrideFunder) || (!existingGrantName && !existingTitle))
  ) {
    const { data: oppRows } = await ctx.db
      .from('grant_opportunities')
      .select('id,funder_name,title')
      .eq('id', opportunityId)
      .limit(1);
    const opp = (Array.isArray(oppRows) ? oppRows[0] : null) as Record<string, unknown> | null;
    oppFunder = str(opp?.funder_name);
    oppTitle = str(opp?.title);
  }

  const resolvedFunder = overrideFunder ?? existingFunder ?? oppFunder ?? '';
  if (!resolvedFunder) {
    return {
      ok: false,
      error:
        'No funder name is on the linked opportunity. Ask the user who the funder is and pass funder_name.',
    };
  }

  const awarded = num(app.amount_awarded);
  const requested = num(app.amount_requested);
  const resolvedAmount = awarded ?? requested;
  const resolvedTitle = existingGrantName ?? existingTitle ?? oppTitle;

  const patch: Record<string, unknown> = {};
  if (resolvedFunder !== existingFunder) patch.funder_name = resolvedFunder;
  if (!existingTitle && resolvedTitle) patch.title = resolvedTitle;
  if (!existingGrantName && resolvedTitle) patch.grant_name = resolvedTitle;
  if (awarded === null && resolvedAmount !== null) patch.amount_awarded = resolvedAmount;

  if (Object.keys(patch).length === 0) {
    return awardResult(
      { id: applicationId, funder_name: resolvedFunder, amount: resolvedAmount },
      applicationId,
      true,
    );
  }

  const { data: updated, error: updateError } = await ctx.db
    .from('nonprofit_grant_applications')
    .update(patch)
    .eq('id', applicationId)
    .eq('nonprofit_id', nonprofitId)
    .select('id,funder_name,amount_awarded,amount_requested')
    .limit(1);

  if (updateError) return { ok: false, error: 'Could not record the awarded grant.' };
  const row = (Array.isArray(updated) ? updated[0] : null) as Record<string, unknown> | null;
  if (!row) return { ok: false, error: 'Could not read back the awarded grant.' };
  return awardResult(
    {
      id: String(row.id ?? applicationId),
      funder_name: str(row.funder_name) ?? resolvedFunder,
      amount: num(row.amount_awarded ?? row.amount_requested) ?? resolvedAmount,
    },
    applicationId,
    false,
  );
};

/**
 * Allocate part of an awarded grant to a program.
 *
 * Writes `status: 'proposed'`, never `approved`. The row itself is a proposal
 * even after the staged action is approved, because approving "Phil may write
 * this row" and approving "this money is committed to this program" are two
 * different decisions and the table models them separately.
 */
const proposeGrantAllocationHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };

  const grantId = typeof args.grant_id === 'string' ? args.grant_id.trim() : '';
  const programId = typeof args.program_id === 'string' ? args.program_id.trim() : '';
  const rawAmount = typeof args.allocated_amount === 'number' ? args.allocated_amount : NaN;

  if (!grantId) return { ok: false, error: 'grant_id is required' };
  if (!programId) return { ok: false, error: 'program_id is required' };
  if (!Number.isFinite(rawAmount) || rawAmount < 0) {
    return { ok: false, error: 'allocated_amount must be a number of zero or more' };
  }

  const { data: grantRows, error: grantError } = await ctx.db
    .from('nonprofit_grant_applications')
    .select('id,funder_name,grant_name,title,status,nonprofit_id')
    .eq('id', grantId)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (grantError) return { ok: false, error: 'Could not read that grant.' };
  const grant = (Array.isArray(grantRows) ? grantRows[0] : null) as Record<string, unknown> | null;
  if (!grant || grant.status !== AWARDED_STATUS) {
    return {
      ok: false,
      error:
        'No awarded grant with that id in this workspace. If the grant was just won, record it first with record_awarded_grant.',
    };
  }

  const { data: programRows, error: programError } = await ctx.db
    .from('nonprofit_programs')
    .select('id,name,nonprofit_id')
    .eq('id', programId)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (programError) return { ok: false, error: 'Could not read that program.' };
  const program = (Array.isArray(programRows) ? programRows[0] : null) as Record<
    string,
    unknown
  > | null;
  if (!program) return { ok: false, error: 'Program not found in this workspace' };

  const costCategory = typeof args.cost_category === 'string' ? args.cost_category.trim() : '';
  const restriction =
    typeof args.restriction_basis === 'string' ? args.restriction_basis.trim() : '';

  const { data: inserted, error: insertError } = await ctx.db
    .from('grant_allocations')
    .insert({
      nonprofit_id: nonprofitId,
      grant_id: grantId,
      program_id: programId,
      allocated_amount: rawAmount,
      status: ALLOCATION_PROPOSED,
      cost_category: costCategory || null,
      restriction_basis: restriction || null,
      provenance: { source: 'phil_staged_action', capability: 'propose_grant_allocation' },
    })
    .select('id')
    .limit(1);

  if (insertError) return { ok: false, error: 'Could not record the allocation.' };
  const row = (Array.isArray(inserted) ? inserted[0] : null) as Record<string, unknown> | null;
  const grantLabel = String(grant.funder_name ?? grant.grant_name ?? grant.title ?? 'this grant');

  return {
    ok: true,
    data: {
      allocationId: (row?.id as string | null) ?? null,
      grantId,
      programId,
      allocatedAmount: rawAmount,
      status: ALLOCATION_PROPOSED,
      message: `Proposed ${rawAmount} from ${grantLabel} to ${String(program.name ?? 'this program')}.`,
    },
    provenance: {
      source: 'grant_allocations',
      sourceId: (row?.id as string | null) ?? undefined,
      asOf: new Date().toISOString(),
    },
  };
};

const recordAwardedGrant: Capability = {
  name: 'record_awarded_grant',
  description:
    'Use when a grant application has been WON and the user wants it on the books, or when ' +
    'they ask why an awarded grant does not appear in their finances. Turns an application ' +
    'already marked awarded into an awarded-grant record, which is what an allocation can ' +
    'then draw from. It does NOT decide that a grant was won: an application in any other ' +
    'status is rejected. Confirm the application with the user before calling.',
  access: 'write',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      grant_application_id: { type: 'string', description: 'Id of the awarded application.' },
      funder_name: {
        type: 'string',
        description:
          'Only when the linked opportunity carries no funder name. Ask the user; do not guess.',
      },
    },
    required: ['grant_application_id'],
  },
  output: {
    type: 'object',
    description: 'The awarded grant record now available to fund programs.',
    fields: { grantId: { type: 'string' }, funderName: { type: 'string' } },
  },
  preconditions: { requiresAuth: true },
  handler: recordAwardedGrantHandler,
  tags: ['grants', 'funding', 'operating-loop'],
};

const proposeGrantAllocation: Capability = {
  name: 'propose_grant_allocation',
  description:
    'Use when the user wants to say which program a grant pays for, or asks how a grant is ' +
    'being spent and no allocation exists yet. Allocates an amount from an awarded grant to ' +
    'one program, recorded as proposed. Requires an awarded grant record: if the grant was ' +
    'just won, call record_awarded_grant first. Confirm the grant, the program and the amount ' +
    'with the user before calling.',
  access: 'write',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      grant_id: { type: 'string', description: 'Id of the awarded grant to draw from.' },
      program_id: { type: 'string', description: 'Id of the program the money funds.' },
      allocated_amount: {
        type: 'number',
        description: 'Amount allocated to this program, zero or more.',
        minimum: 0,
      },
      cost_category: {
        type: 'string',
        description: 'Optional cost category this allocation covers, e.g. "Personnel".',
      },
      restriction_basis: {
        type: 'string',
        description: 'Optional note on what restricts this money, in the funder’s own terms.',
      },
    },
    required: ['grant_id', 'program_id', 'allocated_amount'],
  },
  output: {
    type: 'object',
    description: 'The proposed allocation.',
    fields: { allocationId: { type: 'string' }, allocatedAmount: { type: 'number' } },
  },
  preconditions: { requiresAuth: true },
  handler: proposeGrantAllocationHandler,
  tags: ['grants', 'programs', 'funding', 'operating-loop'],
};

/**
 * The awarded grants on the books: the rows an allocation can draw from.
 */
const listAwardedGrantsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const rawLimit = typeof args.limit === 'number' ? args.limit : 10;
  const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), 25);

  const { data, error } = await ctx.db
    .from('nonprofit_grant_applications')
    .select(
      'id, funder_name, grant_name, title, notes, amount_awarded, amount_requested, program_id, project_period_start, project_period_end, updated_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .eq('status', AWARDED_STATUS)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false, error: 'Could not read the awarded grants.' };

  const rows = Array.isArray(data) ? data : [];
  const grants: Array<Record<string, unknown>> = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      funderName: str(r.funder_name),
      title: str(r.grant_name) ?? str(r.title) ?? str(r.notes),
      amount: num(r.amount_awarded ?? r.amount_requested),
      programId: str(r.program_id),
      periodStart: str(r.project_period_start),
      periodEnd: str(r.project_period_end),
      sourceSystem: 'nonprofit_grant_applications',
      updatedAt: str(r.updated_at),
    };
  });

  const truncated = rows.length >= limit;
  const slice = await resolveAwardedGrantsCoverage(ctx, grants.length, limit, truncated);
  return {
    ok: true,
    data: { nonprofitId, grants, ...slice },
    provenance: { source: 'nonprofit_grant_applications', asOf: new Date().toISOString() },
  };
};

const listAwardedGrants: Capability = {
  name: 'list_awarded_grants',
  description:
    'Use when the user names a grant that has been WON and wants to allocate it, spend it, ' +
    'or asks which awarded grants are on the books. Lists the awarded-grant records ' +
    '(funder, title, amount, id) that propose_grant_allocation draws from. Call this ' +
    'BEFORE propose_grant_allocation to find the grant_id. Distinct from ' +
    'list_grant_applications, which is the pipeline of applications: a grant appears here ' +
    'only once it has been recorded as awarded.',
  access: 'read',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum grants to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Awarded grants with the ids an allocation references.',
    fields: { count: { type: 'number' }, grants: { type: 'array' } },
  },
  preconditions: { requiresAuth: true },
  handler: listAwardedGrantsHandler,
  tags: ['grants', 'funding', 'operating-loop'],
};

/**
 * The read that finds an awarded grant. Exported APART from the write cluster:
 * `WRITE_CAPABILITIES` spreads `GRANT_FUNDING_CAPABILITIES` into the stage-only
 * action tools, and a read in that list would be dropped by `createActionTools`
 * (correctly) while breaking the write-count invariants its tests pin.
 */
export const GRANT_FUNDING_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  listAwardedGrants,
]);

/** The two writes that make the funding-to-work arrow reachable. */
export const GRANT_FUNDING_CAPABILITIES: readonly Capability[] = Object.freeze([
  recordAwardedGrant,
  proposeGrantAllocation,
]);
