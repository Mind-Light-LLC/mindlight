/**
 * Phil v4 STRUCTURAL GROUNDING, pure half (Edge / Deno runtime).
 *
 * Decides which world-model READ capabilities a turn is grounded with BEFORE the
 * model runs, instead of leaving that choice to the model.
 *
 * WHY THIS EXISTS. Production measurement over every turn ever run: `assist` ran
 * 1,030 times and 988 of those turns (95.9 percent) cited ZERO sources. Nothing
 * blocked them. `createReadTools` is unconditional, roughly two dozen read
 * capabilities are offered on every turn, and parallel reads are on. The model
 * simply did not elect to look. The comparison that makes this a design fault
 * rather than a model fault is `grant_search`, whose retrieval lives in its PORT
 * and not in the tool list: 24.9 citations per turn, 1 empty turn in 24.
 *
 * The rule that difference proves: RETRIEVAL THAT IS A TOOL IS OPTIONAL,
 * RETRIEVAL THAT IS A STAGE IS GUARANTEED. This module makes the operational
 * half of a turn a stage.
 *
 * WHAT THE MODEL GOT FOR FREE BEFORE THIS. `serializeBaseline` carries IDENTITY
 * only: name, mission, location, fiscal year end, category, annual budget,
 * founded year, EIN, description, rollup counts, connector status, ledger
 * snippets, outcome targets. Every OPERATIONAL row (a gift, a transaction, a
 * grant, a task, a donor, an event) sat behind an elected tool call. So the
 * ungrounded 96 percent is exactly the population of turns that needed an
 * operational fact and never asked for one.
 *
 * WHAT THIS IS NOT. It is not a replacement for the in-turn read tools. The
 * model keeps all of them and can still read more, adapt, and follow up. This
 * sets a FLOOR, never a ceiling: a turn now STARTS grounded rather than starting
 * empty and hoping.
 *
 * SAFETY POSTURE. Planning is pure and total: no I/O, no clock, no model call,
 * no throw. It only ever names capabilities from `GROUNDABLE_CAPABILITIES`, a
 * closed allowlist of workspace-scope READ verbs whose input schemas have
 * `required: []`, so a plan can never be executed with caller-shaped arguments
 * and can never name a write. Execution (the impure half) runs the SAME
 * `AgentReadTool.run` seam the model's own tool calls use, so there is no new
 * query, no new RLS surface, and no second provenance path.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

import {
  hasInstitutionalGrantIntent,
  isDafDonorGrantPhrase,
  planDonorPortalGrounding,
} from './donorPortalGrounding.io.ts';

/** A named set of read capabilities that answer one shape of question. */
export interface GroundingBundle {
  /** Stable id, used in telemetry and in the serialized block header. */
  readonly id: string;
  /** Capabilities to pre-read, in priority order. All must be groundable. */
  readonly capabilities: readonly string[];
  /** Lowercase substrings that, found in the question, score this bundle. */
  readonly terms: readonly string[];
  /** Page-context values that fire this bundle regardless of wording. */
  readonly pages: readonly string[];
}

/** The resolved decision for one turn. */
export interface GroundingPlan {
  /** Capability names to pre-read, deduped and capped. Never contains a write. */
  readonly capabilities: readonly string[];
  /** Bundle ids that contributed, for telemetry. Empty when the floor fired. */
  readonly bundles: readonly string[];
  /** True when nothing matched and the situational-awareness floor was used. */
  readonly usedFloor: boolean;
}

/** Inputs the planner reads. All optional except the question. */
export interface GroundingPlanInput {
  readonly question: string;
  /** The workspace surface the user is on, when the client sent one. */
  readonly pageContext?: string | null;
  /**
   * What KIND of turn this is, from the shipped deterministic classifier
   * `classifyAssistTurn`. When it says `capability` or `general`, this turn is
   * answerable without a single org row and grounding is SKIPPED entirely.
   *
   * Omitted keeps the always-ground posture, so an existing caller is unchanged.
   */
  readonly turnClass?: 'capability' | 'general' | 'org_factual';
  /** Caller boundary (`donor_portal` plans only RLS-scoped donor capabilities). */
  readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
}

/**
 * The closed allowlist of capabilities this module may ever name.
 *
 * Every entry is `access: 'read'`, `scope: 'workspace'`, and declares
 * `required: []` in its input schema, which is why the executor can invoke each
 * one with `{}` and let the capability apply its own defaults. The
 * program-scoped reads (`get_program_detail`, `list_program_artifacts`,
 * `list_program_campaigns`) are DELIBERATELY absent: they require a `programId`
 * the planner has no honest way to choose, and guessing one would ground a turn
 * in the wrong program, which is worse than not grounding it.
 */
