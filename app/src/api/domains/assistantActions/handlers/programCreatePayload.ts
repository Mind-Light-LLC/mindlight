import type { AssistantActionPayload } from '../../assistantActionsTypes';
import { api } from '../../../client';
import { isProgramSpecUuid, parseProgramSpecV1, type ProgramSpecV1 } from '@lib/programSpecV1';
import { parseProgramSurfaceV1 } from '@lib/programSurfaceV1';
import { parseWebsiteImportLineage } from './websiteImportLineage';

const textFromPayload = (payload: AssistantActionPayload, key: string): string => {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
};

function objectFromPayload(payload: AssistantActionPayload, key: string): Record<string, unknown> {
  const value = payload[key];
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Staged-intake extras (`program_intake` approvals send `toCreateData` output,
 * whose workspace_config carries the composed surface + blueprint context),
 * rebuilt defensively rather than carried: the surface goes back through
 * `parseProgramSurfaceV1`, the one choke point every stored surface passes, so
 * an unknown module type or injected key is dropped here rather than persisted.
 */
function intakeWorkspaceConfigExtras(payload: AssistantActionPayload): Record<string, unknown> {
  const cfg = objectFromPayload(payload, 'workspace_config');
  const out: Record<string, unknown> = {};
  const surface = parseProgramSurfaceV1(cfg.program_surface_v1);
  if (surface.ok && surface.surface && surface.surface.modules.length > 0) {
    out.program_surface_v1 = surface.surface;
  }
  if (Array.isArray(cfg.categories)) {
    const categories = cfg.categories.filter(
      (c): c is string => typeof c === 'string' && c.trim().length > 0,
    );
    if (categories.length > 0) out.categories = categories;
  }
  if (typeof cfg.icon === 'string' && cfg.icon.trim().length > 0) out.icon = cfg.icon;
  const creation = cfg.creation_context;
  if (creation && typeof creation === 'object' && !Array.isArray(creation)) {
    out.creation_context = creation as Record<string, unknown>;
  }
  return out;
}

/** Flat `{ targets: [...] }` KPI shape from a staged intake draft, primitives only. */
function sanitizedKpiTargets(payload: AssistantActionPayload): Record<string, unknown> | null {
  const kpis = objectFromPayload(payload, 'kpis');
  if (!Array.isArray(kpis.targets)) return null;
  const targets = kpis.targets
    .map((t) => {
      if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
      const entries = Object.entries(t as Record<string, unknown>).filter(
        ([, v]) => typeof v === 'string' || typeof v === 'number',
      );
      return entries.length > 0 ? Object.fromEntries(entries) : null;
    })
    .filter((t): t is Record<string, unknown> => t !== null);
  return targets.length > 0 ? { targets } : null;
}

async function findProgramByDraftKey(
  nonprofitId: string,
  draftKey: string,
): Promise<{ id: string } | null> {
  const { data, error } = await api.query('nonprofit_programs', (q) =>
    q.select('id, workspace_config').eq('nonprofit_id', nonprofitId).limit(120),
  );
  if (error || !Array.isArray(data)) return null;
  for (const row of data) {
    const cfg = row?.workspace_config as Record<string, unknown> | undefined;
    if (cfg && String(cfg.phil_draft_idempotency_key || '') === draftKey) {
      return { id: String(row.id) };
    }
  }
  return null;
}

export async function resolveProgramUpsertPayload(
  payload: AssistantActionPayload,
  nonprofitId: string,
): Promise<
  | { ok: true; data: Record<string, unknown>; linkEventIds: string[] }
  | { ok: false; message: string }
> {
  const structured = objectFromPayload(payload, 'programDetails');
  const basics =
    structured.basics && typeof structured.basics === 'object' && !Array.isArray(structured.basics)
      ? (structured.basics as Record<string, unknown>)
      : {};

  const fallbackName = textFromPayload(payload, 'name') || String(basics.name || '').trim();

  const rawSpec = payload.programSpec;
  let programSpecParsed: ProgramSpecV1 | null = null;

  if (
    rawSpec !== undefined &&
    rawSpec !== null &&
    typeof rawSpec === 'object' &&
    !Array.isArray(rawSpec)
  ) {
    const checked = parseProgramSpecV1(rawSpec);
    if (!checked.spec) {
      return {
        ok: false,
        message: 'Program specification could not be read. Try revising fields.',
      };
    }
    programSpecParsed = checked.spec;
  }

  const name = fallbackName || programSpecParsed?.name || '';

  if (!name.trim()) {
    return { ok: false, message: 'Program name is required before creating this record.' };
  }

  const descriptionParts = [
    textFromPayload(payload, 'description') || textFromPayload(payload, 'summary'),
    programSpecParsed?.description,
    programSpecParsed?.missionAlignment ? `Mission: ${programSpecParsed.missionAlignment}` : '',
    programSpecParsed?.targetImpact ? `Impact: ${programSpecParsed.targetImpact}` : '',
  ].filter(Boolean) as string[];

  const rawCampaign = payload.campaignId !== undefined ? payload.campaignId : payload.campaign_id;
  const campaignId =
    typeof rawCampaign === 'string' && isProgramSpecUuid(rawCampaign) ? rawCampaign : null;

  const linkEvt = payload.linkEventIds ?? payload.link_event_ids;
  const linkEventIds = Array.isArray(linkEvt)
    ? linkEvt.filter((id) => typeof id === 'string' && isProgramSpecUuid(id))
    : [];

  const idempotencyKey =
    typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim().length > 8
      ? payload.idempotencyKey.trim()
      : null;

  if (idempotencyKey) {
    const dup = await findProgramByDraftKey(nonprofitId, idempotencyKey);
    if (dup) {
      return {
        ok: false,
        message: `A program tied to this Phil draft already exists. Open Programs to edit it instead of creating again.`,
      };
    }
  }

  const spec = programSpecParsed;
  const websiteLineage = parseWebsiteImportLineage(payload);
  const intakeExtras = intakeWorkspaceConfigExtras(payload);

  const workspace_config =
    spec || idempotencyKey || websiteLineage || Object.keys(intakeExtras).length > 0
      ? {
          ...intakeExtras,
          suggested_tab_ids: spec?.workspaceHints.suggestedTabIds ?? [],
          milestones: spec?.workspaceHints.milestones ?? [],
          glossary: spec?.workspaceHints.glossaryTerms ?? [],
          phil_draft_idempotency_key: idempotencyKey,
          phil_program_builder: {
            programSpecVersion: spec?.programSpecVersion ?? null,
            tags: spec?.tags ?? [],
            funderReference: spec?.funderReference ?? null,
          },
          ...(websiteLineage
            ? {
                philWebsiteImport: {
                  sourceSiteUrl:
                    typeof websiteLineage.siteUrl === 'string'
                      ? String(websiteLineage.siteUrl).slice(0, 2000)
                      : undefined,
                  orchestrationRunId:
                    typeof websiteLineage.orchestrationRunId === 'string'
                      ? websiteLineage.orchestrationRunId
                      : undefined,
                  workItemId:
                    typeof websiteLineage.workItemId === 'string'
                      ? websiteLineage.workItemId
                      : undefined,
                  pipeline:
                    typeof websiteLineage.pipeline === 'string'
                      ? String(websiteLineage.pipeline).slice(0, 120)
                      : 'website_import',
                },
              }
            : {}),
        }
      : null;

  let budgetNum: number | null =
    typeof spec?.budget === 'number' && Number.isFinite(spec.budget) ? spec.budget : null;
  const budgetText = textFromPayload(payload, 'budget');
  if (budgetNum === null && budgetText) {
    const parsed = Number.parseFloat(budgetText);
    budgetNum = !Number.isNaN(parsed) ? parsed : null;
  }
  // Staged intake drafts (toCreateData output) carry budget as a number.
  if (budgetNum === null && typeof payload.budget === 'number' && Number.isFinite(payload.budget)) {
    budgetNum = payload.budget;
  }

  const row: Record<string, unknown> = {
    name,
    description:
      descriptionParts.join('\n\n').trim() || `${name} — created from Phil program builder.`,
    status: textFromPayload(payload, 'status') || spec?.status || 'planning',
    campaign_id: campaignId,
    // Top-level fallbacks: staged intake drafts are row-shaped, not nested
    // under programDetails.basics, and dropping these silently un-grounded
    // fields the user had already stated.
    category:
      String(basics.category || '').trim() ||
      spec?.category ||
      textFromPayload(payload, 'category') ||
      null,
    location:
      String(basics.location || '').trim() ||
      spec?.location ||
      textFromPayload(payload, 'location') ||
      null,
    frequency:
      String(basics.cadence || '').trim() ||
      spec?.frequency ||
      textFromPayload(payload, 'frequency') ||
      null,
    start_date:
      String(basics.startDate || '').trim() ||
      spec?.startDate ||
      textFromPayload(payload, 'start_date') ||
      null,
    beneficiaries_served: null,
    budget: budgetNum,
    staff_count: null,
    assigned_staff: [],
    kpis:
      programSpecParsed !== null
        ? {
            source: 'phil_program_builder_v1',
            snapshot: programSpecParsed,
            ...(websiteLineage ? { importLineage: websiteLineage } : {}),
          }
        : websiteLineage
          ? websiteLineage
          : sanitizedKpiTargets(payload),
    workspace_config,
    link_event_ids: linkEventIds,
  };

  return { ok: true, data: row, linkEventIds };
}
