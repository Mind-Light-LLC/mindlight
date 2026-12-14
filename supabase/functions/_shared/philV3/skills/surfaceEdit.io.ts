/**
 * Phil surface_edit skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern: no runtime I/O, no
 * provider, no DB, no `any`. It owns:
 *   - `matchesSurfaceEditIntent` (the routing predicate: an add-a-tool COMMAND
 *     aimed at a program's own surface, never a program create, never another
 *     record noun, never a question),
 *   - `extractSurfaceModuleCandidate`, the deterministic extractor that maps the
 *     sentence onto the CLOSED `program_surface_v1` module set plus an optional
 *     grounded title. Nothing outside the closed set is ever proposable, which
 *     is the design-manifest rule ("a module that cannot render must not be
 *     proposable") stated in code,
 *   - the bounded, em-dash-free result-line, prose, and ask renderers.
 *
 * The skill NEVER writes: it stages `{ type, title }` and the governed client
 * `program-surface-edit` assistant action commits after a human approval,
 * rebuilding the module through the client's own `createProgramSurfaceModule` +
 * `parseProgramSurfaceV1` choke points. Single-turn, one module per stage.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

/** Bound on a single user-visible string. */
const EDIT_TEXT_MAX = 480;

/** Bound on an extracted module title. */
const TITLE_MAX = 60;

/** The closed module set, mirrored from `programSurfaceV1` (client + edge). */
export const SURFACE_EDIT_MODULE_TYPES = [
  'inventory_catalog',
  'field_sites',
  'volunteer_shifts',
  'kpi_strip',
  'quick_links',
  'staged_records',
  'confidential_notes',
] as const;

export type SurfaceEditModuleType = (typeof SURFACE_EDIT_MODULE_TYPES)[number];

/** Default titles per type, matching the client proposer's vocabulary. */
export const SURFACE_EDIT_DEFAULT_TITLES: Record<SurfaceEditModuleType, string> = {
  inventory_catalog: 'Inventory',
  field_sites: 'Field sites',
  volunteer_shifts: 'Volunteer shifts',
  kpi_strip: 'Headline numbers',
  quick_links: 'Quick links',
  staged_records: 'Case board',
  confidential_notes: 'Confidential notes',
};

// ─── Routing predicate ────────────────────────────────────────────────────────

/** Add / track verbs that make this a COMMAND about the surface. */
const EDIT_VERB_RE = /\b(add|track|set up|setup|create|start|put|log)\b/i;

/** The tool nouns, per module type, in priority order. */
const MODULE_HINTS: ReadonlyArray<readonly [RegExp, SurfaceEditModuleType]> = [
  [
    /\b(inventory|inventories|stock|supplies|pantry|items?|kits?|goods|equipment|instruments?)\b/i,
    'inventory_catalog',
  ],
  [/\b(shifts?|rosters?|crew|staffing|sign-?ups?)\b/i, 'volunteer_shifts'],
  [/\b(sites?|locations?|routes?|stops?)\b/i, 'field_sites'],
  [/\b(kpis?|metrics?|headline numbers?|targets?|scoreboard)\b/i, 'kpi_strip'],
  [
    /\b(case board|case stages?|caseload|client referrals?|intake stages?|staged records?|triage board)\b/i,
    'staged_records',
  ],
  [
    /\b(confidential notes?|private notes?|survivor notes?|advocate notes?|privileged notes?|clinical notes?|case notes?)\b/i,
    'confidential_notes',
  ],
  [/\b(links?|bookmarks?|resources)\b/i, 'quick_links'],
];

/** Generic tool words that signal surface intent without naming a kind. */
const GENERIC_TOOL_RE = /\b(tool|module|tracker|widget)\b/i;

/**
 * Record nouns owned by other flows. `form` and `card` belong to build_card,
 * `letter` to the recipes, and the rest to their own creates. A message naming
 * one of these is not a surface edit even if it also says "add".
 */
const EDIT_HARD_STANDDOWN_RE =
  /\b(campaign|event|donation|donors?|form|survey|newsletter|appeal|letter|card|skill)\b/i;

/**
 * Soft standdown nouns (`grant`, `report`) stand down unless the sentence
 * explicitly targets `this program` ("to/on/in/for this program").
 */
const EDIT_SOFT_STANDDOWN_RE = /\b(grant|report)\b/i;
const EXPLICIT_THIS_PROGRAM_TARGET_RE = /\b(?:to|on|in|for)\s+this\s+program\b/i;

/** An interrogative is a question about tools, not a command to add one. */
const QUESTION_RE =
  /^(should|could|can|do|does|would|will|is|are|what|why|how|when|which)\b|\?\s*$/i;