export const GROUNDABLE_CAPABILITIES: readonly string[] = [
  'get_integration_status',
  'list_open_grants',
  'list_awarded_grants',
  'list_grant_allocations',
  'list_funds',
  'list_budgets',
  'list_grant_applications',
  'list_open_work_items',
  'list_active_programs',
  'list_recent_transactions',
  'get_burn_summary',
  'get_program_cost_snapshot',
  'get_giving_summary',
  'list_recent_donations',
  'list_top_donors',
  'list_lapsed_donors',
  'list_recent_events',
  'list_active_campaigns',
  'list_team_members',
  'list_volunteers',
  'get_board_money_pack',
  'get_reporting_readiness',
  'list_unthanked_gifts',
  'get_verification_status',
  'list_verification_attestations',
  'get_compliance_posture',
] as const;

/**
 * How many capabilities one plan may name.
 *
 * Four, for two reasons. The in-turn read budget is five
 * (`DEFAULT_RETRIEVAL_READS`) and grounding is charged separately, so a larger
 * plan would make pre-loop retrieval dominate a turn's context. And four
 * zero-argument bounded reads is already enough to answer the multi-source
 * asks that dominate the ungrounded population (money plus giving, grants plus
 * work, programs plus outcomes). Tunable by eval; it lives only here.
 */
export const MAX_GROUNDING_READS = 4 as const;

/**
 * The situational-awareness FLOOR: what a turn is grounded with when nothing
 * matched.
 *
 * This is the load-bearing constant of the whole module. The failure it fixes
 * is not "the model picked the wrong read", it is "the model picked no read at
 * all", and a floor of zero is what produced 988 uncited turns. These three
 * answer "what is going on at this organization" with CITABLE rows: an active
 * program, an open piece of work, and a recent gift.
 */
export const GROUNDING_FLOOR: readonly string[] = [
  'list_active_programs',
  'list_open_work_items',
  'list_recent_donations',
] as const;

/**
 * The bundle map. Terms are matched as lowercase SUBSTRINGS against the
 * question, so stems ('donat', 'financ', 'applicat') cover their inflections
 * without a stemmer. Order within `capabilities` is priority order: when a plan
 * is capped, later entries are the ones dropped.
 */
