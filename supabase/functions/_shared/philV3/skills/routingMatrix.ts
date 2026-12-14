/**
 * Phil Declarative Routing Matrix & Route Inspector (Edge / Deno runtime).
 *
 * Centralizes the registration priority order, tool-lane bindings, feature-flag
 * guards, and route-inspection logic in one pure module so humans and agents can
 * answer two questions without reading 28 skill files + `deps.ts`:
 *
 *   1. What is the exact priority order and routing posture of every skill?
 *   2. For a given prompt + workspace tab, which skill wins, which skills
 *      declined before it, which later skills were SHADOWED (would also have
 *      matched), and what structural grounding plan runs if `assist` handles it?
 *
 * Pure. No I/O, no DB, no network, no provider call, no `any`, no em dashes.
 */

import { type GroundingPlan, planGrounding } from '../agent/grounding.io.ts';
import type { AwareHistoryTurn } from '../agent/types.ts';
import type { SkillClass } from '../providers/skillClass.ts';
import { TEMPLATE_SKILL_CONTRACTS } from '../templates/skillContracts.generated.ts';
import { BUILT_IN_SKILL_RECIPES } from './recipeCatalog.ts';
import { classRoutedTier, skillClassFor } from './registry.classes.ts';
import { skillClaimingSlash } from './slashRouting.ts';
import type { Skill, SkillApprovalClass, SkillMessage, SkillSession, SkillTier } from './types.ts';
import { leadingSlashToken } from './workspace.ts';

/** Which structural family a registered skill belongs to. */
export type SkillRouteFamily = 'specialist' | 'artifact_compose' | 'recipe' | 'fallback';

/** Whether the skill is also offered to the `assist` aware loop as an in-turn tool. */
export type AwareToolLane = 'read_only_tool' | 'staged_tool' | 'none';

/** One row in the declarative routing matrix. */
export interface RoutingMatrixRow {
  /** 1-based priority rank in the registry (`route()` checks rank 1 first). */
  readonly rank: number;
  /** Canonical contract name (`SkillContract.name`). */
  readonly name: string;
  /** Structural family of the skill. */
  readonly family: SkillRouteFamily;
  /** Primary workspace domain (`grants`, `financials`, `donors`, etc.). */
  readonly workspace: string;
  /** Explicit `/token` that claims the turn ahead of keyword matching, or null. */
  readonly slash: string | null;
  /** Skill class (`classify | draft | reason | null`). */
  readonly skillClass: SkillClass | null;
  /** Effective model tier after class routing (`light | balanced | strong`). */
  readonly routedTier: SkillTier;
  /** Governance posture (`read_only | draft | commits_on_approve`). */
  readonly approvalClass: SkillApprovalClass;
  /** Whether `assist` also holds this skill as an in-turn specialist tool. */
  readonly awareToolLane: AwareToolLane;
  /** True when `PHIL_TOOL_FIRST_ROUTING=1` removes this skill from keyword routing. */
  readonly droppedUnderToolFirst: boolean;
  /** True when an opportunity anchor keeps this skill routable under tool-first. */
  readonly anchorRoutedUnderToolFirst: boolean;
  /** True when `PHIL_AWARE_DEFAULT_ENABLED` wraps `match()` in `guardGrantDiscovery`. */
  readonly guardedByAwareDefault: boolean;
  /** Env flag required for `match()` to fire, or null when always active. */
  readonly flagGate: string | null;
  /** Short human/agent summary from the skill contract. */
  readonly goal: string;
}

/**
 * Read-only specialists offered to the `assist` aware loop as `specialist.<name>`.
 * Kept in lockstep with `createAssistSkill({ specialists })` in `phil/lib/deps.ts`.
 */
export const READ_ONLY_SPECIALIST_TOOL_SKILLS: readonly string[] = [
  'grant_draft',
  'grant_review',
  'donor_brief',
  'grant_search',
  'grant_live_scan',
  'loi_draft',
  'stewardship_draft',
  'appeal_draft',
  'finance_health',
  'functional_expense',
  'grant_spend',
  'finance_coding_queue',
  'case_desk',
  // Kept in the matrix descriptor set for sealed perspective/run.ts Signal A parity;
  // filtered out before createAssistSkill and absent from SPECIALIST_TOOL_SPECS.
  'build_card',
] as const;

/**
 * Staged (`commits_on_approve`) specialists offered to `assist` as `specialist.staged.<name>`.
 * Kept in lockstep with `createAssistSkill({ stagedSpecialists })` in `phil/lib/deps.ts`.
 */
