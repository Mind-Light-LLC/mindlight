/**
 * Tool -> dashboard surface label map (Edge / Deno runtime). Slice D of the
 * Phil Operating Intelligence program.
 *
 * Purpose: label each live in-turn READ-tool frame with the dashboard TAB it
 * consulted (Donors, Finance, Programs, ...), so a client can render "searched
 * the Donors tab for X, the Finance tab for Y" provenance at ~zero output
 * tokens - the label rides the EXISTING `tool_start` / `tool_end` step-stream
 * frame (see `phil/lib/stream.ts`), never the model's own text. This
 * module only supplies the honest tool -> surface fact; the client render is a
 * separate later slice.
 *
 * CLOSED MAP: covers exactly the P0 in-turn read verbs
 * (`agent/readTools.ts` `P0_READ_CAPABILITY_NAMES`) plus the flag-gated reads
 * built per turn (`FLAG_BOUND_READ_TOOL_NAMES`, T24). A tool name absent here
 * (a write/action tool, a skill-read tool like `read_grant_writing_skill`, the
 * sector-corpus or org-knowledge read tools, or any future tool not yet wired
 * in) yields `null` from `surfaceForTool`, never a guess.
 * `tests/phil-tool-surface-map.test.ts` locks full P0 coverage so a new read
 * verb cannot ship silently unlabeled.
 *
 * Every surface label resolves through `resolveSurfaceLabel`, which reads the
 * live `WORKSPACE_ATLAS` entry first, then falls back to `getSurface` in the
 * platform surface registry (for config-hidden or non-window surfaces like
 * `campaigns` and `discovery-map`), and finally to the declared literal
 * fallback.
 *
 * Pure constants + a pure helper. No I/O, no provider, no DB. No `any`. No em
 * dashes.
 */

import { WORKSPACE_ATLAS } from './workspaceAtlas.ts';
import { getSurface } from '../platform/surfaceRegistry.ts';
import { CONNECTOR_READ_CAPABILITY_NAMES } from '../world-model/registry/connectorReadCapabilities.ts';

export type SurfaceToolGroupId =
  | 'donors'
  | 'financials'
  | 'programs'
  | 'grants'
  | 'campaigns'
  | 'team'
  | 'discovery-map'
  | 'verification'
  | 'home'
  | 'events';

export interface SurfaceToolGroup {
  readonly fallbackLabel: string;
  readonly tools: readonly string[];
}

/**
 * Resolve the human-facing window label for a surface id: prefers the live
 * `WORKSPACE_ATLAS` label, then the platform `surfaceRegistry` label, and
 * finally the caller's fallback string.
 */
export function resolveSurfaceLabel(surfaceId: string, fallback: string): string {
  return WORKSPACE_ATLAS[surfaceId]?.label ?? getSurface(surfaceId)?.label ?? fallback;
}

/**
 * Declarative grouping of P0 read-tool verbs by the dashboard surface they
 * consult. Projected into `TOOL_SURFACE_MAP` together with generated connector
 * read capabilities.
 */