export const GROUNDING_BUNDLES: readonly GroundingBundle[] = [
  {
    id: 'money',
    capabilities: [
      'get_burn_summary',
      'list_recent_transactions',
      'get_board_money_pack',
      'list_funds',
      'list_budgets',
    ],
    terms: [
      'budget',
      'spend',
      'spent',
      'cash',
      'runway',
      'burn',
      'expense',
      'transaction',
      'financ',
      'money',
      'revenue',
      'deficit',
      'surplus',
      'reconcil',
      'payroll',
      'books',
      'afford',
      'cost',
      'overhead',
      'restricted fund',
    ],
    pages: ['finance', 'financials', 'money', 'board'],
  },
  {
    id: 'funds_budgets',
    capabilities: ['list_funds', 'list_budgets'],
    terms: [
      'balance',
      'restricted',
      'unrestricted',
      'fund ',
      'funds',
      'budget',
      'budgets',
      'fiscal year',
      'approved budget',
    ],
    pages: [],
  },
  {
    id: 'allocations',
    capabilities: ['list_awarded_grants', 'list_grant_allocations', 'list_active_programs'],
    terms: ['allocate', 'allocated', 'allocation', 'allocations', 'program cost'],
    pages: [],
  },
  {
    // "How much did we raise": the whole-period total, summed on the server
    // (T450), then one citable gift list. A bundle of its own rather than the
    // head of `giving`, because four donor reads already fill the cap there and
    // leading with the total would drop the lapsed or top-donor read from every
    // donor question. Declared after `money` so a spend question keeps the tie,
    // and before `giving` so a totals question about donors leads with the total.
    // Coarse: an aggregate has no row id, like `get_burn_summary`.
    id: 'giving_totals',
    capabilities: ['get_giving_summary', 'list_recent_donations'],
    terms: [
      'how much',
      'raise',
      'total',
      'money in',
      'by fund',
      'by program',
      'year to date',
      'ytd',
    ],
    pages: [],
  },
  {
    id: 'giving',
    capabilities: [
      'list_recent_donations',
      'list_top_donors',
      'list_unthanked_gifts',
      'list_lapsed_donors',
    ],
    terms: [
      'donor',
      'donat',
      'gift',
      'giving',
      'gave',
      'contribut',
      'lybunt',
      'sybunt',
      'lapsed',
      'thank',
      'acknowledg',
      'steward',
      'major gift',
      'renew',
      'pledge',
      'recurring',
      'supporter',
    ],
    pages: ['donors', 'giving', 'donations', 'crm'],
  },
  {
    id: 'grants',
    capabilities: [
      'list_open_grants',
      'list_awarded_grants',
      'list_grant_applications',
      'list_grant_allocations',
    ],
    terms: [
      'grant',
      'grant renewal',
      'funder',
      'foundation',
      'rfp',
      'nofo',
      'loi',
      'proposal',
      'applicat',
      'award',
      'submit',
      'solicitation',
      'philanthrop',
    ],
    pages: ['grants', 'grant', 'opportunities'],
  },
  {
    id: 'programs',
    capabilities: ['list_active_programs', 'get_program_cost_snapshot'],
    terms: [
      'program',
      'service',
      'beneficiar',
      'participant',
      'client served',
      'outcome',
      'impact',
      'cohort',
      'curriculum',
      'enroll',
    ],
    pages: ['programs', 'program', 'impact'],
  },
  {
    id: 'campaigns',
    capabilities: ['list_active_campaigns', 'list_recent_events'],
    terms: [
      'campaign',
      'appeal',
      'event',
      'gala',
      'fundrais',
      'ticket',
      'rsvp',
      'attend',
      'drive',
      'giving tuesday',
      'end of year',
      'year end',
    ],
    pages: ['campaigns', 'events', 'campaign'],
  },
  {
    id: 'people',
    capabilities: ['list_team_members', 'list_volunteers'],
    terms: [
      'team',
      'staff',
      'volunteer',
      'board member',
      'hire',
      'assign',
      'capacity',
      'who on',
      'who is on',
      'headcount',
      'roster',
    ],
    pages: ['team', 'volunteers', 'people'],
  },
  {
    id: 'work',
    capabilities: ['list_open_work_items'],
    terms: [
      'task',
      'todo',
      'to do',
      'next step',
      'priorit',
      'due',
      'pending',
      'blocked',
      'follow up',
      'this week',
      'behind on',
      'what should',
    ],
    pages: ['work', 'tasks', 'dashboard', 'home'],
  },
  {
    id: 'readiness',
    // The compliance posture leads: a 990, filing or governance question is
    // answered by the engine's derived verdicts, not by readiness copy.
    capabilities: ['get_compliance_posture', 'get_reporting_readiness', 'get_verification_status'],
    terms: [
      'report',
      '990',
      'audit',
      'complian',
      'filing',
      'verif',
      'trust',
      'attest',
      'deadline',
      'annual report',
      'state registration',
      'governance',
      'conflict of interest',
      'whistleblower',
    ],
    pages: ['verification', 'reporting', 'compliance'],
  },
  {
    id: 'connections',
    capabilities: ['get_integration_status'],
    terms: [
      'connect',
      'integrat',
      'sync',
      'quickbooks',
      'plaid',
      'salesforce',
      'bank',
      'import',
      'little green light',
      'bloomerang',
      'why do not you know',
      'why don',
      'link our',
    ],
    pages: ['integrations', 'connections', 'settings'],
  },
] as const;

