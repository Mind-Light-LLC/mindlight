/**
 * Phil program_intake skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern: no runtime I/O, no
 * provider, no DB, no `any`. It owns:
 *   - `matchesProgramIntakeIntent` (the routing predicate: a create-a-program
 *     COMMAND, never a question and never another record type),
 *   - `extractProgramDraftCandidate`, the deterministic extractor that maps a
 *     create sentence onto the mirrored `PROGRAM_DRAFT_CONTRACT` fields (name,
 *     category, frequency, an outcome target when the sentence states one),
 *   - the missing-recommended-fields derivation that keeps the staged draft
 *     honest about what setup is still open, and
 *   - the bounded, em-dash-free result-line and ask renderers.
 *
 * SINGLE-TURN THIS WAVE. The extractor reads ONE message. It never invents a
 * field it cannot ground in the sentence: an absent category stays null rather
 * than guessed, and the follow-up asks ride the staged card instead of being
 * silently defaulted. Multi-turn continuation arrives with the program rail.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import {
  PROGRAM_CATEGORY_OPTIONS,
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  type ProgramDraftPayload,
} from '../mod.ts';

/** Bound on a single user-visible string. */
const INTAKE_TEXT_MAX = 480;

/** Bound on an extracted program name. */
const NAME_MAX = 80;

/** Prefix of the name-ask reply, used to detect a multi-turn continuation. */
const INTAKE_NAME_ASK_PREFIX = 'Happy to set that program up. What should it be called?';

export interface IntakeHistoryTurn {
  role: string;
  text: string;
}

/** True when the immediately preceding assistant turn asked `INTAKE_NAME_ASK`. */
export function isProgramIntakeContinuation(history?: ReadonlyArray<IntakeHistoryTurn>): boolean {
  if (!Array.isArray(history) || history.length === 0) return false;
  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (!turn || typeof turn.role !== 'string') continue;
    if (turn.role === 'assistant') {
      return typeof turn.text === 'string' && turn.text.trim().startsWith(INTAKE_NAME_ASK_PREFIX);
    }
  }
  return false;
}

// ─── Routing predicate ────────────────────────────────────────────────────────

/** Create-verb + program phrasings, kept as sufficient substrings. */
const INTAKE_KEYWORDS: readonly string[] = [
  'create a program',
  'create a new program',
  'create program',
  'create that program',
  'start a program',
  'start a new program',
  'start that program',
  'set up a program',
  'set up a new program',
  'set up that program',
  'set up the program',
  'setup a program',
  'setup that program',
  'spin up a program',
  'spin up that program',
  'spin up the program',
  'add a program',
  'add a new program',
  'launch a program',
  'launch that program',
  'launch the program',
  'make a program',
  'make a new program',
  'new program called',
  'program called',
];

/**
 * A `create a <descriptor> program` phrasing ("set up a food pantry program").
 * The descriptor between the article and the noun becomes the name candidate.
 */
const CREATE_DESCRIPTOR_RE =
  /\b(?:create|start|set\s*up|setup|spin\s*up|add|launch|make)\s+(?:a|an|the|our)?\s*(?:new\s+)?([a-z0-9][a-z0-9\s&-]{2,50}?)\s+program\b/i;

/**
 * Words that disqualify a descriptor between a create verb and `program` from
 * being a program-creation clause (e.g. "build an intake form for the after
 * school program" or "add volunteer shifts to this program").
 */
const NON_PROGRAM_DESCRIPTOR_RE =
  /\b(?:campaign|event|grant|donation|donor|form|survey|newsletter|appeal|card|dashboard|for|to|on|in|this|that|its)\b/i;

/** Record types that are NOT a program: those creates route to their own flows. */
const INTAKE_STANDDOWN_RE =
  /\b(campaign|event|grant|volunteer opportunity|donation|donor|form|survey|newsletter|appeal)\b/i;

