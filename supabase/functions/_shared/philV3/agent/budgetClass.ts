/**
 * Phil budget classes per task kind (Edge / Deno). Wave 2, item 1 + Cell 4.
 *
 * Names the kind of nonprofit task a turn is and gives each kind its own bounds:
 *
 *   quick            one fact from one place                  3 reads,  1 stage,  5 rounds, 30 s
 *   standard         everything not clearly another kind      5 reads,  3 stages, 8 rounds, 90 s
 *   analysis         cross-record compare, reconcile, review  8 reads,  1 stage, 11 rounds, 90 s
 *   action           do or set up a single item               4 reads,  3 stages, 8 rounds, 90 s
 *   draft            write a piece from the org's records     6 reads,  1 stage,  9 rounds, 90 s
 *   document_intake  ingest docs / stage multi-pillar records 12 reads, 20 stages, 24 rounds, 90 s
 *
 * Bounds that do not move with the class:
 *   - No class exceeds `TURN_WALL_CLOCK_MS` (90 s), preserving SMS deferral bounds.
 *   - Wall-clock numbers come from `PHIL_TURN_BUDGET` in `budget.ts`.
 *   - No class exceeds `MAX_LOOP_CAP` rounds, so termination stays guaranteed.
 *
 * Ordinary classes (`quick`, `analysis`, `action`, `draft`) are enabled by default
 * behind `PHIL_BUDGET_CLASSES` (kill switch `0` / `false` / `off` -> `standard` 5/3/8/90 s).
 * `document_intake` elevates flag-independently (just like `programImportBudget`) so
 * uploading an audit, Form 990, or operating budget never stalls at 3 stages or 8 rounds.
 *
 * Pure: no I/O, no provider, no clock, no `any`, no em dashes.
 */

import { isComplexTurn } from './tierPolicy.ts';
import type { EnvGetter } from './tierPolicy.ts';
import {
  DEFAULT_ACTION_STAGES,
  DEFAULT_RETRIEVAL_READS,
  DOCUMENT_INTAKE_ACTION_STAGES,
  DOCUMENT_INTAKE_LOOP_CAP,
  DOCUMENT_INTAKE_RETRIEVAL_READS,
  HARD_LOOP_CAP,
  PHIL_TURN_BUDGET,
  TURN_WALL_CLOCK_MS,
} from './budget.ts';
import { detectDocumentIntakeTurn } from './pillarWriteRank.ts';

export type TaskKind = 'quick' | 'standard' | 'analysis' | 'action' | 'draft' | 'document_intake';

export interface BudgetClass {
  kind: TaskKind;
  reads: number;
  actions: number;
  loopCap: number;
  wallClockMs: number;
}

/** The server flag. Not a secret, never `VITE_`-prefixed. */
export const PHIL_BUDGET_CLASSES_FLAG = 'PHIL_BUDGET_CLASSES' as const;

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_BUDGET_CLASSES_FLAG = PHIL_BUDGET_CLASSES_FLAG;
const LEGACY_BUDGET_CLASSES_FLAG = 'PHIL_V3_BUDGET_CLASSES' as const;

/** Absolute ceiling on rounds for any class (`DOCUMENT_INTAKE_LOOP_CAP = 24`). */
export const MAX_LOOP_CAP = DOCUMENT_INTAKE_LOOP_CAP;

export const BUDGET_CLASSES: Readonly<Record<TaskKind, BudgetClass>> = Object.freeze({
  quick: {
    kind: 'quick',
    reads: 3,
    actions: 1,
    loopCap: 5,
    wallClockMs: PHIL_TURN_BUDGET.quickTurnMs,
  },
  standard: {
    kind: 'standard',
    reads: DEFAULT_RETRIEVAL_READS,
    actions: DEFAULT_ACTION_STAGES,
    loopCap: HARD_LOOP_CAP,
    wallClockMs: TURN_WALL_CLOCK_MS,
  },
  analysis: {
    kind: 'analysis',
    reads: 8,
    actions: 1,
    loopCap: 11,
    wallClockMs: TURN_WALL_CLOCK_MS,
  },
  action: { kind: 'action', reads: 4, actions: 3, loopCap: 8, wallClockMs: TURN_WALL_CLOCK_MS },
  draft: { kind: 'draft', reads: 6, actions: 1, loopCap: 9, wallClockMs: TURN_WALL_CLOCK_MS },
  document_intake: {
    kind: 'document_intake',
    reads: DOCUMENT_INTAKE_RETRIEVAL_READS,
    actions: DOCUMENT_INTAKE_ACTION_STAGES,
    loopCap: DOCUMENT_INTAKE_LOOP_CAP,
    wallClockMs: TURN_WALL_CLOCK_MS,
  },
});

