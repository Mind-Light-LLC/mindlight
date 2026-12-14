/**
 * Shared durable orchestration: public URL → crawl → extract → validate → program draft work items → map push.
 * Used by `phil-staged-runtime` (Programs tab) and the programs view import.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  completeOrchestrationStepRow,
  insertOrchestrationRun,
  insertOrchestrationStepRow,
  patchOrchestrationRun,
  upsertOrchestrationArtifact,
} from './philOrchestrationStore.ts';
import {
  buildSiteImportExtractionPrompt,
  crawlSiteForText,
  geminiExtractSiteEntities,
  MIN_IMPORT_CORPUS_CHARS,
} from './philWebsiteImport.ts';
import { buildWebsiteImportProgramIdempotencyKey } from './websiteImportIdempotency.ts';
import {
  createMapPushPromptWorkItem,
  draftProgramWorkItems,
  type ProgramDraftItemPreview,
  validateProgramCandidates,
} from './philOrchestrationSharedSteps.ts';

const RECENT_IMPORT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Re-export for backward compat with consumers expecting this type name. */
export type WebsiteImportProgramDraftItemPreview = ProgramDraftItemPreview;

export type WebsiteImportOrchestrationSource = 'phil_staged_runtime' | 'programs_view';

export type RunWebsiteImportProgramsOrchestrationArgs = {
  admin: SupabaseClient;
  nonprofitId: string;
  requestedByUserId: string | null;
  conversationId: string | null;
  source: WebsiteImportOrchestrationSource;
  siteUrl: string;
  orgName: string | null;
  geminiKey: string;
};

async function findRecentWebsiteImportRunForUrl(
  admin: SupabaseClient,
  nonprofitId: string,
  url: string,
): Promise<{ id: string; created_at: string; status: string } | null> {
  const since = new Date(Date.now() - RECENT_IMPORT_WINDOW_MS).toISOString();
  const { data, error } = await admin
    .from('phil_orchestration_runs')
    .select('id, created_at, status, input')
    .eq('nonprofit_id', nonprofitId)
    .eq('graph_kind', 'website_import_programs')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error || !Array.isArray(data)) return null;
  const norm = url.trim();
  for (const row of data) {
    const inp = row.input as { url?: string } | undefined;
    if (inp && typeof inp.url === 'string' && inp.url.trim() === norm) {
      return {
        id: row.id as string,
        created_at: row.created_at as string,
        status: String(row.status),
      };
    }
  }
  return null;
}

export async function runWebsiteImportProgramsOrchestration(
  args: RunWebsiteImportProgramsOrchestrationArgs,
): Promise<
  | {
      ok: true;
      orchestrationRunId: string;
      workItemIds: string[];
      workItemCount: number;
      programsSeen: number;
      programsAccepted: number;
      draftItems: WebsiteImportProgramDraftItemPreview[];
      duplicateUrlWarning: {
        previousRunId: string;
        previousRunCreatedAt: string;
        previousStatus: string;
      } | null;
    }
  | { ok: false; orchestrationRunId: string | null; error: string }