/**
 * An explicit create command aimed at another record kind ("create a campaign
 * for ...", "make an event instead"). During a multi-turn continuation the
 * reply is normally the program name, but a redirect that commands another
 * record type must still stand down so its own flow can route the turn. The
 * verb list mirrors `INTAKE_KEYWORDS` create verbs; the noun list mirrors
 * `INTAKE_STANDDOWN_RE`. A bare standdown noun inside a legitimate program
 * name ("Community Food Pantry donation fund") does NOT match because no
 * create verb precedes the noun.
 */
const OTHER_RECORD_CREATE_RE =
  /\b(?:create|start|set\s*up|setup|spin\s*up|add|launch|make)\b[^.?!;\n]{0,80}\b(?:campaign|event|grant|volunteer opportunity|donation|donor|form|survey|newsletter|appeal)\b/i;

/** An interrogative is a question about creating, not a command to create. */
const QUESTION_RE = /^(should|could|can|do|does|would|will|is|are|what|why|how|when)\b|\?\s*$/i;

function hasExplicitProgramCreateClause(lower: string): boolean {
  if (INTAKE_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  const m = lower.match(CREATE_DESCRIPTOR_RE);
  if (!m) return false;
  return !NON_PROGRAM_DESCRIPTOR_RE.test(m[1]);
}

/** True when the message COMMANDS creating a program, or continues `INTAKE_NAME_ASK`. */
export function matchesProgramIntakeIntent(
  text: string,
  history?: ReadonlyArray<IntakeHistoryTurn>,
): boolean {
  const lower = text.toLowerCase().trim();
  if (!lower || lower.startsWith('/')) return false;
  if (QUESTION_RE.test(lower)) return false;
  // Multi-turn continuation: the reply is normally the program name, including
  // names that contain a standdown noun ("Community Food Pantry donation
  // fund"). But a redirect that explicitly commands creating another record
  // kind must still stand down so its own flow can route the turn, per the
  // module contract ("never another record type").
  if (isProgramIntakeContinuation(history)) {
    return !OTHER_RECORD_CREATE_RE.test(lower);
  }
  const explicitCreate = hasExplicitProgramCreateClause(lower);
  if (INTAKE_STANDDOWN_RE.test(lower) && !explicitCreate) return false;
  // Deictic forms point at an EXISTING program ("add shifts to this program"):
  // those are surface edits, not creates, and the greedy descriptor regex below
  // would otherwise claim them and stage a nonsense draft named after the verb
  // phrase. The explicit create keywords still win ("new program called X").
  if (/\b(this|that|our|its)\s+program\b/.test(lower)) {
    return INTAKE_KEYWORDS.some((kw) => lower.includes(kw));
  }
  return explicitCreate;
}

// ─── Extraction ───────────────────────────────────────────────────────────────

/** What the extractor could ground in the sentence. Everything else stays null. */
export interface ProgramIntakeCandidate {
  name: string | null;
  category: string | null;
  frequency: string | null;
  /** One outcome target when the sentence states one ("aim for 150 households a week"). */
  kpiTarget: { metric: string; target: string } | null;
  /** Universal operational primitives grounded in the sentence for surface composition. */
  description?: string | null;
}

/** Category synonyms mapped onto the closed contract taxonomy. */
const CATEGORY_HINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(food|pantry|pantries|meal|meals|kitchen|grocery|groceries|hunger)\b/i, 'food'],
  [/\b(health|clinic|medical|dental|wellness|mental)\b/i, 'health'],
  [/\b(housing|shelter|homeless|rent|eviction|rehousing|house\s+\d+)\b/i, 'housing'],
  [/\b(youth|mentoring|mentorship|after-school|afterschool|kids|teens?)\b/i, 'youth'],
  [/\b(workforce|job|jobs|employment|career|apprentice|apprenticeship)\b/i, 'workforce'],
  [/\b(education|tutoring|literacy|school|stem|classroom)\b/i, 'education'],
  [/\b(arts?|music|theater|theatre|mural|dance|orchestra|instruments?)\b/i, 'arts'],
  [
    /\b(environment|climate|garden|tree|river|recycl|watershed|creek|conservation)\b/i,
    'environment',
  ],
  [/\b(advocacy|policy|organizing|rights|legal|asylum)\b/i, 'advocacy'],
  [/\b(community|neighborhood|neighbourhood|civic|foster|rescue|disaster|relief)\b/i, 'community'],
];

