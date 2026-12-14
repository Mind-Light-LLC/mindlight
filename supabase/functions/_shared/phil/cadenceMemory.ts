/**
 * Cross-thread cadence memory, anti-repetition opening ring buffer, and
 * pragmatic nudge-cooldown ledger for Phil (Edge / Deno runtime).
 *
 * Implements CHI '25 Inner Thoughts anti-nagging and cadence variation without
 * adding LLM calls: pure deterministic state transitions carried inside
 * `phil_memory_entries` working memory JSONB (`structured_payload.cadence`).
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export type PhilCadenceStyle =
  'crisp_colleague' | 'warm_brief' | 'continuity_callback' | 'direct_question';

export interface NudgeCooldownEntry {
  readonly subjectKey: string;
  readonly nudgedAtIso: string;
  readonly cooldownUntilIso: string;
}

export interface CadenceMemoryState {
  readonly recentOpenings: readonly string[];
  readonly lastCadenceStyle: PhilCadenceStyle | null;
  readonly nudgeCooldowns: readonly NudgeCooldownEntry[];
}

export const DEFAULT_NUDGE_COOLDOWN_MS = 48 * 60 * 60 * 1000;
export const MAX_RECENT_OPENINGS = 10;
export const MAX_COOLDOWN_ENTRIES = 25;

const CADENCE_STYLES: readonly PhilCadenceStyle[] = [
  'crisp_colleague',
  'warm_brief',
  'continuity_callback',
  'direct_question',
];

const CADENCE_STYLE_HINTS: Record<PhilCadenceStyle, string> = {
  crisp_colleague:
    'Cadence: crisp colleague. Lead directly and skip throat-clearing; you decide the message count and structure needed (1 crisp bubble for simple asks, or multiple short topic-by-topic bubbles like 3, 5, or 7 for richer solutions).',
  warm_brief:
    'Cadence: warm and brief. Natural conversational phrasing, grounded and concise; you decide whether 1 crisp bubble or multiple short topic-by-topic bubbles best fits the query.',
  continuity_callback:
    'Cadence: natural continuity. Acknowledge context lightly without restating the whole prompt, choosing the number of short bubbles and structure the topic calls for.',
  direct_question:
    'Cadence: direct and practical. Stay grounded and concise, deciding how many short bubbles cleanly walk through the answer.',
};

export function emptyCadenceMemory(): CadenceMemoryState {
  return {
    recentOpenings: [],
    lastCadenceStyle: null,
    nudgeCooldowns: [],
  };
}

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Extract the normalized opening clause (up to 90 chars) of an assistant turn. */
export function extractOpeningClause(text: string): string | null {
  if (typeof text !== 'string') return null;
  const firstLine = text.trim().split(/\n+/)[0]?.trim() ?? '';
  if (!firstLine) return null;
  const opening = (firstLine.split(/(?<=[.!?])\s+/)[0] ?? firstLine).slice(0, 90).trim();
  return opening.length >= 6 ? opening : null;
}

/** Append an assistant opening clause to the cross-thread ring buffer (newest last, capped at 10). */
export function appendRecentOpening(
  state: CadenceMemoryState,
  assistantText: string,
): CadenceMemoryState {
  const opening = extractOpeningClause(assistantText);
  if (!opening) return state;
  const lower = opening.toLowerCase();
  const filtered = state.recentOpenings.filter((item) => item.toLowerCase() !== lower);
  const next = [...filtered, opening].slice(-MAX_RECENT_OPENINGS);
  return {
    ...state,
    recentOpenings: next,
  };
}

/**
 * Sample the next conversational cadence style deterministically from `seedKey`,
 * guaranteeing it never repeats `priorStyle` on back-to-back turns.
 */
export function sampleNextCadenceStyle(
  seedKey: string,
  priorStyle: PhilCadenceStyle | null,
): PhilCadenceStyle {
  const idx = fnv1a32(seedKey || 'phil') % CADENCE_STYLES.length;
  const chosen = CADENCE_STYLES[idx] ?? 'crisp_colleague';
  if (priorStyle && chosen === priorStyle) {
    return CADENCE_STYLES[(idx + 1) % CADENCE_STYLES.length] ?? 'warm_brief';
  }
  return chosen;
}

/**
 * True when Phil already proactively nudged about `subjectKey` and its cooldown
 * window has not expired. Hard deadlines under 24h (`urgentUnder24h: true`)
 * intentionally bypass routine cooldowns.
 */
export function isSubjectCoolingDown(
  state: CadenceMemoryState,
  subjectKey: string,
  now: Date,
  urgentUnder24h = false,
): boolean {
  if (urgentUnder24h) return false;
  const key = subjectKey.trim().toLowerCase();
  if (!key) return false;
  const nowMs = now.getTime();
  return state.nudgeCooldowns.some((entry) => {
    if (entry.subjectKey.trim().toLowerCase() !== key) return false;
    const untilMs = Date.parse(entry.cooldownUntilIso);
    return !Number.isNaN(untilMs) && nowMs < untilMs;
  });
}

/** Record a proactive nudge cooldown and prune expired entries (capped at 25). */
export function recordSubjectNudge(
  state: CadenceMemoryState,
  subjectKey: string,
  now: Date,
  ttlMs = DEFAULT_NUDGE_COOLDOWN_MS,
): CadenceMemoryState {
  const key = subjectKey.trim();
  if (!key) return state;
  const lower = key.toLowerCase();
  const nowMs = now.getTime();
  const active = state.nudgeCooldowns.filter((entry) => {
    if (entry.subjectKey.trim().toLowerCase() === lower) return false;
    const untilMs = Date.parse(entry.cooldownUntilIso);
    return !Number.isNaN(untilMs) && nowMs < untilMs;
  });
  const entry: NudgeCooldownEntry = {
    subjectKey: key,
    nudgedAtIso: now.toISOString(),
    cooldownUntilIso: new Date(nowMs + Math.max(0, ttlMs)).toISOString(),
  };
  return {
    ...state,
    nudgeCooldowns: [...active, entry].slice(-MAX_COOLDOWN_ENTRIES),
  };
}

/** Build a compact volatile prompt directive combining cadence variation and banned openings. */
export function buildCadenceDirective(
  style: PhilCadenceStyle | null | undefined,
  bannedOpenings: readonly string[],
): string {
  const parts: string[] = [];
  if (style) {
    parts.push(CADENCE_STYLE_HINTS[style]);
  }
  const uniqueOpenings: string[] = [];
  for (const raw of bannedOpenings) {
    const clean = raw.trim();
    if (clean.length < 6) continue;
    if (!uniqueOpenings.some((o) => o.toLowerCase() === clean.toLowerCase())) {
      uniqueOpenings.push(clean);
    }
    if (uniqueOpenings.length >= 6) break;
  }
  if (uniqueOpenings.length > 0) {
    parts.push(
      'Voice continuity: vary your opening phrasing and sentence cadence from recent replies ' +
        `(do not reuse these recent openings: ${uniqueOpenings.map((o) => JSON.stringify(o)).join(', ')}). ` +
        'Never repeat canned stock intros across turns.',
    );
  }
  return parts.join(' ');
}
