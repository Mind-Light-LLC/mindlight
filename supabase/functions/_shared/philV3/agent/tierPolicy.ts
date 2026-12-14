/**
 * Assist reasoning-tier policy (Edge / Deno). Slice 1 of the Phil parity program.
 *
 * Picks the model TIER the `assist` aware loop runs at, per turn, from a single
 * server-side routing flag. The DEFAULT is 'auto' (since 2026-07-09): hard turns
 * escalate to the strong model via `isComplexTurn`, everything else runs
 * balanced. Set the flag to 'balanced' or 'strong' to pin a single tier.
 *
 *   PHIL_ASSIST_TIER unset / '' / 'auto' / unknown       -> 'auto' (strong on hard turns)
 *   PHIL_ASSIST_TIER = 'balanced'                       -> 'balanced' on every turn
 *   PHIL_ASSIST_TIER = 'strong'                         -> 'strong' on every turn
 *
 * Pure: no I/O, no provider, no clock, no `any`. Env and the turn are injected,
 * so the whole policy (heuristic included) is unit-testable and lives only here.
 * No model id is hardcoded; the tier maps to a model via `modelForTier`
 * (providers/routing.ts), which also honors the PHIL_MODEL_* env overrides.
 */

import type { SkillTier } from '../skills/types.ts';
import { isAblated } from '../ablation.ts';

/** Env reader seam (tests inject a fake). Defaults to Deno.env.get. Mirrors routing.ts. */
export type EnvGetter = (key: string) => string | undefined;

/**
 * The assist reasoning-tier flag env var name (DEFAULT 'auto' since 2026-07-09,
 * which escalates hard turns to the strong tier; see the file header and
 * `resolveAssistTier` below, both of which have said 'auto' the whole time).
 * This line read "DEFAULT 'balanced' = unchanged" until 2026-08-27, left over
 * from the slice that introduced the flag before the default moved. Reading it
 * would tell you Phil never reaches Opus, which is false and was disproved by
 * the 2026-08-03 sampling-params outage: that outage hit ONLY the strong tier,
 * which is how we know hard turns actually escalate.
 * A server-side routing flag, NOT a secret, and never `VITE_`-prefixed (a `VITE_`
 * prefix would bundle it into the browser). Mirrors the flag posture of
 * `PHIL_ACTION_TOOLS_FLAG` / `PHIL_CLARIFY_QUESTIONS_FLAG` in awareRunnerPort.
 */
export const PHIL_ASSIST_TIER_FLAG = 'PHIL_ASSIST_TIER' as const;
// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_ASSIST_TIER_FLAG = PHIL_ASSIST_TIER_FLAG;

/** The minimal per-turn shape the heuristic reads (a subset of AwareRunnerInput). */
export interface AssistTierTurn {
  /** The user's current question / message. */
  question: string;
  /** Prior turn count in this conversation (`input.history?.length`). Absent = 0. */
  historyLength?: number;
}

/**
 * Whether a turn is "hard" enough to warrant the strong model in 'auto' mode.
 * Deliberately cheap and conservative (no extra model call): only a long ask, an
 * explicitly multi-part question, a reasoning / synthesis intent, or a deep
 * thread escalates. The bias is toward 'balanced' so 'auto' never silently spends
 * Opus on a trivial turn. This is the single tunable knob, and it lives only here.
 *
 * Since 2026-10-06 it is also the thinking gate: the strong tier is Claude Opus 5.5,
 * which always thinks (at the effort set in anthropicModelCompat.ts), while the
 * balanced tier runs thinking-off. A false positive here now costs thinking tokens
 * as well as the Opus price, which is one more reason the bias stays toward balanced.
 */
export function isComplexTurn(turn: AssistTierTurn): boolean {
  const q = (turn.question ?? '').trim();
  if (q.length === 0) return false;
  // A long, detailed ask: more context to reason over.
  if (q.length >= 280) return true;
  // Multiple explicit questions in one turn.
  if ((q.match(/\?/g) ?? []).length >= 2) return true;
  // Reasoning / synthesis / planning intent. Drafting and cross-record
  // synthesis cues added 2026-07-26: "draft a board update covering our three
  // programs" is a hard turn and previously scored easy.
  if (
    /\b(analy[sz]e|compare|evaluate|assess|strateg(?:y|ize|ise)|forecast|reconcile|recommend|prioriti[sz]e|trade[- ]?offs?|why|how should|what should|how (?:are|do|does|is|can)|which (?:ones?|programs?|grants?|donors?|funds?)|organi[sz]e[d]?|inefficien(?:t|cy)|efficien(?:t|cy)|link(?:ed|age)|update (?:of|on|for|across)|walk me through|break ?down|explain|eligib(?:le|ility)|allocat(?:e|ed|ion|ions)|obligat(?:ion|ions)|compliance|runway|burn|draft|write (?:a|an|the|up)|compose|plan (?:for|out|the)|summari[sz]e (?:across|our|the)|rewrite|revise)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  // A deep, threaded conversation carries more state to hold.
  if ((turn.historyLength ?? 0) >= 8) return true;
  return false;
}

/**
 * Resolve the assist reasoning tier for a turn. Defaults to 'auto' (Opus on hard
 * turns, balanced otherwise). Pin `balanced` or `strong` explicitly via the flag
 * when you need a fixed tier.
 */
export function resolveAssistTier(turn: AssistTierTurn, env: EnvGetter = Deno.env.get): SkillTier {
  // Ablated (eval only, ablation.ts): no policy, every turn runs the balanced tier.
  if (isAblated('tier_policy')) return 'balanced';
  const raw = (env(PHIL_ASSIST_TIER_FLAG) ?? env('PHIL_V3_ASSIST_TIER'))?.trim().toLowerCase();
  if (raw === 'strong') return 'strong';
  if (raw === 'balanced') return 'balanced';
  // unset / '' / 'auto' / unknown -> auto
  return isComplexTurn(turn) ? 'strong' : 'balanced';
}