export const STAGED_SPECIALIST_TOOL_SKILLS: readonly string[] = [
  'mission_seed',
  'mission_edit',
] as const;

/**
 * Skills dropped from keyword routing when `PHIL_TOOL_FIRST_ROUTING=1`.
 * Mirrors `droppedUnderToolFirst: true` in `phil/lib/deps.ts`.
 */
export const TOOL_FIRST_DROPPED_SKILLS: readonly string[] = [
  'grant_draft',
  'grant_review',
  'grant_submit',
  'grant_outcome',
  'donor_brief',
  'grant_live_scan',
  'loi_draft',
  // stewardship_draft is NOT dropped (2026-12-02). It is deterministic (no model
  // call), its match needs a stewardship phrase AND a named subject, and every
  // miss is a recoverable abstain that hands the turn to assist. Dropped, the
  // `thank_you_letter` recipe claimed "thank-you note to <donor>" instead, and the
  // artifact eval gate blocks that recipe every time (its draft names no donor),
  // while the in-turn tool path carries the card but not the staged draftAction
  // the side portal and approval path key on.
  'appeal_draft',
  'mission_seed',
  'mission_edit',
  'finance_coding_queue',
  'payroll_split',
  'finance_health',
  'grant_spend',
  'functional_expense',
  'program_health',
  'case_desk',
  'surface_edit',
  'program_intake',
  'expense_categorize',
  'transaction_match',
  'skill_builder',
  'strategize',
  'campaign_draft',
  'build_card',
  'build_surface',
] as const;

/**
 * Subset of `TOOL_FIRST_DROPPED_SKILLS` that remain routable when the turn
 * carries a grant-opportunity anchor.
 */
export const TOOL_FIRST_ANCHOR_ROUTED_SKILLS: readonly string[] = ['grant_draft'] as const;

const ARTIFACT_COMPOSE_SKILL_NAMES: readonly string[] = TEMPLATE_SKILL_CONTRACTS.map(
  (contract) => contract.name,
);

const BUILT_IN_RECIPE_SKILL_NAMES: readonly string[] = BUILT_IN_SKILL_RECIPES.map((recipe) =>
  recipe.slug.replace(/-/g, '_'),
);

/**
 * The canonical registration order in `buildPhilDeps` (with no custom org recipes).
 * Tested against the live `buildPhilDeps` registry in `phil-routing-matrix.test.ts`
 * so any reordering or new skill registration without updating this table fails fast.
 */
export const CANONICAL_REGISTRATION_ORDER: readonly string[] = [
  'loi_draft',
  'grant_draft',
  'grant_review',
  'grant_submit',
  'grant_outcome',
  'mission_seed',
  'mission_edit',
  'finance_coding_queue',
  'payroll_split',
  'finance_health',
  'grant_spend',
  'functional_expense',
  'program_health',
  'case_desk',
  'surface_edit',
  'program_intake',
  ...ARTIFACT_COMPOSE_SKILL_NAMES,
  'expense_categorize',
  'transaction_match',
  'grant_live_scan',
  'donor_brief',
  'stewardship_draft',
  'appeal_draft',
  'skill_builder',
  ...BUILT_IN_RECIPE_SKILL_NAMES,
  'strategize',
  'campaign_draft',
  'build_card',
  'build_surface',
  'assist',
] as const;

const READ_ONLY_TOOL_SET: ReadonlySet<string> = new Set(READ_ONLY_SPECIALIST_TOOL_SKILLS);
const STAGED_TOOL_SET: ReadonlySet<string> = new Set(STAGED_SPECIALIST_TOOL_SKILLS);
const TOOL_FIRST_DROP_SET: ReadonlySet<string> = new Set(TOOL_FIRST_DROPPED_SKILLS);
const TOOL_FIRST_ANCHOR_SET: ReadonlySet<string> = new Set(TOOL_FIRST_ANCHOR_ROUTED_SKILLS);
const BUILT_IN_RECIPE_SET: ReadonlySet<string> = new Set(BUILT_IN_RECIPE_SKILL_NAMES);

function classifyFamily(name: string): SkillRouteFamily {
  if (name === 'assist') return 'fallback';
  if (name.startsWith('artifact_')) return 'artifact_compose';
  if (BUILT_IN_RECIPE_SET.has(name) || name.startsWith('org_')) return 'recipe';
  return 'specialist';
}

function classifyAwareToolLane(name: string): AwareToolLane {
  if (READ_ONLY_TOOL_SET.has(name)) return 'read_only_tool';
  if (STAGED_TOOL_SET.has(name)) return 'staged_tool';
  return 'none';
}

