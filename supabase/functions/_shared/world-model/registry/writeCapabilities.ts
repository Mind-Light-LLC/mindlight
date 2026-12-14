/**
 * Write capabilities — the world-model `access: 'write'` catalog cluster.
 *
 * Discovery Map public visibility (Edge-executed, tenant-guarded):
 *   set_public_context_enabled   — publish / unpublish the whole org
 *   set_campaign_map_visibility  — show / hide one campaign on the map
 *   set_program_public_visibility — show / hide one program on the profile
 *
 * Client-handler bridge (stage-only on Edge; execute via ACTION_HANDLERS):
 *   event-create, team-invite, member-task-assign, campaign-create
 *   See `clientBridgeCapabilities.ts`.
 *
 * All are `scope: 'workspace'`, so registryBridge surfaces them to the
 * authenticated workspace Phil automatically (no bridge change needed).
 *
 * SECURITY (Discovery handlers): every handler is tenant-scoped. The org
 * capability writes only `ctx.nonprofitId`'s own row; the campaign/program
 * capabilities verify the target row belongs to `ctx.nonprofitId` before
 * writing and also constrain the UPDATE with an `eq('nonprofit_id', ...)`
 * guard. `invoke()` has already rejected a null nonprofitId for
 * workspace-scope capabilities.
 *
 * HOW THE DISCOVERY THREE ARE ACTUALLY GOVERNED, as of 2026-09-04.
 *
 * They are STAGE-ONLY, like the other four, and the model cannot execute them.
 * `createActionTools` (philV3/agent/actionTools.ts) wraps every `access: 'write'`
 * capability in a `stage()` that is PURE: it builds a `commits_on_approve`
 * TaskActionV1 and returns it without touching the handler. The only caller of
 * the registry's `invoke()` is `readTools.ts`, and `createReadTools` selects on
 * `c.access === 'read'`, so no write capability can reach a handler through the
 * model loop at all. `philV3-action-tools-stage-only.test.ts` pins both halves,
 * because prose cannot fail a build.
 *
 * WHAT THIS BLOCK USED TO SAY, and why it is recorded rather than deleted. It
 * read: "The descriptions instruct Phil to confirm the change with the user in
 * chat before calling; that confirmation is the preview step, no approval-queue
 * round trip is needed for those three."
 *
 * That described the phil-v2 registryBridge path, where these handlers really
 * were invoked on a model tool call and a sentence in the capability
 * description really was the only thing between the model and a published
 * organization. That path is gone. The prose stayed, and it is worth naming what
 * it cost: an agent security review on 2026-09-04 read this docblock, correctly
 * identified "a prompt instruction used as an access control" as the single
 * worst thing in the agent surface, and reported it as live. It was not live.
 * The sentence outlived the mechanism by a full architecture.
 *
 * This is the same failure `.claude/rules/security-truth.md` records four times
 * over: an artifact that is right about intent and wrong about tense. A stale
 * comment describing a control is worse than no comment, because it is read as
 * evidence in both directions, by an auditor looking for holes and by an
 * implementer looking for permission.
 *
 * STILL OPEN, and deliberately not fixed here. A staged Discovery toggle is
 * non-executable after approval: `workItemBridge.buildDraftAction` marks
 * `executor: 'world_model'` rows `executable: false` because these handlers live
 * Edge-side behind a `CapabilityContext` and no authenticated endpoint reaches
 * them. So the user approves a toggle and nothing happens. That endpoint should
 * be built on the per-skill execution identity (the item-3 decision of
 * 2026-09-04), not before it, or it gets built twice.
 *
 * STALE CHECK (2026-11-25). A staged toggle carries `__from`, the value Phil read
 * when it proposed the change (see `staleCheck.ts`). Before writing, each handler
 * compares it with the live value and refuses, writing nothing, if they differ.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { GRANT_FUNDING_CAPABILITIES } from './grantFundingCapabilities.ts';
import { CLIENT_BRIDGE_CAPABILITIES } from './clientBridgeCapabilities.ts';
import { SHARED_CONTRACT_CAPABILITIES } from './sharedContractCapabilities.ts';
import { COORDINATION_LOOP_ACTION_CAPABILITIES } from './coordinationLoopActionCapabilities.ts';
import { BACKBONE_CRM_WRITE_CAPABILITIES } from './backboneCrmCapabilities.ts';
import { BACKBONE_FOUNDATION_WRITE_CAPABILITIES } from './backboneFoundationCapabilities.ts';
import { BACKBONE_CSR_VETTING_WRITE_CAPABILITIES } from './backboneCsrVettingCapabilities.ts';
import { needsStaleCheck, staleRefusal } from './staleCheck.ts';
import { DECLARED_TOOL_CAPABILITIES } from '../../lam/tools/mod.ts';

// ─── set_public_context_enabled (workspace, write) ──────────────────────

const setPublicContextEnabledHandler: CapabilityHandler = async (args, ctx) => {
  const enabled = args.enabled === true;
  const nonprofitId = ctx.nonprofitId!;

  if (needsStaleCheck(args)) {
    const { data: orgRows, error: readError } = await ctx.db
      .from('nonprofits')
      .select('public_context_enabled')
      .eq('id', nonprofitId);
    if (readError)
      return { ok: false, error: 'Could not confirm the current value. Nothing changed.' };
    const org = Array.isArray(orgRows)
      ? (orgRows[0] as Record<string, unknown> | undefined)
      : undefined;
    const stale = staleRefusal(args, org ? { enabled: org.public_context_enabled } : {});
    if (stale) return { ok: false, error: stale };
  }

  const { error } = await ctx.db
    .from('nonprofits')
    .update({ public_context_enabled: enabled })
    .eq('id', nonprofitId);

  if (error) {
    return { ok: false, error: error.message || 'Failed to update public visibility' };
  }

  return {
    ok: true,
    data: {
      nonprofitId,
      public_context_enabled: enabled,
      message: enabled
        ? 'This organization is now visible on the public Discovery Map.'
        : 'This organization is now hidden from the public Discovery Map.',
    },
    provenance: { source: 'nonprofits', sourceId: nonprofitId, asOf: new Date().toISOString() },
  };
};

const setPublicContextEnabled: Capability = {
  name: 'set_public_context_enabled',
  description:
    'Use when an authenticated workspace user asks to publish or unpublish their whole ' +
    'organization on the public Discovery Map — "make us public", "hide our profile", ' +
    '"take us off the map". Writes the org-level public_context_enabled flag for the ' +
    "caller's own workspace. Confirm the change with the user in plain language before " +
    'calling — state whether the profile will become visible or hidden and get explicit ' +
    'approval. Do NOT use it to change a single program or campaign (use ' +
    'set_program_public_visibility or set_campaign_map_visibility).',
  access: 'write',
  scope: 'workspace',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      enabled: {
        type: 'boolean',
        description:
          'true to show this organization on the public Discovery Map, false to hide it.',
      },
    },
    required: ['enabled'],
  },
  output: {
    type: 'object',
    description: "Confirmation of the organization's new public visibility.",
    fields: {
      public_context_enabled: { type: 'boolean' },
      message: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: setPublicContextEnabledHandler,
  tags: ['discovery', 'visibility'],
};

// ─── set_campaign_map_visibility (workspace, write) ─────────────────────

const setCampaignMapVisibilityHandler: CapabilityHandler = async (args, ctx) => {
  const campaignId = typeof args.campaign_id === 'string' ? args.campaign_id.trim() : '';
  const showOnMap = args.show_on_map === true;
  const nonprofitId = ctx.nonprofitId!;

  if (!campaignId) return { ok: false, error: 'campaign_id is required' };

  // Tenant guard: confirm the campaign belongs to this workspace.
  const { data: rows, error: readError } = await ctx.db
    .from('campaigns')
    .select('id, name, nonprofit_id, show_on_map')
    .eq('id', campaignId)
    .eq('nonprofit_id', nonprofitId);

  if (readError) {
    return { ok: false, error: readError.message || 'Failed to load campaign' };
  }
  const row = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined;
  if (!row) {
    return { ok: false, error: 'Campaign not found in this workspace' };
  }
  const staleCampaign = staleRefusal(args, { show_on_map: row.show_on_map });
  if (staleCampaign) return { ok: false, error: staleCampaign };

  const { error: writeError } = await ctx.db
    .from('campaigns')
    .update({ show_on_map: showOnMap })
    .eq('id', campaignId)
    .eq('nonprofit_id', nonprofitId);

  if (writeError) {
    return { ok: false, error: writeError.message || 'Failed to update campaign visibility' };
  }

  const name = (row.name as string | null) || 'Campaign';
  return {
    ok: true,
    data: {
      nonprofitId,
      campaignId,
      name,
      show_on_map: showOnMap,
      message: showOnMap
        ? `"${name}" now appears on the public Discovery Map.`
        : `"${name}" no longer appears on the public Discovery Map.`,
    },
    provenance: { source: 'campaigns', sourceId: campaignId, asOf: new Date().toISOString() },
  };
};

const setCampaignMapVisibility: Capability = {
  name: 'set_campaign_map_visibility',
  description:
    'Use when a workspace user asks to show or hide ONE specific campaign on the public ' +
    'Discovery Map — "put our gala campaign on the map", "hide that fundraiser". Takes the ' +
    'campaign id and the desired show_on_map state, scoped to the caller’s own ' +
    'workspace; a campaign from another organization is rejected. Confirm the campaign and ' +
    'the change with the user before calling. Do NOT use it for the whole organization ' +
    '(use set_public_context_enabled) or for programs (use set_program_public_visibility).',
  access: 'write',
  scope: 'workspace',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      campaign_id: { type: 'string', description: 'The id of the campaign to update.' },
      show_on_map: {
        type: 'boolean',
        description: 'true to show this campaign on the public Discovery Map, false to hide it.',
      },
    },
    required: ['campaign_id', 'show_on_map'],
  },
  output: {
    type: 'object',
    description: "Confirmation of the campaign's new map visibility.",
    fields: {
      campaignId: { type: 'string' },
      show_on_map: { type: 'boolean' },
      message: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: setCampaignMapVisibilityHandler,
  tags: ['discovery', 'visibility', 'campaigns'],
};

// ─── set_program_public_visibility (workspace, write) ───────────────────

const setProgramPublicVisibilityHandler: CapabilityHandler = async (args, ctx) => {
  const programId = typeof args.program_id === 'string' ? args.program_id.trim() : '';
  const showInProfile = args.show_in_public_profile === true;
  const nonprofitId = ctx.nonprofitId!;

  if (!programId) return { ok: false, error: 'program_id is required' };

  // Tenant guard: confirm the program belongs to this workspace.
  const { data: rows, error: readError } = await ctx.db
    .from('nonprofit_programs')
    .select('id, name, nonprofit_id, show_in_public_profile')
    .eq('id', programId)
    .eq('nonprofit_id', nonprofitId);

  if (readError) {
    return { ok: false, error: readError.message || 'Failed to load program' };
  }
  const row = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined;
  if (!row) {
    return { ok: false, error: 'Program not found in this workspace' };
  }
  const staleProgram = staleRefusal(args, { show_in_public_profile: row.show_in_public_profile });
  if (staleProgram) return { ok: false, error: staleProgram };

  const { error: writeError } = await ctx.db
    .from('nonprofit_programs')
    .update({ show_in_public_profile: showInProfile })
    .eq('id', programId)
    .eq('nonprofit_id', nonprofitId);

  if (writeError) {
    return { ok: false, error: writeError.message || 'Failed to update program visibility' };
  }

  const name = (row.name as string | null) || 'Program';
  return {
    ok: true,
    data: {
      nonprofitId,
      programId,
      name,
      show_in_public_profile: showInProfile,
      message: showInProfile
        ? `"${name}" now appears on the public profile.`
        : `"${name}" no longer appears on the public profile.`,
    },
    provenance: {
      source: 'nonprofit_programs',
      sourceId: programId,
      asOf: new Date().toISOString(),
    },
  };
};

const setProgramPublicVisibility: Capability = {
  name: 'set_program_public_visibility',
  description:
    'Use when a workspace user asks to show or hide ONE specific program on their public ' +
    'profile — "feature our tutoring program publicly", "hide the pilot program". Takes the ' +
    'program id and the desired show_in_public_profile state, scoped to the caller’s own ' +
    'workspace; a program from another organization is rejected. Confirm the program and the ' +
    'change with the user before calling. Do NOT use it for campaigns (use ' +
    'set_campaign_map_visibility) or the whole organization (use set_public_context_enabled).',
  access: 'write',
  scope: 'workspace',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      program_id: { type: 'string', description: 'The id of the program to update.' },
      show_in_public_profile: {
        type: 'boolean',
        description: 'true to show this program on the public profile, false to hide it.',
      },
    },
    required: ['program_id', 'show_in_public_profile'],
  },
  output: {
    type: 'object',
    description: "Confirmation of the program's new public visibility.",
    fields: {
      programId: { type: 'string' },
      show_in_public_profile: { type: 'boolean' },
      message: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: setProgramPublicVisibilityHandler,
  tags: ['discovery', 'visibility', 'programs'],
};

/** Discovery Map public-visibility writers (Edge-executed). */
export const DISCOVERY_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  setPublicContextEnabled,
  setCampaignMapVisibility,
  setProgramPublicVisibility,
]);