/**
 * True when the message COMMANDS adding a tool to the program surface.
 *
 * The `program` noun is the boundary with program_intake: only the deictic
 * forms ("this / that / the / our / its program") point at an EXISTING
 * program's surface. Any other use of the noun in an add / set-up sentence is
 * a create (or a portfolio ask) and falls through to program_intake, which is
 * also why this skill registers BEFORE it: intake's create-descriptor regex is
 * greedy enough to claim "add volunteer shifts to this program" if it ran
 * first, and that sentence is an edit, not a create.
 */
export function matchesSurfaceEditIntent(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (QUESTION_RE.test(lower)) return false;
  if (EDIT_HARD_STANDDOWN_RE.test(lower)) return false;
  if (EDIT_SOFT_STANDDOWN_RE.test(lower) && !EXPLICIT_THIS_PROGRAM_TARGET_RE.test(lower)) {
    return false;
  }
  if (
    /\bprograms?\b/.test(lower) &&
    !/\b(this|that|the|our|its)\s+program\b/.test(lower) &&
    !EXPLICIT_THIS_PROGRAM_TARGET_RE.test(lower)
  ) {
    return false;
  }
  if (!EDIT_VERB_RE.test(lower)) return false;
  return GENERIC_TOOL_RE.test(lower) || MODULE_HINTS.some(([re]) => re.test(lower));
}

// ─── Extraction ───────────────────────────────────────────────────────────────

/** What the extractor could ground. A null type asks; nothing is invented. */
export interface SurfaceModuleCandidate {
  type: SurfaceEditModuleType | null;
  /** Grounded title, else the type's default. */
  title: string;
}

function titleCase(raw: string): string {
  return raw
    .trim()
    .slice(0, TITLE_MAX)
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** A quoted phrase, or the object of "for X" / "to track X" / "of X". */
function extractTitle(text: string): string | null {
  const quoted = text.match(/["“”']([^"“”']{3,60})["“”']/);
  if (quoted) return titleCase(quoted[1]);
  const object = text.match(
    /\b(?:for|to track|tracking|of)\s+([a-z][a-z\s-]{2,50}?)(?:[,.;!?]|$| to | by | so | and | on | at | in )/i,
  );
  if (object) {
    const raw = object[1].trim();
    if (raw.length >= 3 && !/^(the|a|an|this|that|it|them|us|me)$/i.test(raw)) {
      return titleCase(raw);
    }
  }
  return null;
}

/** Deterministic extraction of all matched closed-set module types in the command. */
export function extractSurfaceModuleCandidates(text: string): SurfaceModuleCandidate[] {
  const hits: SurfaceEditModuleType[] = [];
  for (const [re, hit] of MODULE_HINTS) {
    if (re.test(text) && !hits.includes(hit)) {
      hits.push(hit);
    }
  }
  if (hits.length === 0) return [];
  const primaryTitle = extractTitle(text);
  return hits.map((type, idx) => ({
    type,
    title:
      idx === 0 && hits.length === 1 && primaryTitle
        ? primaryTitle
        : SURFACE_EDIT_DEFAULT_TITLES[type],
  }));
}

/** Deterministic extraction: closed-set type + grounded-or-default title. */
export function extractSurfaceModuleCandidate(text: string): SurfaceModuleCandidate {
  const all = extractSurfaceModuleCandidates(text);
  if (all.length === 0) return { type: null, title: '' };
  const first = all[0];
  return {
    type: first.type,
    title:
      extractTitle(text) ?? (first.type ? SURFACE_EDIT_DEFAULT_TITLES[first.type] : first.title),
  };
}

// ─── Staged-edit helpers ──────────────────────────────────────────────────────

function bounded(text: string): string {
  return text.length <= EDIT_TEXT_MAX ? text : `${text.slice(0, EDIT_TEXT_MAX - 1)}…`;
}

/** The RESULT LINE for a staged surface edit (prose rides the staged card). */
export function renderSurfaceEditLine(candidate: SurfaceModuleCandidate): string {
  const kind = candidate.type ? SURFACE_EDIT_DEFAULT_TITLES[candidate.type].toLowerCase() : 'tool';
  return bounded(
    `Staged a tool for this program: ${candidate.title} (${kind}). Nothing is added until you approve.`,
  );
}

/** The conversational prose the staged card carries above the approve button. */
export function renderSurfaceEditProse(candidate: SurfaceModuleCandidate): string {
  return bounded(
    `I can add ${candidate.title} to this program's home. Approve it and start logging, or reject and nothing changes.`,
  );
}

/** The ask when no closed-set tool kind could be grounded. */
export const SURFACE_EDIT_KIND_ASK =
  'Happy to add a tool to this program. Which kind: an inventory, volunteer shifts, field sites, headline numbers, or quick links? For example: "Add an inventory for school supply kits."';

/** The ask when the turn carries no open-program context to stage against. */
export const SURFACE_EDIT_PROGRAM_ASK =
  "Tool changes live on a program's own page. Open the program you mean and ask me there, so the change lands on the right one.";
