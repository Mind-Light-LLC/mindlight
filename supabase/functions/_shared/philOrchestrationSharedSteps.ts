/**
 * Source-agnostic orchestration steps shared across all import graphs
 * (website, Facebook, spreadsheet). Only ingestion differs per source;
 * validate → draft → map-push are universal.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { DEFAULT_ORCH_PARALLEL_BUDGET } from './philOrchestrationAdvanced.ts';
import {
  completeOrchestrationStepRow,
  insertOrchestrationStepRow,
  upsertOrchestrationArtifact,
} from './philOrchestrationStore.ts';
import type { SiteImportExtraction, SiteImportProgramDraft } from './philWebsiteImport.ts';

/** Alias: all import graphs produce this shape regardless of source. */
export type OrchestrationExtraction = SiteImportExtraction;

const MAX_ORCH_DRAFT_ITEMS = 12;
const MAX_BULLET_LEN = 160;

function trunc(s: string, max: number): string {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

// ─── Validate ────────────────────────────────────────────────────────────────

export type ValidatedProgramsArtifact = {
  accepted: Array<SiteImportProgramDraft & { importReview?: 'low_confidence' | 'none' }>;
  rejected: Array<{ reason: string; raw?: unknown }>;
  warnings: string[];
};

/**
 * Source-agnostic validation of extracted program candidates.
 * Filters by name presence and confidence threshold.
 */
export function validateProgramCandidates(
  extraction: OrchestrationExtraction,
): ValidatedProgramsArtifact {
  const programs = Array.isArray(extraction?.programs) ? extraction.programs : [];
  const accepted: Array<SiteImportProgramDraft & { importReview?: 'low_confidence' | 'none' }> = [];
  const rejected: Array<{ reason: string; raw?: unknown }> = [];
  const warnings: string[] = [];

  for (const raw of programs) {
    const p = raw as SiteImportProgramDraft;
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name) {
      rejected.push({ reason: 'missing_name', raw });
      continue;
    }
    const cfl = typeof p.confidence === 'number' ? p.confidence : 0.5;
    if (cfl < 0.1) {
      rejected.push({ reason: 'very_low_confidence', raw });
      continue;
    }
    if (cfl < 0.2) {
      accepted.push({ ...p, importReview: 'low_confidence' });
      continue;
    }
    accepted.push({ ...p, importReview: 'none' });
  }

  if (accepted.length === 0 && programs.length > 0) {
    warnings.push('No program candidates passed validation (names/confidence).');
  }
  return { accepted, rejected, warnings };
}

// ─── Draft Work Items ────────────────────────────────────────────────────────

/** Bounded previews for chat UI + demos (paired 1:1 with queued `phil_work_items`). */
export type ProgramDraftItemPreview = {
  workItemId: string;
  domain: 'program';
  title: string;
  bullets: string[];
  confidence: number | null;
  selected: boolean;
};

function buildProgramDraftBullets(p: SiteImportProgramDraft, sourceLabel: string): string[] {
  const bullets: string[] = [];
  const desc = typeof p.description === 'string' ? p.description.trim() : '';
  if (desc) bullets.push(trunc(desc, MAX_BULLET_LEN));
  const ev = typeof p.evidence === 'string' ? p.evidence.trim() : '';
  if (ev) bullets.push(trunc(`Evidence: ${ev}`, MAX_BULLET_LEN));
  bullets.push(trunc(`Source: ${sourceLabel}`, MAX_BULLET_LEN));
  return bullets.slice(0, 4);
}

export type DraftProgramWorkItemsArgs = {
  admin: SupabaseClient;
  runId: string;
  nonprofitId: string;
  conversationId: string | null;
  requestedByUserId: string | null;
  sourceLabel: string;
  pipeline: string;
  approvalRouteOrigin: string;
  traceOrigin: string;
  buildIdempotencyKey: (nonprofitId: string, runId: string, name: string) => Promise<string>;
};

export type DraftProgramWorkItemsResult = {
  workItemIds: string[];
  draftItems: ProgramDraftItemPreview[];
};

/**
 * Source-agnostic: creates phil_work_items from validated program candidates.
 * Records the orchestration step and artifact.
 */
