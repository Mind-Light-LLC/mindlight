/**
 * Phil program_health skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern (mirrors
 * financeHealth.io.ts): no runtime I/O, no provider, no DB, no `any`. It owns:
 *   - `matchesProgramHealthIntent` (the routing predicate),
 *   - the `ProgramPulse` result type: a DERIVED, never stored, diagnostic of one
 *     program (spec completeness, outcome targets vs currents, module-record
 *     freshness) plus the gap list with the elicitation each gap implies,
 *   - `computeProgramPulse` over the spine the `_shared/programSpineV1.ts`
 *     mirror lifts from a `nonprofit_programs` row, and
 *   - the bounded, em-dash-free render helpers.
 *
 * THE NEVER-BLANK RULE. This skill exists so Phil can ALWAYS produce a program
 * diagnostic. A thin program does not abstain: it renders as a gap map whose
 * every line names what is missing and what answering it would take. The only
 * abstain is an org with zero programs, and even that names the next step.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { ProgramSpineV1 } from '../../programSpineV1.ts';

/** The rolling freshness window for program_surface_records activity. */
export const PROGRAM_FRESH_DAYS = 14;

/** Bound on a single user-visible string. */
const PROGRAM_TEXT_MAX = 600;

/** How many spine checks the pulse scores (kept aligned with the src scorer). */
export const PULSE_CHECK_COUNT = 7;

// ─── Routing predicate ────────────────────────────────────────────────────────

/**
 * Sufficient program-health phrases. Kept as exact substrings (first-match
 * routing is deterministic), specific enough that finance, grant, donor, and
 * campaign questions never land here.
 */
const PROGRAM_HEALTH_KEYWORDS: readonly string[] = [
  'program pulse',
  'pulse on our programs',
  'pulse on the program',
  'program health',
  'health of our programs',
  'how are our programs',
  'how are the programs',
  'how is our program',
  'how is the program',
  'program status',
  'status of our programs',
  'programs overview',
  'program overview',
  'are our programs on track',
  'program check-in',
  'program check in',
];

/**
 * Subjects that belong to OTHER skills. A message carrying one of these routes
 * to the finance / grant / donor / campaign specialists (or to program_intake
 * for a create command), never here.
 */
const PROGRAM_HEALTH_STANDDOWN_RE =
  /\b(grant|campaign|donor|donation|financ\w*|spending|expense|990|event|volunteer|create|start a program|set up a program|new program|doing\s+(?:the\s+)?(?:best|worst)|cut\s+back|scale\s+back|sunset|expand|prioritize|underperforming|compare|compared\s+to)\b/i;

/** True when the message asks how a program (or the programs) are doing. */
export function matchesProgramHealthIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (PROGRAM_HEALTH_STANDDOWN_RE.test(lower)) return false;
  return PROGRAM_HEALTH_KEYWORDS.some((kw) => lower.includes(kw));
}

// ─── Pulse types ──────────────────────────────────────────────────────────────

/** One missing spine field, with the elicitation that would fill it. */
export interface ProgramPulseGap {
  key: string;
  /** Short label for the gap row ("Outcome targets"). */
  label: string;
  /** The question Phil asks to close the gap. */
  ask: string;
}

/** One outcome target row with numeric progress when both ends parse. */
export interface ProgramPulseOutcome {
  metric: string;
  target: string | null;
  current: string | null;
  /** Parsed numbers when both target and current are numeric, else null. */
  targetNum: number | null;
  currentNum: number | null;
}

/** Module-record freshness for one program's generated surface. */
export interface ProgramSurfaceStats {
  moduleCount: number;
  /** Modules with at least one record updated inside PROGRAM_FRESH_DAYS. */
  freshModuleCount: number;
  lastRecordAt: string | null;
}

/** The derived pulse of one program. Computed on every ask; never stored. */
export interface ProgramPulse {
  programId: string;
  name: string;
  status: string | null;
  /** 0..100 over the seven spine checks. */
  spinePercent: number;
  gaps: ProgramPulseGap[];
  outcomes: ProgramPulseOutcome[];
  servedCount: number;
  budgetTotal: number;
  campaignLinked: boolean;
  surface: ProgramSurfaceStats;
}

// ─── Pulse derivation ─────────────────────────────────────────────────────────

/** Parse a numeric string like "4,000" or "150"; null when it does not parse. */
export function parsePulseNumber(value: string | null | undefined): number | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[,$\s]/g, '');
  if (cleaned.length === 0) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function outcomeRows(spine: ProgramSpineV1): ProgramPulseOutcome[] {
  return spine.outcomes.kpis.slice(0, 8).map((row) => {
    const target = row.target ?? null;
    const current = row.current ?? null;
    return {
      metric: row.metric,
      target,
      current,
      targetNum: parsePulseNumber(target),
      currentNum: parsePulseNumber(current),
    };
  });
}

/**
 * The seven spine checks, each carrying the elicitation its gap implies. Kept
 * semantically aligned with the src `spineCompletenessScore` so the workspace
 * and Phil agree about what "complete" means.
 */