export const SURFACE_TOOL_GROUPS: Readonly<Record<SurfaceToolGroupId, SurfaceToolGroup>> =
  Object.freeze({
    donors: {
      fallbackLabel: 'Donors',
      tools: [
        'list_top_donors',
        'list_lapsed_donors',
        'list_unthanked_gifts',
        'list_recent_donations',
        'get_giving_summary',
        'list_donor_call_list',
        'prepare_giving_link',
      ],
    },
    financials: {
      fallbackLabel: 'Finance',
      tools: [
        'list_recent_transactions',
        'get_burn_summary',
        'get_board_money_pack',
        'get_reporting_readiness',
        'get_program_cost_snapshot',
        // Connection state is surfaced in the Financials workspace, where a user goes
        // to connect books and bank, so the provenance line points them somewhere real.
        'get_integration_status',
        'read_connected_source',
        // The ledger reads (2026-09-15): funds and budgets live in the Finance window.
        'list_funds',
        'list_budgets',
      ],
    },
    programs: {
      fallbackLabel: 'Programs',
      tools: [
        'list_active_programs',
        // One open program, tab by tab. All four read the Programs window, so the
        // provenance line stays truthful about where the answer came from.
        'get_program_detail',
        'list_program_artifacts',
        'get_program_surface_activity',
        'list_program_campaigns',
        'discover_volunteer_opportunities',
      ],
    },
    grants: {
      fallbackLabel: 'Grants',
      tools: [
        'list_open_grants',
        'list_awarded_grants',
        'list_grant_allocations',
        'list_grant_applications',
      ],
    },
    campaigns: {
      fallbackLabel: 'Campaigns',
      tools: ['list_active_campaigns'],
    },
    team: {
      fallbackLabel: 'Team',
      tools: [
        'list_team_members',
        'list_volunteers',
        // The coordination loop ledger (volunteer enquiries) sits under Team, Approvals.
        'list_coordination_loops',
        // Flag-gated thread reads (T24): one teammate's history, and who on the
        // team holds approval rights for a human-only act.
        'get_teammate_activity',
        'who_can_do',
      ],
    },
    'discovery-map': {
      fallbackLabel: 'Giving Map',
      tools: [
        'get_map_presence',
        'list_nearby_orgs',
        // The World Lens (WL-03): the indicators shaded under the same map.
        'world_indicator',
        'world_rank',
        'world_places_where',
        'world_who_works_here',
        'map_focus',
      ],
    },
    verification: {
      fallbackLabel: 'Verification',
      tools: [
        'get_verification_status',
        'list_verification_attestations',
        // The Compliance tab lives inside the Verification window and runs the same engine.
        'get_compliance_posture',
      ],
    },
    home: {
      fallbackLabel: 'Home',
      // The cross-workspace digest (T24, flag-gated) reads what Home summarizes.
      tools: ['list_open_work_items', 'list_active_monitors', 'get_activity_digest'],
    },
    events: {
      fallbackLabel: 'Events',
      // The org calendar reads events first, so its provenance names Events (T18).
      tools: ['list_recent_events', 'check_org_calendar'],
    },
  });

function buildToolSurfaceMap(): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [surfaceId, group] of Object.entries(SURFACE_TOOL_GROUPS) as ReadonlyArray<
    readonly [SurfaceToolGroupId, SurfaceToolGroup]
  >) {
    const label = resolveSurfaceLabel(surfaceId, group.fallbackLabel);
    for (const toolName of group.tools) {
      out[toolName] = label;
    }
  }
  // Connector reads, one per connector spec, generated. Every readable entity is
  // a constituent or a gift, which the Donors window shows.
  const donorsLabel = resolveSurfaceLabel('donors', SURFACE_TOOL_GROUPS.donors.fallbackLabel);
  for (const name of CONNECTOR_READ_CAPABILITY_NAMES) {
    out[name] = donorsLabel;
  }
  return Object.freeze(out);
}

/**
 * The closed tool -> surface map. Every P0 read-tool verb
 * (`agent/readTools.ts` `P0_READ_CAPABILITY_NAMES`) appears here exactly
 * once. Extend `SURFACE_TOOL_GROUPS` (never a second map elsewhere) when a new
 * read tool ships; `tests/phil-tool-surface-map.test.ts` fails loudly if a P0
 * verb is left out.
 */
export const TOOL_SURFACE_MAP: Readonly<Record<string, string>> = buildToolSurfaceMap();

/**
 * Resolve a read-tool name to the dashboard surface label it consulted, or
 * `null` when the tool is not in the closed map (a write/action tool, a
 * skill-read tool, or an unrecognized name). Trims and lowercases the input
 * defensively (mirrors `deriveLiveToolClass` in `phil/lib/stream.ts`);
 * every real tool name is already lowercase_snake_case, so this is a no-op in
 * practice. `hasOwnProperty` guards against prototype-chain keys (e.g.
 * `"constructor"`) resolving to a non-string. Pure; never throws.
 */
export function surfaceForTool(name: string): string | null {
  const key = name.trim().toLowerCase();
  if (key.length === 0 || !Object.prototype.hasOwnProperty.call(TOOL_SURFACE_MAP, key)) {
    return null;
  }
  return TOOL_SURFACE_MAP[key];
}
