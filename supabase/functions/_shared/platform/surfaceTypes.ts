/**
 * Platform surface record types (Edge / Deno runtime).
 *
 * Track A of the Planning Agent program. One record per shipping surface of the
 * signed-in workspace, addressed in the dashboard's OWN address form, so that a
 * single registry can feed every consumer that today hand-maintains its own key
 * set: the workspace atlas, the navigate catalog, the capability-by-mode map,
 * and the feature-access write table.
 *
 * ADDRESS FORM. The workspace is not URL-routed below `/dashboard/:id`. The
 * active tab is React state persisted to localStorage and deep links use the
 * string form `<tab>` or `<tab>:<subTab>` (`settings:billing`,
 * `grants:applications`), normalized client-side by `normalizeDashboardTab`.
 * Surface ids ARE that string, so a surface id is directly stageable as a
 * navigation target and directly comparable to a `pageContext` value.
 *
 * WRITE LEVELS mirror the existing `PhilWriteLevel` vocabulary exactly, so this
 * registry can be proven equivalent to `PHIL_FEATURE_ACCESS` before anything is
 * rewired to it:
 *   'auto'    model may commit in-turn, bounded and evidence-gated and audited
 *   'approve' model proposes, a human clicks Approve and Run
 *   'confirm' model stages, a human explicitly confirms a high-stakes action
 *   'none'    no write path
 *
 * Pure types and constants. No I/O, no provider, no DB. No `any`.
 */

import type { PhilPlanTier } from '../philPlanTier.ts';

/** Governance level for one action on one surface. Mirrors `PhilWriteLevel`. */
export type SurfaceWriteLevel = 'auto' | 'approve' | 'confirm' | 'none';

/** How much of a surface Phil may read. */
export type SurfaceReadScope = 'full' | 'scoped' | 'none';

/**
 * HOW a governed action actually runs once a human approves it.
 *
 * This exists because the two halves of the approval path spoke different
 * languages and nobody noticed: a staged action's `target` is whatever names the
 * capability, while the client's "Approve and Run" resolves an `assistantActions`
 * HANDLER name. When they disagree the row is written with `executable: false`
 * and approval answers "this draft action no longer has an execution handler".
 * Declaring the executor here means the mismatch is a test failure rather than a
 * dead button, and it avoids a sixth hand-maintained mapping table.
 *
 *   'assistant_action'  the action id IS a client `assistantActions` handler name
 *   'edge_action'       a phil-v3 edge action with its own authenticated endpoint
 *   'world_model'       a world-model capability handler (no client executor yet)
 *   'skill'             performed by the turn itself (drafting); nothing to run later
 */
export type SurfaceExecutor = 'assistant_action' | 'edge_action' | 'world_model' | 'skill';

/** One governed action reachable from a surface. */
export interface SurfaceWrite {
  /** The real action id the execute path sees (assistantActions or v3 edge action). */
  readonly action: string;
  readonly level: SurfaceWriteLevel;
  /**
   * Required when `level` is 'none': the honest reason, phrased for a user.
   * This is the text Phil says instead of inventing a capability it lacks.
   */
  readonly reason?: string;
  /**
   * Required when `level` is anything OTHER than 'none': how this action runs
   * after approval. Test-enforced, so a new governed write cannot be added
   * without saying what would execute it.
   */
  readonly executor?: SurfaceExecutor;
  /**
   * The lowest plan whose workspace can use this action, when the plan matters.
   * Absent means every plan. Mirrors the client tier manifest through
   * `_shared/planEntitlements.ts`; the turn-plan check reads it to say "that
   * needs Plus" instead of a generic refusal. It never widens a level.
   */
  readonly requiredTier?: PhilPlanTier;
}

/** Visibility gating that can hide a surface from a particular user. */
export interface SurfaceGating {
  /** Platform admins only. */
  readonly adminOnly?: boolean;
  /** Organization admins only (owner or admin role). */
  readonly orgAdminOnly?: boolean;
  /** Present on the free plan but limited. */
  readonly freeLimited?: boolean;
}

/** One shipping surface of the signed-in workspace. */
export interface PlatformSurface {
  /** `<tab>` or `<tab>:<subTab>`. The dashboard's own address form. */
  readonly id: string;
  /** Root mode key. Equals `id` for a top-level surface. */
  readonly tab: string;
  /** Sub-tab segment, or null for a top-level surface. */
  readonly subTab: string | null;
  /** Human label exactly as it reads in the product chrome. */
  readonly label: string;
  /** One honest line: what a user can see and do here. States only what ships. */
  readonly line: string;
  /**
   * False for config-hidden or pre-launch surfaces. Phil must never point a
   * user at a window that is not on their screen, so this is data rather than
   * a curated omission: hidden surfaces stay describable internally and are
   * filtered out of every user-facing projection.
   */
  readonly visible: boolean;
  /** False when the client navigate catalog will not accept this target. */
  readonly navigable: boolean;
  /** Read scope Phil has over this surface. */
  readonly read: SurfaceReadScope;
  /** Governed actions. An empty list means Phil may not change anything here. */
  readonly writes: readonly SurfaceWrite[];
  readonly gating?: SurfaceGating;
  /**
   * False for a governed area that is NOT a dashboard window the user can be
   * standing in. The Mission Ledger is the only one today: it is real, it is
   * writable, and it has no window, so it must never appear in a list of
   * windows Phil can point someone at. Absent means true.
   */
  readonly isWindow?: boolean;
}

/** Split a surface id into its tab and sub-tab parts. Pure; never throws. */
export function splitSurfaceId(id: string): { tab: string; subTab: string | null } {
  const trimmed = id.trim().toLowerCase();
  const separator = trimmed.indexOf(':');
  if (separator < 0) return { tab: trimmed, subTab: null };
  const tab = trimmed.slice(0, separator);
  const subTab = trimmed.slice(separator + 1);
  return { tab, subTab: subTab.length > 0 ? subTab : null };
}

/**
 * Build a top-level surface. Keeps the data files declarative and guarantees
 * `tab`/`subTab` can never disagree with `id`.
 */
export function surface(
  id: string,
  input: Omit<PlatformSurface, 'id' | 'tab' | 'subTab'>,
): PlatformSurface {
  const { tab, subTab } = splitSurfaceId(id);
  return { ...input, id: `${tab}${subTab ? `:${subTab}` : ''}`, tab, subTab };
}