export async function draftProgramWorkItems(
  validated: ValidatedProgramsArtifact,
  args: DraftProgramWorkItemsArgs,
): Promise<DraftProgramWorkItemsResult> {
  await insertOrchestrationStepRow(args.admin, args.runId, {
    stepId: 'draft_program_work_items',
    kind: 'draft_program_work_items',
    status: 'running',
    inputArtifactKeys: ['validated_program_candidates_v1'],
    outputArtifactKey: 'program_work_items_v1',
  });

  const workItemIds: string[] = [];
  const draftItems: ProgramDraftItemPreview[] = [];

  for (const p of validated.accepted) {
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name) continue;
    const idempotencyKey = await args.buildIdempotencyKey(args.nonprofitId, args.runId, name);
    const desc =
      typeof p.description === 'string' && p.description.trim()
        ? p.description.trim().slice(0, 2000)
        : 'Draft from import — review before creating a program.';
    const evidenceSnip =
      typeof p.evidence === 'string' && p.evidence.trim() ? p.evidence.trim().slice(0, 500) : null;
    const importReview =
      p.importReview === 'low_confidence' ? ('low_confidence' as const) : undefined;
    const draftPayload: Record<string, unknown> = {
      name: p.name.trim(),
      description: desc,
      idempotencyKey,
      status: 'planning',
      importMetadata: {
        sourceLabel: args.sourceLabel,
        orchestrationRunId: args.runId,
        confidence: typeof p.confidence === 'number' ? p.confidence : null,
        evidenceSnippet: evidenceSnip,
        pipeline: args.pipeline,
        ...(importReview ? { importReview } : {}),
      },
    };
    const draft_action = {
      actionName: 'program-create' as const,
      nonprofitId: args.nonprofitId,
      payload: draftPayload,
    };
    const { data, error } = await args.admin
      .from('phil_work_items')
      .insert({
        nonprofit_id: args.nonprofitId,
        assistant_key: 'phil',
        conversation_id: args.conversationId,
        task_id: null,
        capability_key: 'programs.import',
        title: `Program draft: ${name.slice(0, 100)}`,
        description: `${desc} (source: ${args.sourceLabel})`,
        status: 'pending_approval',
        priority: 'normal',
        draft_action,
        approval_route: { origin: args.approvalRouteOrigin, mode: 'queue_program_drafts' },
        trace: {
          origin: args.traceOrigin,
          orchestrationRunId: args.runId,
          quotas: DEFAULT_ORCH_PARALLEL_BUDGET,
          step: 'draft_program_work_items',
        },
        requested_by: args.requestedByUserId,
      })
      .select('id')
      .single();
    if (!error && data && typeof (data as { id?: string }).id === 'string') {
      const wid = (data as { id: string }).id;
      workItemIds.push(wid);
      const importMeta = draftPayload.importMetadata as Record<string, unknown>;
      await args.admin
        .from('phil_work_items')
        .update({
          draft_action: {
            actionName: 'program-create',
            nonprofitId: args.nonprofitId,
            payload: {
              ...draftPayload,
              importMetadata: { ...importMeta, workItemId: wid },
            },
          },
        })
        .eq('id', wid);
      if (draftItems.length < MAX_ORCH_DRAFT_ITEMS) {
        draftItems.push({
          workItemId: wid,
          domain: 'program',
          title: trunc(name, 200),
          bullets: buildProgramDraftBullets(p, args.sourceLabel),
          confidence: typeof p.confidence === 'number' ? p.confidence : null,
          selected: true,
        });
      }
    }
  }

  await upsertOrchestrationArtifact(
    args.admin,
    args.runId,
    'program_work_items_v1',
    'program_work_items_v1',
    {
      workItemIds,
      count: workItemIds.length,
    },
  );
  await completeOrchestrationStepRow(args.admin, args.runId, 'draft_program_work_items', {
    status: 'completed',
    metadata: { workItemsCreated: workItemIds.length },
  });

  return { workItemIds, draftItems };
}

// ─── Map Push Prompt ─────────────────────────────────────────────────────────

export type CreateMapPushPromptArgs = {
  admin: SupabaseClient;
  runId: string;
  nonprofitId: string;
  conversationId: string | null;
  requestedByUserId: string | null;
  programDraftIds: string[];
};

/**
 * Final orchestration step: creates a "push to map" review work item
 * so the user can approve discovered programs for the Discovery Map.
 */
export async function createMapPushPromptWorkItem(
  args: CreateMapPushPromptArgs,
): Promise<{ ok: true; workItemId: string } | { ok: false; error: string }> {
  await insertOrchestrationStepRow(args.admin, args.runId, {
    stepId: 'map_push_prompt',
    kind: 'map_push_prompt',
    status: 'running',
    inputArtifactKeys: ['program_work_items_v1'],
    outputArtifactKey: 'map_push_prompt_v1',
  });

  const count = args.programDraftIds.length;
  const title = `Push ${count} discovered program${count !== 1 ? 's' : ''} to the Discovery Map?`;

  const { data, error } = await args.admin
    .from('phil_work_items')
    .insert({
      nonprofit_id: args.nonprofitId,
      assistant_key: 'phil',
      conversation_id: args.conversationId,
      task_id: null,
      capability_key: 'map.push_review',
      title,
      description: `Review and approve to display ${count} program(s) on the public Discovery Map.`,
      status: 'pending_approval',
      priority: 'normal',
      draft_action: {
        actionName: 'map-push-programs' as const,
        nonprofitId: args.nonprofitId,
        payload: {
          programDraftIds: args.programDraftIds,
          orchestrationRunId: args.runId,
        },
      },
      approval_route: { origin: 'orchestration', mode: 'map_push_review' },
      trace: {
        origin: 'orchestration.map_push_prompt',
        orchestrationRunId: args.runId,
        step: 'map_push_prompt',
      },
      requested_by: args.requestedByUserId,
    })
    .select('id')
    .single();

  if (error || !data || typeof (data as { id?: string }).id !== 'string') {
    await completeOrchestrationStepRow(args.admin, args.runId, 'map_push_prompt', {
      status: 'failed',
      error: error?.message || 'Failed to create map push work item',
    });
    return { ok: false, error: error?.message || 'Failed to create map push work item' };
  }

  const workItemId = (data as { id: string }).id;

  await upsertOrchestrationArtifact(
    args.admin,
    args.runId,
    'map_push_prompt_v1',
    'map_push_prompt_v1',
    {
      workItemId,
      programDraftIds: args.programDraftIds,
      count,
    },
  );
  await completeOrchestrationStepRow(args.admin, args.runId, 'map_push_prompt', {
    status: 'completed',
    metadata: { workItemId, programCount: count },
  });

  return { ok: true, workItemId };
}