/** Lowercase + collapse whitespace so substring matching is stable. Pure. */
function normalizeQuestion(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Score one bundle against a normalized question and page context. A page match
 * is worth more than any single term, because the surface the user is looking at
 * is a stronger statement of intent than the words they typed. Pure.
 */
const EXPLICIT_DONOR_TERM_RE =
  /\b(?:donor|donat|gift|giving|pledge|supporter|lybunt|sybunt|lapsed)\b/i;
const CLOUD_DRIVE_PHRASE_RE = /\b(?:google\s*drive|one\s*drive|onedrive|gdrive)\b/i;

export function scoreBundle(
  bundle: GroundingBundle,
  normalizedQuestion: string,
  normalizedPage: string,
): number {
  const isDaf = isDafDonorGrantPhrase(normalizedQuestion);
  if (isDaf && bundle.id === 'grants' && !hasInstitutionalGrantIntent(normalizedQuestion)) {
    return 0;
  }
  let score = 0;
  if (normalizedPage.length > 0 && bundle.pages.includes(normalizedPage)) score += 3;
  for (const term of bundle.terms) {
    if (
      bundle.id === 'giving' &&
      term === 'renew' &&
      normalizedQuestion.includes('grant') &&
      !EXPLICIT_DONOR_TERM_RE.test(normalizedQuestion)
    ) {
      continue;
    }
    if (
      bundle.id === 'campaigns' &&
      term === 'drive' &&
      CLOUD_DRIVE_PHRASE_RE.test(normalizedQuestion)
    ) {
      continue;
    }
    if (normalizedQuestion.includes(term)) score += 1;
  }
  if (isDaf && bundle.id === 'giving') score += 2;
  return score;
}

/**
 * Choose what this turn is grounded with.
 *
 * Bundles are scored, the scoring ones are taken in descending score order (ties
 * broken by declaration order, so the map reads as its own priority list), their
 * capabilities are concatenated in priority order, deduped, filtered against the
 * groundable allowlist, and capped at `MAX_GROUNDING_READS`.
 *
 * When NOTHING scores, `GROUNDING_FLOOR` fires. This is the branch that matters:
 * it is the difference between a turn that starts with three citable rows and a
 * turn that starts with an org name. Total: never throws, always returns at
 * least one capability.
 */
const ONBOARDING_SKIP_FLOOR_RE =
  /\b(?:help\s+(?:me|us)\s+(?:onboard|get\s+started|set\s+up)|can\s+you\s+(?:help\s+(?:me|us)\s+)?onboard|onboard\s+(?:me|us|our|my|the)|start\s+onboarding|set\s+up\s+(?:our|my|the)\s+(?:nonprofit|org|organization|workspace)|walk\s+(?:me|us)\s+through\s+onboarding|^help\s+me\s+onboard\b|^onboard\s+us\b)\b/i;

const SIMPLE_GREETING_RE =
  /^(?:hey|hi|hello|yo|hiya|good\s+(?:morning|afternoon|evening)|howdy|greetings)(?:\s+(?:phil|there|everyone|team))?[!.?]*$/i;

const OFF_TOPIC_QUERY_RE =
  /\b(?:weather|forecast|temperature\s+in|rain(?:ing)?\s+(?:today|tomorrow|in)|sports\s+score|who\s+won\s+the\s+(?:game|super\s+bowl|world\s+series)|tell\s+me\s+a\s+joke|recipe\s+for|stock\s+price\s+of|convert\s+\d+\s+(?:usd|eur|miles|km|celsius|fahrenheit))\b/i;

const CONNECTOR_ACTION_VERB_RE =
  /\b(?:connect|link|integrate|set\s+up|hook\s+up|log\s*in\s+to|sign\s*in\s+to|authorize|sync)\b/i;

const CONNECTOR_PROVIDER_RE =
  /\b(?:submittable|google\s*drive|gdrive|gmail|google\s*workspace|quickbooks|qbo|plaid|givebutter|salesforce|bloomerang|stripe|instrumentl|slack|outlook|onedrive|one\s+drive|sharepoint|dropbox|little\s+green\s+light)\b/i;

const WORKSPACE_DATA_QUERY_RE =
  /\b(?:budget|spend|runway|burn|donor|gift|proposal|report|audit|task|why\s+don|how\s+much|show\s+our|list|track\s+monthly)\b/i;

/** True when a turn is a simple greeting, off-topic query, or direct connector-setup ask. */
export function shouldSkipWorkspacePrefetch(rawQuestion: string): boolean {
  const q = normalizeQuestion(rawQuestion);
  if (q.length === 0) return false;
  if (SIMPLE_GREETING_RE.test(q) || OFF_TOPIC_QUERY_RE.test(q)) return true;
  return (
    CONNECTOR_ACTION_VERB_RE.test(q) &&
    CONNECTOR_PROVIDER_RE.test(q) &&
    !WORKSPACE_DATA_QUERY_RE.test(q)
  );
}

export function planGrounding(input: GroundingPlanInput): GroundingPlan {
  // A turn that needs no org row is grounded with NOTHING, and that is the other
  // half of getting this right.
  //
  // The floor exists because 988 of 1,030 production turns cited nothing, and a
  // floor of zero is what allowed that. But an unconditional floor pays four
  // bounded queries and roughly two thousand context tokens on "what is a 990?"
  // and "make that shorter", which need no org data at all and are answered
  // today, correctly, with none.
  //
  // `classifyAssistTurn` already draws exactly this line, deterministically, with
  // an org-value guard checked FIRST and `org_factual` as the default on any
  // ambiguity. So the skip is conservative by construction: a turn only skips
  // grounding when the classifier is CONFIDENT it is capability or general, and
  // anything it cannot place still grounds.
  //
  // Cheap on both sides. Skipping costs nothing when wrong (the model keeps every
  // read tool and can still fetch), and grounding a general question costs real
  // latency and tokens on the most common cheap turns there are.
  if (input.turnClass === 'capability' || input.turnClass === 'general') {
    return { capabilities: [], bundles: [], usedFloor: false };
  }
  const question = normalizeQuestion(input.question ?? '');
  if (ONBOARDING_SKIP_FLOOR_RE.test(question) || shouldSkipWorkspacePrefetch(question)) {
    return { capabilities: [], bundles: [], usedFloor: false };
  }
  const page = normalizeQuestion(input.pageContext ?? '');
  if (input.callerScope === 'donor_portal') {
    return planDonorPortalGrounding(question, page, MAX_GROUNDING_READS);
  }

  const scored = GROUNDING_BUNDLES.map((bundle, index) => ({
    bundle,
    index,
    score: scoreBundle(bundle, question, page),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const ordered: string[] =
    scored.length > 1 && scored[0].bundle.capabilities.length >= MAX_GROUNDING_READS
      ? [
          ...scored[0].bundle.capabilities.slice(0, MAX_GROUNDING_READS - 1),
          ...scored.slice(1).flatMap((entry) => [...entry.bundle.capabilities]),
          ...scored[0].bundle.capabilities.slice(MAX_GROUNDING_READS - 1),
        ]
      : scored.length > 0
        ? scored.flatMap((entry) => [...entry.bundle.capabilities])
        : [...GROUNDING_FLOOR];

  const seen = new Set<string>();
  const capabilities: string[] = [];
  for (const name of ordered) {
    if (seen.has(name)) continue;
    if (!GROUNDABLE_CAPABILITIES.includes(name)) continue;
    seen.add(name);
    capabilities.push(name);
    if (capabilities.length >= MAX_GROUNDING_READS) break;
  }

  return {
    capabilities,
    bundles: scored.map((entry) => entry.bundle.id),
    usedFloor: scored.length === 0,
  };
}

/**
 * How widely structural grounding is turned on.
 *
 * A GLOBAL BOOLEAN WAS THE WRONG SHAPE, and the build plan's own rule says so:
 * every phase gets a per-org or per-item dial, never one switch, because a single
 * global switch turns each phase into its own big-bang. Move 1 shipped with the
 * boolean anyway, which is the rule being broken by the person who wrote it.
 *
 * It matters here specifically because the Phase 0 measurement has nowhere else
 * to run. Staging carries one edge function (not Phil), no model provider
 * credential, and zero rows in `phil_turns`, so a flip there would set a variable
 * on a runtime that does not exist and measure it against no questions. The only
 * place real questions exist is production, so the dial has to be able to open
 * for ONE production org.
 */
export type GroundingScope =
  | { readonly mode: 'off' }
  | { readonly mode: 'all' }
  | { readonly mode: 'orgs'; readonly orgs: readonly string[] };

/**
 * Read the scope out of the flag's raw value.
 *
 * Three shapes, and the first two are exactly the old behaviour, so nothing that
 * set this flag before means something different now:
 *
 *   unset / '' / '0' / 'false'   -> off everywhere (the default, unchanged)
 *   '1' / 'true'                 -> on for every org (the global escape, kept)
 *   'np_a,np_b'                  -> on for ONLY those orgs
 *
 * An unrecognised value resolves to `off`, not `all`. That direction is
 * deliberate: a typo in an env var must never widen a rollout, and `off` is the
 * state every org is already in.
 *
 * Ids are compared as trimmed strings and never lowercased. `nonprofits.id` is
 * TEXT rather than a uuid, so case is data, and folding it would silently fail to
 * match the org someone actually typed.
 */
export function resolveGroundingScope(raw: string | null | undefined): GroundingScope {
  const value = (raw ?? '').trim();
  if (value === '') return { mode: 'off' };
  const lowered = value.toLowerCase();
  if (lowered === '0' || lowered === 'false') return { mode: 'off' };
  if (lowered === '1' || lowered === 'true') return { mode: 'all' };
  const orgs = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return orgs.length > 0 ? { mode: 'orgs', orgs } : { mode: 'off' };
}

/**
 * Whether this turn's org is inside the scope. A blank org id is never in an
 * allowlist, so a turn that somehow lost its org grounds with nothing rather than
 * inheriting another org's rollout.
 */
export function groundingEnabledFor(
  scope: GroundingScope,
  nonprofitId: string | null | undefined,
): boolean {
  if (scope.mode === 'off') return false;
  if (scope.mode === 'all') return true;
  const id = (nonprofitId ?? '').trim();
  return id.length > 0 && scope.orgs.includes(id);
}