/**
 * Build the declarative routing matrix for a sequence of registered skills.
 * Pure and total.
 */
export function buildRoutingMatrix(skills: readonly Skill[]): readonly RoutingMatrixRow[] {
  return skills.map((skill, idx) => {
    const name = skill.contract.name;
    const skillClass = skillClassFor(name);
    const routedTier = classRoutedTier(name) ?? skill.contract.tier;
    return {
      rank: idx + 1,
      name,
      family: classifyFamily(name),
      workspace: skill.contract.workspace ?? 'general',
      slash: skill.contract.slash,
      skillClass,
      routedTier,
      approvalClass: skill.contract.approvalClass,
      awareToolLane: classifyAwareToolLane(name),
      droppedUnderToolFirst: TOOL_FIRST_DROP_SET.has(name),
      anchorRoutedUnderToolFirst: TOOL_FIRST_ANCHOR_SET.has(name),
      guardedByAwareDefault: name === 'grant_live_scan',
      flagGate: name === 'grant_live_scan' ? 'PHIL_GRANT_LIVE_SCAN_ENABLED' : null,
      goal: skill.contract.goal,
    };
  });
}

/** Input to `inspectRoute`. */
export interface RouteInspectionInput {
  /** User message text to route. */
  readonly query: string;
  /** Optional dashboard page/tab context (for example `grants`, `financials`). */
  readonly pageContext?: string | null;
  /** Optional prior conversation turns. */
  readonly history?: readonly AwareHistoryTurn[];
}

/** Complete diagnostic trace for how a single query routes and grounds. */
export interface RouteInspectionReport {
  readonly query: string;
  readonly pageContext: string | null;
  readonly via: 'slash' | 'match' | 'none';
  readonly slashToken: string | null;
  readonly winner: RoutingMatrixRow | null;
  /** Skills evaluated before the winner whose `match()` returned false. */
  readonly declinedBeforeWinner: readonly string[];
  /**
   * Skills registered AFTER the winner (excluding `assist`) whose `match()`
   * ALSO returned true. Empty when there is no keyword collision/shadowing.
   */
  readonly shadowedMatches: readonly string[];
  /**
   * Structural grounding plan (`planGrounding`) that runs if the turn lands on
   * or hands back to `assist`.
   */
  readonly groundingPlan: GroundingPlan;
}

/**
 * Evaluate a query against the full skill list, recording the winning route,
 * every skill that declined before it, every non-fallback skill shadowed after
 * it, and the structural grounding plan for `assist`.
 */
export async function inspectRoute(
  skills: readonly Skill[],
  input: RouteInspectionInput,
): Promise<RouteInspectionReport> {
  const matrix = buildRoutingMatrix(skills);
  const byName = new Map(matrix.map((row) => [row.name, row]));
  const pageContext = input.pageContext?.trim() || null;

  const message: SkillMessage = {
    text: input.query,
    channel: 'web',
    nonprofitId: '00000000-0000-0000-0000-000000000000',
    userId: '00000000-0000-0000-0000-000000000001',
    sessionToken: 'route-inspect-token',
    receivedAt: '2026-10-13T00:00:00.000Z',
    ...(input.history ? { history: [...input.history] } : {}),
  };
  const session: SkillSession = {
    id: 'route-inspect-session',
    nonprofitId: message.nonprofitId,
    channel: message.channel,
  };

  const groundingPlan = planGrounding({
    question: input.query,
    pageContext,
  });

  const slashClaimed = skillClaimingSlash(skills, message.text);
  if (slashClaimed) {
    return {
      query: input.query,
      pageContext,
      via: 'slash',
      slashToken: leadingSlashToken(message.text),
      winner: byName.get(slashClaimed.contract.name) ?? null,
      declinedBeforeWinner: [],
      shadowedMatches: [],
      groundingPlan,
    };
  }

  let winnerRow: RoutingMatrixRow | null = null;
  const declinedBeforeWinner: string[] = [];
  const shadowedMatches: string[] = [];

  for (const skill of skills) {
    const name = skill.contract.name;
    const matched = Boolean(await skill.match(message, session));
    if (winnerRow === null) {
      if (matched) {
        winnerRow = byName.get(name) ?? null;
      } else {
        declinedBeforeWinner.push(name);
      }
    } else if (matched && name !== 'assist') {
      shadowedMatches.push(name);
    }
  }

  return {
    query: input.query,
    pageContext,
    via: winnerRow ? 'match' : 'none',
    slashToken: null,
    winner: winnerRow,
    declinedBeforeWinner,
    shadowedMatches,
    groundingPlan,
  };
}