const FREQUENCY_HINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(daily|every day)\b/i, 'Daily'],
  [/\b(bi-?weekly|every other week|every (?:two|2) weeks)\b/i, 'Bi-Weekly'],
  [
    /\b(weekly|every week|saturdays?|sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?)\b/i,
    'Weekly',
  ],
  [/\b(monthly|every month)\b/i, 'Monthly'],
  [/\b(quarterly|every quarter)\b/i, 'Quarterly'],
  [/\b(year-?round|all year)\b/i, 'Year-Round'],
  [/\b(seasonal|summer|winter)\b/i, 'Seasonal'],
];

const TRAILING_NAME_CLAUSE_RE =
  /\s+\b(?:where|serving|aiming|for\s+(?:three|four|five|six|\d+)|to\s+(?:track|serve|distribute|deliver|house|mentor)|so\s+we|and\s+(?:build|create|make|add|keep|schedule))\b.*$/i;

const DEICTIC_GRANT_PURPOSE_RE =
  /\b(?:grant|contract|funding|award(?:ed)?(?:\s+us)?)\b[^.?!]*?\bto\s+(house|serve|support|mentor|feed|deliver|distribute|provide|defend|assist)\s+(?:[\d,]+\s+)?([a-z][a-z\s-]{2,35}?)(?:\s+(?:and|with|across|in|a\s+week|a\s+month|a\s+year|every)|[,.;!?]|$)/i;

/** "called X" / "named X" / a quoted phrase, else the create descriptor or grant purpose. */
function extractName(text: string): string | null {
  const quoted = text.match(/["“”']([^"“”']{3,80})["“”']/);
  if (quoted) return titleCase(quoted[1]);
  const called = text.match(/\b(?:called|named|titled)\s+([^,.;!?]{3,80})/i);
  if (called) {
    const cleaned = called[1].replace(TRAILING_NAME_CLAUSE_RE, '').trim();
    if (cleaned.length >= 3) return titleCase(cleaned);
  }
  const descriptor = text.match(CREATE_DESCRIPTOR_RE);
  if (descriptor && !NON_PROGRAM_DESCRIPTOR_RE.test(descriptor[1])) {
    const raw = descriptor[1].replace(/^(?:a|an|the|our|new)\s+/i, '').trim();
    if (raw.length >= 3 && !/^(new|a|an|the|this|that|our|its)$/i.test(raw)) {
      return `${titleCase(raw)} Program`;
    }
  }
  const purpose = text.match(DEICTIC_GRANT_PURPOSE_RE);
  if (purpose) {
    const verb = purpose[1].toLowerCase();
    const subject = purpose[2].trim();
    const suffix = verb === 'house' ? 'Housing Program' : 'Program';
    return `${titleCase(subject)} ${suffix}`;
  }
  return null;
}