> {
  const urlTrim = args.siteUrl.trim();
  const duplicatePrior = await findRecentWebsiteImportRunForUrl(
    args.admin,
    args.nonprofitId,
    urlTrim,
  );
  const duplicateUrlWarning = duplicatePrior
    ? {
        previousRunId: duplicatePrior.id,
        previousRunCreatedAt: duplicatePrior.created_at,
        previousStatus: duplicatePrior.status,
      }
    : null;
  const traceOrigin =
    args.source === 'programs_view' ? 'programs_view.import' : 'phil-staged-runtime.website-import';
  const approvalRouteOrigin = 'phil-staged-runtime';

  const created = await insertOrchestrationRun(args.admin, {
    nonprofitId: args.nonprofitId,
    requestedBy: args.requestedByUserId,
    conversationId: args.conversationId,
    source: args.source,
    graphKind: 'website_import_programs',
    input: { url: urlTrim },
  });
  if (!created.ok) {
    return { ok: false, orchestrationRunId: null, error: created.error };
  }
  const runId = created.runId;
  const started = new Date().toISOString();

  await patchOrchestrationRun(args.admin, runId, {
    status: 'running',
    started_at: started,
    error: null,
  });

  const failRun = async (msg: string, stepId?: string) => {
    if (stepId) {
      await completeOrchestrationStepRow(args.admin, runId, stepId, {
        status: 'failed',
        error: msg,
      });
    }
    await patchOrchestrationRun(args.admin, runId, {
      status: 'failed',
      error: msg.slice(0, 2000),
      completed_at: new Date().toISOString(),
    });
  };

  try {
    await insertOrchestrationStepRow(args.admin, runId, {
      stepId: 'crawl_site',
      kind: 'crawl_site',
      status: 'running',
      inputArtifactKeys: [],
      outputArtifactKey: 'site_corpus_v1',
    });

    const crawl = await crawlSiteForText(urlTrim);
    if (!crawl.ok) {
      await failRun(crawl.error || 'Crawl failed', 'crawl_site');
      return { ok: false, orchestrationRunId: runId, error: crawl.error || 'Crawl failed' };
    }

    await upsertOrchestrationArtifact(args.admin, runId, 'site_corpus_v1', 'site_corpus_v1', {
      url: urlTrim,
      corpus: crawl.corpus,
      pagesFetched: crawl.pages.length,
      corpusChars: crawl.corpus.length,
      warnings: [],
    });
    await completeOrchestrationStepRow(args.admin, runId, 'crawl_site', {
      status: 'completed',
      metadata: {
        pagesFetched: crawl.pages.length,
        corpusChars: crawl.corpus.length,
        minCorpusTargetChars: MIN_IMPORT_CORPUS_CHARS,
      },
    });

    await insertOrchestrationStepRow(args.admin, runId, {
      stepId: 'extract_program_candidates',
      kind: 'extract_program_candidates',
      status: 'running',
      inputArtifactKeys: ['site_corpus_v1'],
      outputArtifactKey: 'program_candidates_v1',
    });

    const { system, user: userPrompt } = buildSiteImportExtractionPrompt(
      crawl.corpus,
      args.orgName,
    );
    const extraction = await geminiExtractSiteEntities(args.geminiKey, system, userPrompt);
    await upsertOrchestrationArtifact(
      args.admin,
      runId,
      'program_candidates_v1',
      'program_candidates_v1',
      {
        programs: extraction.programs ?? [],
        campaigns: extraction.campaigns ?? [],
        programsSeen: Array.isArray(extraction.programs) ? extraction.programs.length : 0,
        warnings: [],
      },
    );
    await completeOrchestrationStepRow(args.admin, runId, 'extract_program_candidates', {
      status: 'completed',
      metadata: {
        rawProgramsCount: Array.isArray(extraction.programs) ? extraction.programs.length : 0,
      },
    });

    await insertOrchestrationStepRow(args.admin, runId, {
      stepId: 'validate_program_candidates',
      kind: 'validate_program_candidates',
      status: 'running',
      inputArtifactKeys: ['program_candidates_v1'],
      outputArtifactKey: 'validated_program_candidates_v1',
    });

    const validated = validateProgramCandidates(extraction);
    const rejectedCounts: Record<string, number> = {};
    for (const r of validated.rejected) {
      rejectedCounts[r.reason] = (rejectedCounts[r.reason] ?? 0) + 1;
    }
    await upsertOrchestrationArtifact(
      args.admin,
      runId,
      'validated_program_candidates_v1',
      'validated_program_candidates_v1',
      {
        ...validated,
        rejectedCounts,
      } as unknown as Record<string, unknown>,
    );
    await completeOrchestrationStepRow(args.admin, runId, 'validate_program_candidates', {
      status: 'completed',
      metadata: {
        programsAccepted: validated.accepted.length,
        programsRejected: validated.rejected.length,
        rejectedCounts,
      },
    });

    const { workItemIds, draftItems } = await draftProgramWorkItems(validated, {
      admin: args.admin,
      runId,
      nonprofitId: args.nonprofitId,
      conversationId: args.conversationId,
      requestedByUserId: args.requestedByUserId,
      sourceLabel: urlTrim,
      pipeline: 'website_import_orchestration_v1',
      approvalRouteOrigin,
      traceOrigin,
      buildIdempotencyKey: buildWebsiteImportProgramIdempotencyKey,
    });

    if (workItemIds.length > 0) {
      await createMapPushPromptWorkItem({
        admin: args.admin,
        runId,
        nonprofitId: args.nonprofitId,
        conversationId: args.conversationId,
        requestedByUserId: args.requestedByUserId,
        programDraftIds: workItemIds,
      });
    }

    const programsSeen = Array.isArray(extraction.programs) ? extraction.programs.length : 0;
    await patchOrchestrationRun(args.admin, runId, {
      status: 'completed',
      completed_at: new Date().toISOString(),
      summary: {
        programsSeen,
        programsAccepted: validated.accepted.length,
        workItemCount: workItemIds.length,
        orchestrationRunId: runId,
        url: urlTrim,
        duplicateUrlWarning,
      },
      error: null,
    });

    return {
      ok: true,
      orchestrationRunId: runId,
      workItemIds,
      workItemCount: workItemIds.length,
      programsSeen,
      programsAccepted: validated.accepted.length,
      draftItems,
      duplicateUrlWarning,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Orchestrated import failed';
    await args.admin
      .from('phil_orchestration_steps')
      .update({
        status: 'failed',
        completed_at: new Date().toISOString(),
        error: msg.slice(0, 2000),
      })
      .eq('run_id', runId)
      .eq('status', 'running');
    await patchOrchestrationRun(args.admin, runId, {
      status: 'failed',
      error: msg.slice(0, 2000),
      completed_at: new Date().toISOString(),
    });
    return { ok: false, orchestrationRunId: runId, error: msg };
  }
}