/**
 * All workspace write capabilities folded into `CAPABILITY_CATALOG`: Discovery
 * visibility toggles plus the client-handler bridge. Re-exported as the single
 * write cluster so catalog consumers and `createActionTools` stay in one place.
 */
export const WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  ...DISCOVERY_WRITE_CAPABILITIES,
  ...GRANT_FUNDING_CAPABILITIES,
  ...CLIENT_BRIDGE_CAPABILITIES,
  ...SHARED_CONTRACT_CAPABILITIES,
  // Phil as a bounded principal in the coordination loop (2026-09-15): one
  // staged draft, never a send; the doors own every loop row.
  ...COORDINATION_LOOP_ACTION_CAPABILITIES,
  ...BACKBONE_CRM_WRITE_CAPABILITIES,
  ...BACKBONE_FOUNDATION_WRITE_CAPABILITIES,
  ...BACKBONE_CSR_VETTING_WRITE_CAPABILITIES,
  // Area edit capabilities declared next to their tool in lam/tools/<area>.ts
  // (cell F2), so an area cell registers one without editing this list.
  ...DECLARED_TOOL_CAPABILITIES,
]);

export {
  CLIENT_BRIDGE_CAPABILITIES,
  CLIENT_BRIDGE_CAPABILITY_NAMES,
} from './clientBridgeCapabilities.ts';
