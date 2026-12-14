import { adminApi, intelligenceApi, nonprofitEnrichmentApi } from '@api';

/**
 * White-glove onboarding orchestration: a MindLight admin prepares a nonprofit's
 * workspace before the real user ever signs in, then invites them. Runs three
 * server-side steps in order, each of which a platform admin is authorized for
 * even on an unclaimed org (owner_id null, no members yet):
 *
 *   1. enrich  — 990 finances + Wave 2 onboarding docs + Phil grounding
 *   2. seed    — crawl the org's site and create program + campaign drafts
 *   3. invite  — email the real user a `/join?token=` link (instant-join)
 *
 * The invitee accepts the invite and lands in the already-populated workspace.
 * Each step is independent and reports its own status so a partial failure (e.g.
 * a site that will not crawl) does not block the others.
 */

export type WhiteGloveStepId = 'enrich' | 'seed' | 'invite';
export type WhiteGloveStepStatus = 'pending' | 'running' | 'done' | 'skipped' | 'error';

export interface WhiteGloveStepState {
  id: WhiteGloveStepId;
  label: string;
  status: WhiteGloveStepStatus;
  detail?: string;
}

export interface WhiteGlovePrepParams {
  nonprofitId: string;
  siteUrl: string;
  inviteEmail: string;
  role: string;
  runEnrich: boolean;
  runSeed: boolean;
  runInvite: boolean;
}

export interface WhiteGlovePrepResult {
  ok: boolean;
  steps: WhiteGloveStepState[];
}

type SiteImportDraft = { name?: string; description?: string; goalHint?: number };
type PreviewExtraction = { programs?: SiteImportDraft[]; campaigns?: SiteImportDraft[] };

function errText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

export function initialWhiteGloveSteps(params: WhiteGlovePrepParams): WhiteGloveStepState[] {
  return [
    {
      id: 'enrich',
      label: 'Enrich finances + ground Phil',
      status: params.runEnrich ? 'pending' : 'skipped',
    },
    {
      id: 'seed',
      label: 'Seed programs + campaigns from their site',
      status: params.runSeed ? 'pending' : 'skipped',
    },
    {
      id: 'invite',
      label: 'Invite the user (instant-join)',
      status: params.runInvite ? 'pending' : 'skipped',
    },
  ];
}

/**
 * Run the white-glove chain. `onUpdate` is called after every step transition so
 * the UI can render a live checklist. Steps never throw: a failure is recorded on
 * that step and the chain continues to the next one.
 */
export async function runWhiteGlovePrep(
  params: WhiteGlovePrepParams,
  onUpdate: (steps: WhiteGloveStepState[]) => void,
): Promise<WhiteGlovePrepResult> {
  const steps = initialWhiteGloveSteps(params);
  const set = (id: WhiteGloveStepId, patch: Partial<WhiteGloveStepState>) => {
    const idx = steps.findIndex((s) => s.id === id);
    if (idx >= 0) steps[idx] = { ...steps[idx], ...patch };
    onUpdate([...steps]);
  };

  if (params.runEnrich) {
    set('enrich', { status: 'running' });
    const { error } = await nonprofitEnrichmentApi.runDeepEnrichment(params.nonprofitId);
    if (error) set('enrich', { status: 'error', detail: errText(error) });
    else set('enrich', { status: 'done', detail: '990 finances + onboarding docs built' });
  }

  if (params.runSeed) {
    set('seed', { status: 'running' });
    const site = params.siteUrl.trim();
    if (!site) {
      set('seed', { status: 'skipped', detail: 'No website URL provided' });
    } else {
      const preview = await intelligenceApi.philStagedWebsiteImport({
        action: 'preview',
        nonprofitId: params.nonprofitId,
        siteUrl: site,
      });
      if (preview.error) {
        set('seed', { status: 'error', detail: errText(preview.error) });
      } else {
        const extraction = ((preview.data as { extraction?: PreviewExtraction } | null)
          ?.extraction ?? {}) as PreviewExtraction;
        const programs = extraction.programs ?? [];
        const campaigns = extraction.campaigns ?? [];
        const execRes = await intelligenceApi.philStagedWebsiteImport({
          action: 'execute',
          nonprofitId: params.nonprofitId,
          siteUrl: site,
          importPayload: { programs, campaigns },
        });
        if (execRes.error) {
          set('seed', { status: 'error', detail: errText(execRes.error) });
        } else {
          const d = execRes.data as {
            createdPrograms?: unknown[];
            createdCampaigns?: unknown[];
          } | null;
          const np = d?.createdPrograms?.length ?? 0;
          const nc = d?.createdCampaigns?.length ?? 0;
          set('seed', {
            status: 'done',
            detail: `${np} program(s), ${nc} campaign(s) created`,
          });
        }
      }
    }
  }

  if (params.runInvite) {
    set('invite', { status: 'running' });
    const email = params.inviteEmail.trim().toLowerCase();
    if (!email) {
      set('invite', { status: 'error', detail: 'No invitee email provided' });
    } else {
      const { error } = await adminApi.sendTeamInvitation({
        nonprofit_id: params.nonprofitId,
        email,
        role: params.role,
      });
      if (error) set('invite', { status: 'error', detail: errText(error) });
      else set('invite', { status: 'done', detail: `Invitation sent to ${email}` });
    }
  }

  const ok = steps.every((s) => s.status === 'done' || s.status === 'skipped');
  return { ok, steps };
}
