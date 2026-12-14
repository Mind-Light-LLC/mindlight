/**
 * Persistence for phil orchestration runs / steps / artifacts (service-role from Edge).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export type OrchestrationRunStatus =
  'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'partial';

export type OrchestrationStepStatus = 'queued' | 'running' | 'completed' | 'failed' | 'skipped';

export type CreateOrchestrationRunInput = {
  nonprofitId: string;
  requestedBy: string | null;
  conversationId: string | null;
  source: string;
  graphKind: string;
  input: Record<string, unknown>;
};

export async function insertOrchestrationRun(
  admin: SupabaseClient,
  row: CreateOrchestrationRunInput,
): Promise<{ ok: true; runId: string } | { ok: false; error: string }> {
  const { data, error } = await admin
    .from('phil_orchestration_runs')
    .insert({
      nonprofit_id: row.nonprofitId,
      requested_by: row.requestedBy,
      conversation_id: row.conversationId,
      source: row.source.slice(0, 64),
      graph_kind: row.graphKind.slice(0, 64),
      status: 'queued',
      input: row.input,
    })
    .select('id')
    .maybeSingle();

  if (error || !data || typeof (data as { id?: unknown }).id !== 'string') {
    return { ok: false, error: error?.message || 'Failed to create orchestration run' };
  }
  return { ok: true, runId: (data as { id: string }).id };
}

export async function patchOrchestrationRun(
  admin: SupabaseClient,
  runId: string,
  patch: {
    status?: OrchestrationRunStatus;
    summary?: Record<string, unknown>;
    error?: string | null;
    started_at?: string | null;
    completed_at?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const body: Record<string, unknown> = {};
  if (patch.status != null) body.status = patch.status;
  if (patch.summary != null) body.summary = patch.summary;
  if (patch.error !== undefined) body.error = patch.error;
  if (patch.started_at !== undefined) body.started_at = patch.started_at;
  if (patch.completed_at !== undefined) body.completed_at = patch.completed_at;

  const { error } = await admin.from('phil_orchestration_runs').update(body).eq('id', runId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function insertOrchestrationStepRow(
  admin: SupabaseClient,
  runId: string,
  row: {
    stepId: string;
    kind: string;
    status: OrchestrationStepStatus;
    inputArtifactKeys: string[];
    outputArtifactKey?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await admin.from('phil_orchestration_steps').insert({
    run_id: runId,
    step_id: row.stepId.slice(0, 128),
    kind: row.kind.slice(0, 128),
    status: row.status,
    input_artifact_keys: row.inputArtifactKeys,
    output_artifact_key: row.outputArtifactKey ?? null,
    started_at: row.status === 'running' ? new Date().toISOString() : null,
    metadata: row.metadata ?? {},
  });
  if (error?.code === '23505') {
    const up = await admin
      .from('phil_orchestration_steps')
      .update({
        status: row.status,
        kind: row.kind.slice(0, 128),
        input_artifact_keys: row.inputArtifactKeys,
        output_artifact_key: row.outputArtifactKey ?? null,
        started_at: row.status === 'running' ? new Date().toISOString() : null,
        metadata: row.metadata ?? {},
        error: null,
      })
      .eq('run_id', runId)
      .eq('step_id', row.stepId.slice(0, 128));
    if (up.error) return { ok: false, error: up.error.message };
    return { ok: true };
  }
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function completeOrchestrationStepRow(
  admin: SupabaseClient,
  runId: string,
  stepId: string,
  patch: {
    status: Extract<OrchestrationStepStatus, 'completed' | 'failed' | 'skipped'>;
    error?: string | null;
    /** Merged onto existing step metadata when present. */
    metadata?: Record<string, unknown>;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const body: Record<string, unknown> = {
    status: patch.status,
    completed_at: new Date().toISOString(),
    error: patch.error ?? null,
  };
  if (patch.metadata && typeof patch.metadata === 'object') {
    const { data: existing } = await admin
      .from('phil_orchestration_steps')
      .select('metadata')
      .eq('run_id', runId)
      .eq('step_id', stepId.slice(0, 128))
      .maybeSingle();
    const prev =
      existing &&
      typeof (existing as { metadata?: unknown }).metadata === 'object' &&
      (existing as { metadata?: Record<string, unknown> }).metadata !== null
        ? (existing as { metadata: Record<string, unknown> }).metadata || {}
        : {};
    body.metadata = { ...prev, ...patch.metadata };
  }

  const { error } = await admin
    .from('phil_orchestration_steps')
    .update(body)
    .eq('run_id', runId)
    .eq('step_id', stepId.slice(0, 128));
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function upsertOrchestrationArtifact(
  admin: SupabaseClient,
  runId: string,
  artifactKey: string,
  schemaKey: string,
  payload: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = artifactKey.slice(0, 256);
  const schema = schemaKey.slice(0, 256);

  const { error } = await admin.from('phil_orchestration_artifacts').upsert(
    {
      run_id: runId,
      artifact_key: key,
      schema_key: schema,
      payload,
    },
    { onConflict: 'run_id,artifact_key' },
  );

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