function titleCase(raw: string): string {
  return raw
    .trim()
    .slice(0, NAME_MAX)
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** "aim for 150 households a week" style target statements. */
const TARGET_RE =
  /\b(?:aim for|aiming for|target of|targeting|serve|serving|reach|reaching)\s+([\d,]{1,7})\s*(households?|families|people|individuals|students|meals|rides|visits|clients)?(?:\s*(?:a|per|each)\s*(week|month|day|year))?/i;

const BROAD_TARGET_RE =
  /\b(?:distribute|distributing|deliver|delivering|house|housing|mentor|mentoring|place|placing|plant|planting|support|supporting|help|helping|for)\s+([\d,]{1,7})\s+(?:[a-z0-9'-]+\s+){0,4}?(households?|families|people|individuals|students|veterans|seniors|youth|children|animals|pets|meals|packs|kits|boxes|bags|coats|instruments|trees|plantings|clients|applicants|tenants|apprentices)(?:\s*(?:a|per|each)\s*(week|month|day|year|semester|quarter))?/i;

function extractTarget(text: string): { metric: string; target: string } | null {
  const m = text.match(TARGET_RE) ?? text.match(BROAD_TARGET_RE);
  if (!m) return null;
  const target = m[1].replace(/,/g, '');
  if (!/^\d+$/.test(target) || Number(target) === 0) return null;
  const unit = (m[2] ?? 'people').toLowerCase();
  const period = m[3] ? ` per ${m[3].toLowerCase()}` : '';
  const metric = `${unit[0].toUpperCase()}${unit.slice(1)} served${period}`;
  return { metric, target };
}

/**
 * Universal operational primitives across any nonprofit sector. Maps domain-specific
 * nouns and workflows onto canonical operational descriptors so `proposeProgramSurface`
 * composes the right `program_surface_v1` modules for unseen nonprofit domains.
 */
const OPERATIONAL_PRIMITIVE_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\b(diapers?|formula|hygiene|kits?|packs?|boxes|bags|blankets?|crates?|instruments?|violins?|brass|books?|laptops?|equipment|tools?|medications?|aid|lending|loaner|distribute|distributing|deliver|delivering|supplies|pantry)\b/i,
    'Distributes supplies and inventory items',
  ],
  [
    /\b(case|cases|caseload|client|clients|intake|referrals?|stages?|pipeline|triage|tenants?|eviction|court|represent|defense|legal|asylum|immigrant|apprentices?|apprenticeship|cohort|fellows?|internships?|placements?|placed|applicants?|foster|adoption|rescue|rehousing|navigation)\b/i,
    'Tracks client case stages and intake referrals',
  ],
  [
    /\b(confidential|private|sensitive|survivor|domestic|advocate|privileged|attorneys?|counseling|therapy|hipaa|legal notes)\b/i,
    'Maintains confidential advocate notes',
  ],
  [
    /\b(sites?|locations?|field|routes?|stops?|mobile|schools?|campus|shelters?|clinics?|courthouse|trailheads?|trails?|watershed|creek|parks?|habitat|regional|staging)\b/i,
    'Operates across field sites and locations',
  ],
  [
    /\b(volunteers?|shifts?|rosters?|sign-?ups?|crews?|staffing|mentors?|tutors?|coaches|drivers?|docents?|pro-?bono)\b/i,
    'Coordinates volunteer shifts and rosters',
  ],
];

function extractOperationalDescription(
  text: string,
  kpiTarget: { metric: string; target: string } | null,
): string | null {
  const clauses: string[] = [];
  for (const [re, descriptor] of OPERATIONAL_PRIMITIVE_RULES) {
    if (re.test(text)) clauses.push(descriptor);
  }
  if (
    kpiTarget ||
    /\b(targets?|goals?|metrics?|kpis?|outcomes?|aiming|aim for|serve|serving|(?:a|per|each)\s+(?:day|week|month|year|semester|quarter))\b/i.test(
      text,
    )
  ) {
    clauses.push('Tracks outcome metrics and service goals');
  }
  if (clauses.length === 0) return null;
  return `${clauses.join('. ')}.`.slice(0, INTAKE_TEXT_MAX);
}

function firstHit(text: string, hints: ReadonlyArray<readonly [RegExp, string]>): string | null {
  for (const [re, value] of hints) if (re.test(text)) return value;
  return null;
}

/** Extract a leading program name from a direct follow-up reply to `INTAKE_NAME_ASK`. */
function extractContinuationName(text: string): string | null {
  const stripped = text
    .trim()
    .replace(
      /^(?:call it|name it|it's called|it is called|it should be called|let's call it|lets call it)\s+/i,
      '',
    );
  const clause = stripped
    .split(
      /[,;.\n]|\b(?:daily|every day|bi-?weekly|every other week|weekly|every week|monthly|every month|quarterly|every quarter|year-?round|all year|seasonal|aim for|aiming for|target of|targeting|serve|serving|reach|reaching)\b/i,
    )[0]
    ?.trim();
  if (!clause || clause.length < 3 || clause.length > NAME_MAX) return null;
  if (!/[a-z]/i.test(clause)) return null;
  return titleCase(clause);
}

/** Deterministic extraction. Grounded fields only; nothing invented. */
export function extractProgramDraftCandidate(
  text: string,
  history?: ReadonlyArray<IntakeHistoryTurn>,
): ProgramIntakeCandidate {
  const continuing = isProgramIntakeContinuation(history);
  const priorUserText =
    continuing && Array.isArray(history)
      ? history
          .filter((h) => h && h.role === 'user' && typeof h.text === 'string')
          .slice(-2)
          .map((h) => h.text)
          .join(' ')
      : '';
  const combined = priorUserText ? `${priorUserText} ${text}` : text;
  const category = firstHit(text, CATEGORY_HINTS) ?? firstHit(combined, CATEGORY_HINTS);
  const directName = extractName(text);
  const name = directName ?? (continuing ? extractContinuationName(text) : null);
  const kpiTarget = extractTarget(text) ?? extractTarget(combined);
  const description = extractOperationalDescription(combined, kpiTarget);
  return {
    name,
    category:
      category && (PROGRAM_CATEGORY_OPTIONS as readonly string[]).includes(category)
        ? category
        : null,
    frequency: firstHit(text, FREQUENCY_HINTS) ?? firstHit(combined, FREQUENCY_HINTS),
    kpiTarget,
    description,
  };
}

function normalizeStagedCategory(
  argCategory: unknown,
  rawName: string,
  rawDesc: string,
  fallbackCategory: string | null,
): string | null {
  const allowed = PROGRAM_CATEGORY_OPTIONS as readonly string[];
  if (typeof argCategory === 'string' && argCategory.trim().length > 0) {
    const lower = argCategory.trim().toLowerCase();
    if (allowed.includes(lower)) return lower;
    const fromArg = firstHit(argCategory, CATEGORY_HINTS);
    if (fromArg && allowed.includes(fromArg)) return fromArg;
  }
  const inferred = firstHit(`${rawName} ${rawDesc}`, CATEGORY_HINTS) ?? fallbackCategory;
  return inferred && allowed.includes(inferred) ? inferred : null;
}

function normalizeStagedFrequency(
  argFrequency: unknown,
  fallbackFrequency: string | null,
): string | null {
  if (typeof argFrequency === 'string' && argFrequency.trim().length > 0) {
    return firstHit(argFrequency.trim(), FREQUENCY_HINTS);
  }
  return fallbackFrequency;
}

interface PromotedProgramEntry {
  name: string;
  payload: Record<string, unknown>;
  missing: string[];
  prose: string;
}

function buildPromotedProgramEntry(
  args: Record<string, unknown>,
  sourceText: string,
  fallback: ProgramIntakeCandidate,
  isFirst: boolean,
): PromotedProgramEntry | null {
  const argName =
    typeof args.name === 'string' && args.name.trim().length > 0 ? titleCase(args.name) : null;
  const rawName = argName ?? (isFirst ? fallback.name : null);
  if (!rawName) return null;

  const rawDescription =
    typeof args.description === 'string' && args.description.trim().length > 0
      ? args.description.trim().slice(0, INTAKE_TEXT_MAX)
      : null;

  const rawCategory = normalizeStagedCategory(
    args.category,
    rawName,
    rawDescription ?? '',
    isFirst ? fallback.category : null,
  );
  const rawFrequency = normalizeStagedFrequency(
    args.frequency,
    isFirst ? fallback.frequency : null,
  );

  const validated = PROGRAM_DRAFT_CONTRACT.validate({
    name: rawName,
    description: rawDescription,
    category: rawCategory,
    frequency: rawFrequency,
    status: 'planning',
    kpis: isFirst && fallback.kpiTarget ? { targets: [fallback.kpiTarget] } : null,
  });
  if ('issues' in validated) return null;

  const draft = validated.draft;
  const missing = missingRecommendedFields(draft);
  return {
    name: draft.name,
    payload: { ...toCreateData(draft), sourceText: sourceText.slice(0, 600) },
    missing,
    prose: renderStagedProse(draft, missing),
  };
}

/**
 * Promote aware-loop `program-create` staged actions (`result.stagedActions`)
 * into a `program_intake` `draftAction` so `PhilProgramIntakeCard` renders in
 * production chat without requiring the dev-only LAM flag. Supports multiple
 * staged programs via `additionalDrafts` when 2+ valid actions are staged.
 */
export function promoteStagedProgramCreateToDraftAction(
  stagedActions: ReadonlyArray<{ target?: string; args?: Record<string, unknown> }>,
  sourceText: string,
): Record<string, unknown> | null {
  const programCreates = stagedActions.filter(
    (action): action is { target: string; args: Record<string, unknown> } =>
      Boolean(
        action?.target === 'program-create' && action.args && typeof action.args === 'object',
      ),
  );
  if (programCreates.length === 0) return null;

  const fallback = extractProgramDraftCandidate(sourceText);
  const entries = programCreates
    .map((action, idx) => buildPromotedProgramEntry(action.args, sourceText, fallback, idx === 0))
    .filter((entry): entry is PromotedProgramEntry => entry !== null);
  if (entries.length === 0) return null;

  const [first, ...rest] = entries;
  return {
    kind: 'program_intake',
    action: 'program-create',
    payload: first.payload,
    missing: first.missing,
    prose: first.prose,
    ...(rest.length > 0 ? { additionalDrafts: rest } : {}),
  };
}

// ─── Staged-draft helpers ─────────────────────────────────────────────────────

/** The setup fields worth asking about when the sentence did not carry them. */
export function missingRecommendedFields(draft: ProgramDraftPayload): string[] {
  const missing: string[] = [];
  if (!draft.category) missing.push('category');
  if (!draft.frequency) missing.push('frequency');
  if (!draft.kpis) missing.push('an outcome target');
  if (!draft.description) missing.push('a one-line description');
  if (!draft.start_date) missing.push('a start date');
  return missing;
}

function bounded(text: string): string {
  return text.length <= INTAKE_TEXT_MAX ? text : `${text.slice(0, INTAKE_TEXT_MAX - 1)}…`;
}

/** The RESULT LINE for a staged create (prose rides the draft card, not here). */
export function renderStagedLine(draft: ProgramDraftPayload, missing: string[]): string {
  const facts: string[] = [];
  if (draft.category) facts.push(draft.category);
  if (draft.frequency) facts.push(draft.frequency.toLowerCase());
  const factsPart = facts.length > 0 ? ` (${facts.join(', ')})` : '';
  const kpis = draft.kpis as { targets?: Array<{ metric: string; target: string }> } | null;
  const targetPart =
    kpis?.targets && kpis.targets.length > 0
      ? ` with a target of ${kpis.targets[0].target} ${kpis.targets[0].metric.toLowerCase()}`
      : '';
  const missingPart = missing.length > 0 ? ` Still open: ${missing.slice(0, 3).join(', ')}.` : '';
  return bounded(
    `Staged a program draft: ${draft.name}${factsPart}${targetPart}. Nothing is saved until you approve.${missingPart}`,
  );
}

/** The conversational prose the staged card carries above the approve button. */
export function renderStagedProse(draft: ProgramDraftPayload, missing: string[]): string {
  const ask =
    missing.length > 0
      ? ` To finish the spec, tell me ${missing.slice(0, 2).join(' and ')}.`
      : ' The spec is complete enough to start tracking weeks.';
  return bounded(`I set up ${draft.name} as a draft you can approve, edit, or discard.${ask}`);
}

/** The ask when no name could be grounded: one question, one example. */
export const INTAKE_NAME_ASK =
  'Happy to set that program up. What should it be called? For example: "Create a program called Community Food Pantry, weekly, aiming for 150 households a week."';