function pulseChecks(
  spine: ProgramSpineV1,
): Array<{ key: string; label: string; ask: string; ok: boolean }> {
  return [
    {
      key: 'name',
      label: 'Program name',
      ask: 'What is the program called?',
      ok: spine.profile.name.trim().length > 0 && spine.profile.name !== 'Program',
    },
    {
      key: 'population',
      label: 'Population served',
      ask: 'Who does this program serve?',
      ok: Boolean(spine.profile.population?.trim()),
    },
    {
      key: 'problem',
      label: 'Problem statement',
      ask: 'What problem does it address?',
      ok: Boolean(spine.profile.problemStatement?.trim()),
    },
    {
      key: 'outcomes',
      label: 'Outcome targets',
      ask: 'What outcome targets should we track?',
      ok: spine.outcomes.kpis.length > 0,
    },
    {
      key: 'budget',
      label: 'Budget',
      ask: 'What is the program budget?',
      ok: spine.budget.total > 0 || spine.budget.lines.length > 0,
    },
    {
      key: 'beneficiaries',
      label: 'Beneficiary count',
      ask: 'How many people has it served so far?',
      ok: spine.beneficiaries.servedCount > 0 || spine.beneficiaries.rosterCount > 0,
    },
    {
      key: 'campaign',
      label: 'Linked campaign',
      ask: 'Which campaign funds this program?',
      ok:
        Boolean(spine.campaigns.primaryCampaignId) || spine.campaigns.linkedCampaignIds.length > 0,
    },
  ];
}

/** Derive the pulse of one program from its spine + surface-record stats. */
export function computeProgramPulse(
  spine: ProgramSpineV1,
  status: string | null,
  surface: ProgramSurfaceStats,
): ProgramPulse {
  const checks = pulseChecks(spine);
  const done = checks.filter((c) => c.ok).length;
  return {
    programId: spine.programId,
    name: spine.profile.name,
    status,
    spinePercent: Math.round((done / checks.length) * 100),
    gaps: checks.filter((c) => !c.ok).map(({ key, label, ask }) => ({ key, label, ask })),
    outcomes: outcomeRows(spine),
    servedCount: Math.max(spine.beneficiaries.servedCount, spine.beneficiaries.rosterCount),
    budgetTotal: spine.budget.total,
    campaignLinked:
      Boolean(spine.campaigns.primaryCampaignId) || spine.campaigns.linkedCampaignIds.length > 0,
    surface,
  };
}

/** Is an ISO timestamp inside the freshness window ending at `now`? */
export function isFreshTimestamp(iso: string | null, now: Date, windowDays: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  return now.getTime() - t <= windowDays * 24 * 60 * 60 * 1000;
}

// ─── Rendering ────────────────────────────────────────────────────────────────

function bounded(text: string): string {
  return text.length <= PROGRAM_TEXT_MAX ? text : `${text.slice(0, PROGRAM_TEXT_MAX - 1)}…`;
}

/** The user-visible pulse of one program. Honest about gaps, never blank. */
export function renderProgramPulseText(pulse: ProgramPulse): string {
  const parts: string[] = [`${pulse.name} pulse: spec ${pulse.spinePercent}% complete.`];

  const tracked = pulse.outcomes.filter((o) => o.targetNum !== null && o.currentNum !== null);
  if (tracked.length > 0) {
    const lead = tracked
      .slice(0, 2)
      .map((o) => `${o.metric} at ${o.current} of ${o.target}`)
      .join('; ');
    parts.push(`Tracking: ${lead}.`);
  } else if (pulse.outcomes.length > 0) {
    parts.push(
      `${pulse.outcomes.length} outcome ${pulse.outcomes.length === 1 ? 'target' : 'targets'} set, no measurements logged yet.`,
    );
  }

  if (pulse.surface.moduleCount > 0) {
    parts.push(
      `${pulse.surface.freshModuleCount} of ${pulse.surface.moduleCount} workspace modules updated in the last ${PROGRAM_FRESH_DAYS} days.`,
    );
  }

  if (pulse.gaps.length > 0) {
    parts.push(`Gaps: ${pulse.gaps.map((g) => g.label.toLowerCase()).join(', ')}.`);
    parts.push(`Answer any of these and the pulse fills in: ${pulse.gaps[0].ask}`);
  } else {
    parts.push('No spine gaps. Keep logging weeks and the trend view sharpens.');
  }

  return bounded(parts.join(' '));
}

/** The org-level pulse when no single program was named: worst-first list. */
export function renderOrgPulseText(pulses: ProgramPulse[]): string {
  const sorted = [...pulses].sort((a, b) => a.spinePercent - b.spinePercent);
  const listing = sorted
    .slice(0, 6)
    .map((p) => `${p.name} ${p.spinePercent}%`)
    .join('; ');
  const weakest = sorted[0];
  const parts = [
    `${pulses.length} ${pulses.length === 1 ? 'program' : 'programs'} on record. Spec completeness: ${listing}.`,
  ];
  if (weakest && weakest.gaps.length > 0) {
    parts.push(
      `${weakest.name} is thinnest; its first gap: ${weakest.gaps[0].label.toLowerCase()}.`,
    );
  }
  return bounded(parts.join(' '));
}

/** Fixed copy for the failed-read abstain. */
export const PROGRAM_HEALTH_FAILED_TEXT =
  'I could not read your programs just now. Try again in a moment.';

/** Fixed copy for the zero-programs abstain. Names the next step, never blank. */
export const PROGRAM_HEALTH_EMPTY_TEXT =
  'No programs on record yet. Say "create a program" and I will set one up with you.';