export interface TaskKindTurn {
  question: string;
  historyLength?: number;
}

const DRAFT_RE =
  /\b(draft|write (?:a|an|the|up|me)|compose|rewrite|revise|thank[- ]you (?:letter|note|email)|appeal letter|board (?:update|report|packet)|case for support|letter of inquiry)\b/i;

const ANALYSIS_RE =
  /\b(analy[sz]e|compare|comparison|versus|reconcile|evaluate|assess|review (?:our|the|all)|trends?|trending|year over year|variance|forecast|breakdown|break down|across (?:all|our|every)|rank|prioriti[sz]e)\b/i;

const ACTION_RE =
  /^(?:please\s+|can you\s+|could you\s+|go ahead and\s+)?(create|add|set up|schedule|record|log|send|invite|assign|update(?! me\b)|mark|move|book|remind|categori[sz]e|tag)\b/i;

const QUICK_RE =
  /^(?:what(?:'s| is| are| was)|when(?:'s| is| are| was| did)?|who(?:'s| is| are)|where(?:'s| is)|how (?:many|much)|is there|are there|do we have|did we)\b/i;

/** Longest question still read as a single-fact lookup. */
const QUICK_MAX_CHARS = 120;

/**
 * Name the task kind of a turn. Ordered most-specific first; `document_intake`
 * wins over `draft`, `action`, and `analysis` so multi-record document staging
 * always gets enough read, stage, and round capacity.
 */
export function classifyTaskKind(turn: TaskKindTurn): TaskKind {
  const q = (turn.question ?? '').trim();
  if (q.length === 0) return 'standard';
  if (detectDocumentIntakeTurn(q)) return 'document_intake';
  if (DRAFT_RE.test(q)) return 'draft';
  if (ACTION_RE.test(q)) return 'action';
  if (ANALYSIS_RE.test(q)) return 'analysis';
  if (QUICK_RE.test(q) && q.length <= QUICK_MAX_CHARS && !isComplexTurn(turn)) return 'quick';
  return 'standard';
}

/** True by default across all workspaces unless disabled via '0', 'false', or 'off'. */
export function areBudgetClassesEnabled(
  env: EnvGetter = Deno.env.get,
  _nonprofitId?: string | null,
): boolean {
  const raw = env(PHIL_BUDGET_CLASSES_FLAG)?.trim().toLowerCase();
  const legacyRaw = env(LEGACY_BUDGET_CLASSES_FLAG)?.trim().toLowerCase();
  if (raw === '1' || raw === 'true' || raw === 'on') return true;
  if (legacyRaw === '1' || legacyRaw === 'true' || legacyRaw === 'on') return true;
  if (raw === '0' || raw === 'false' || raw === 'off') return false;
  if (legacyRaw === '0' || legacyRaw === 'false' || legacyRaw === 'off') return false;
  return true;
}

export const isBudgetClassesEnabled = areBudgetClassesEnabled;

/**
 * The budget class for a turn. `document_intake` always resolves to its full
 * 12-read / 20-stage / 24-round budget; other classes keep `standard` when the
 * flag is off.
 */
export function resolveBudgetClass(
  turn: TaskKindTurn,
  env: EnvGetter = Deno.env.get,
  nonprofitId?: string | null,
): BudgetClass {
  const kind = classifyTaskKind(turn);
  if (kind === 'document_intake') return BUDGET_CLASSES.document_intake;
  if (!areBudgetClassesEnabled(env, nonprofitId)) return BUDGET_CLASSES.standard;
  return BUDGET_CLASSES[kind];
}

/** Clamp a requested loop cap into [1, MAX_LOOP_CAP]; absent or non-finite is HARD_LOOP_CAP. */
export function clampLoopCap(cap: number | undefined): number {
  if (typeof cap !== 'number' || !Number.isFinite(cap)) return HARD_LOOP_CAP;
  return Math.min(MAX_LOOP_CAP, Math.max(1, Math.floor(cap)));
}
