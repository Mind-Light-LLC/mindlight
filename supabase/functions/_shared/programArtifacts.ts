/**
 * Program artifact + spine persistence helpers (Edge).
 */
import {
  buildProgramSpineFromRow,
  bumpSpineRevision,
  buildSpineContextPack,
} from './programSpineV1.ts';
import type { getSupabaseClient } from './domainRouter.ts';

export { buildProgramSpineFromRow, bumpSpineRevision, buildSpineContextPack };

const ARTIFACT_TYPES = new Set([
  'program_page',
  'theory_of_change',
  'budget',
  'grant_proposal',
  'grant_report',
  'beneficiary_roster',
  'delivery_plan',
  'partner_mou',
  'outcomes_scorecard',
  'me_plan',
  'impact_report',
  'donor_update',
  'board_report',
  'campaign_copy',
  'custom_document',
]);

const INTERNAL_ONLY = new Set(['beneficiary_roster']);

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}

export async function persistSpineUpdate(
  supabase: { from: (t: string) => any },
  nonprofitId: string,
  programId: string,
  patch: {
    kpis?: unknown;
    budget?: number | null;
    beneficiaries_served?: number | null;
    workspace_config?: Record<string, unknown>;
    campaign_id?: string | null;
  },
) {
  const { data: row, error: fetchErr } = await supabase
    .from('nonprofit_programs')
    .select('*, nonprofits(jurisdiction_code, country)')
    .eq('id', programId)
    .eq('nonprofit_id', nonprofitId)
    .single();
  if (fetchErr || !row) throw new Error('Program not found');

  let spine = buildProgramSpineFromRow(row as Record<string, unknown>);
  const wc =
    patch.workspace_config ??
    (asRecord(row.workspace_config) ? { ...(asRecord(row.workspace_config) as object) } : {});

  if (patch.kpis !== undefined) {
    const kpisObj = asRecord(patch.kpis);
    if (kpisObj && Array.isArray(kpisObj.targets)) {
      spine.outcomes.kpis = kpisObj.targets
        .map((row: unknown) => {
          const r = asRecord(row);
          return {
            metric: String(r?.metric ?? '').trim(),
            target: typeof r?.target === 'string' ? r.target : null,
            current: typeof r?.current === 'string' ? r.current : null,
            baseline_date: typeof r?.baseline_date === 'string' ? r.baseline_date : null,
            target_date: typeof r?.target_date === 'string' ? r.target_date : null,
          };
        })
        .filter((k) => k.metric);
    }
  }

  const spinePatch = asRecord(patch.workspace_config?.program_spine_v1);
  if (spinePatch) {
    if (Array.isArray(spinePatch.outcomes)) {
      /* noop legacy */
    }
    const outcomesObj = asRecord(spinePatch.outcomes);
    if (outcomesObj && Array.isArray(outcomesObj.kpis)) {
      spine.outcomes.kpis = outcomesObj.kpis as typeof spine.outcomes.kpis;
    }
    const budgetObj = asRecord(spinePatch.budget);
    if (budgetObj && Array.isArray(budgetObj.lines)) {
      spine.budget.lines = budgetObj.lines as typeof spine.budget.lines;
      spine.budget.total = Number(budgetObj.total) || spine.budget.total;
    }
    // Honor a deliberate budget currency the caller sends, the same way lines
    // and total are applied, so the stored spine keeps it instead of re-deriving
    // from the row. Without this the rebuilt spine's USD fallback was stamped
    // back into workspace_config and the (now-fixed) jurisdiction lookup could
    // never repair it.
    if (budgetObj && typeof budgetObj.currency === 'string' && budgetObj.currency.trim()) {
      spine.budget.currency = budgetObj.currency.trim();
    }
    const profileObj = asRecord(spinePatch.profile);
    if (profileObj) {
      spine.profile = { ...spine.profile, ...(profileObj as typeof spine.profile) };
    }
  }

  spine = bumpSpineRevision(spine);
  wc.program_spine_v1 = spine;

  const updatePayload: Record<string, unknown> = { workspace_config: wc };
  if (patch.kpis !== undefined) updatePayload.kpis = patch.kpis;
  if (patch.budget !== undefined) {
    updatePayload.budget = patch.budget;
    spine.budget.total = Number(patch.budget) || 0;
    wc.program_spine_v1 = spine;
    updatePayload.workspace_config = wc;
  }
  if (patch.beneficiaries_served !== undefined) {
    updatePayload.beneficiaries_served = patch.beneficiaries_served;
    spine.beneficiaries.servedCount = Number(patch.beneficiaries_served) || 0;
    wc.program_spine_v1 = spine;
    updatePayload.workspace_config = wc;
  }
  if (patch.campaign_id !== undefined) {
    updatePayload.campaign_id = patch.campaign_id;
    spine.campaigns.primaryCampaignId = patch.campaign_id;
    wc.program_spine_v1 = spine;
    updatePayload.workspace_config = wc;
  }

  const { data, error } = await supabase
    .from('nonprofit_programs')
    .update(updatePayload)
    .eq('id', programId)
    .eq('nonprofit_id', nonprofitId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { program: data, spine };
}

export async function listProgramArtifacts(
  supabase: { from: (t: string) => any },
  nonprofitId: string,
  programId: string,
) {
  const { data, error } = await supabase
    .from('program_artifacts')
    .select('*')
    .eq('nonprofit_id', nonprofitId)
    .eq('program_id', programId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createProgramArtifact(
  supabase: { from: (t: string) => any },
  args: {
    nonprofitId: string;
    programId: string;
    artifactType: string;
    title: string;
    content: Record<string, unknown>;
    spineRevision: number;
    createdBy?: string | null;
    lifecycleState?: string;
  },
) {
  if (!ARTIFACT_TYPES.has(args.artifactType)) {
    throw new Error(`Unknown artifact type: ${args.artifactType}`);
  }
  const { data, error } = await supabase
    .from('program_artifacts')
    .insert({
      nonprofit_id: args.nonprofitId,
      program_id: args.programId,
      artifact_type: args.artifactType,
      title: args.title,
      content: args.content,
      spine_revision_at_create: args.spineRevision,
      lifecycle_state: args.lifecycleState ?? 'draft',
      visibility: INTERNAL_ONLY.has(args.artifactType) ? 'internal' : 'internal',
      created_by: args.createdBy ?? null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Columns a caller may change on an existing artifact (EDGE-05).
 *
 * The patch arrives from the request body, and the update below runs on the
 * service role, so without this list a member could move an artifact to
 * another org or program (`nonprofit_id`, `program_id`), rewrite its `id`, or
 * forge `published_at` / `published_snapshot` without passing the approval
 * check. `published_at` and `published_snapshot` are still written, but only
 * by the publish branch below, never taken from the caller.
 */
const ARTIFACT_PATCH_COLUMNS: ReadonlySet<string> = new Set([
  'title',
  'content',
  'lifecycle_state',
  'visibility',
  'assigned_to',
  'assigned_role',
  'stale',
]);

/** Keep only the caller-editable columns; everything else is dropped. */
export function pickArtifactPatch(patch: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (ARTIFACT_PATCH_COLUMNS.has(key) && value !== undefined) safe[key] = value;
  }
  return safe;
}

export async function updateProgramArtifact(
  supabase: { from: (t: string) => any },
  nonprofitId: string,
  artifactId: string,
  requested: Record<string, unknown>,
) {
  const patch = pickArtifactPatch(requested);
  if (Object.keys(patch).length === 0) throw new Error('Nothing to update');
  const { data: existing, error: exErr } = await supabase
    .from('program_artifacts')
    .select('artifact_type, lifecycle_state')
    .eq('id', artifactId)
    .eq('nonprofit_id', nonprofitId)
    .single();
  if (exErr || !existing) throw new Error('Artifact not found');

  if (patch.lifecycle_state === 'published') {
    if (existing.lifecycle_state !== 'approved') {
      throw new Error('Only approved artifacts can be published');
    }
    if (INTERNAL_ONLY.has(existing.artifact_type)) {
      throw new Error('This artifact type cannot be published');
    }
    patch.published_at = new Date().toISOString();
    patch.published_snapshot = patch.content ?? undefined;
  }

  if (patch.visibility === 'public' && INTERNAL_ONLY.has(existing.artifact_type)) {
    throw new Error('Beneficiary roster cannot be shared publicly');
  }

  const { data, error } = await supabase
    .from('program_artifacts')
    .update(patch)
    .eq('id', artifactId)
    .eq('nonprofit_id', nonprofitId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function publishProgramPageArtifact(
  supabase: Pick<ReturnType<typeof getSupabaseClient>, 'from'>,
  nonprofitId: string,
  programId: string,
  artifact: Record<string, unknown>,
) {
  const content = asRecord(artifact.content);
  const sections = Array.isArray(content?.sections) ? content.sections : [];
  const overview = sections.map(asRecord).find((section) => section?.id === 'overview');
  const blurb =
    typeof overview?.bodyMarkdown === 'string'
      ? overview.bodyMarkdown.replace(/^#+\s*/gm, '').slice(0, 500)
      : null;

  try {
    const { data, error } = await supabase
      .from('nonprofit_programs')
      .update({
        show_in_public_profile: true,
        public_blurb: blurb,
      })
      .eq('id', programId)
      .eq('nonprofit_id', nonprofitId)
      .select('id, nonprofit_id, show_in_public_profile')
      .single();
    if (error) throw new Error(error.message);
    if (
      data?.id !== programId ||
      data?.nonprofit_id !== nonprofitId ||
      data?.show_in_public_profile !== true
    ) {
      throw new Error('The public row was not acknowledged');
    }
  } catch (cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(
      `Program publication failed: ${detail}. The artifact state may already be saved.`,
      { cause },
    );
  }
}

export function normalizeBeneficiaryRow(raw: Record<string, unknown>) {
  return {
    first_name: String(raw.first_name || raw['First Name'] || raw.FirstName || 'Unknown').trim(),
    last_name: String(raw.last_name || raw['Last Name'] || raw.LastName || '').trim() || null,
    email: String(raw.email || raw.Email || '').trim() || null,
    phone: String(raw.phone || raw.Phone || '').trim() || null,
    city: String(raw.city || raw.City || '').trim() || null,
    state: String(raw.state || raw.State || '').trim() || null,
    notes: String(raw.notes || raw.Notes || '').trim() || null,
    status: 'active',
  };
}
