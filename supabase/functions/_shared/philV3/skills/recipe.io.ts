/**
 * Phil recipe skill typed io + pure helpers (Edge / Deno runtime).
 *
 * A RECIPE is a skill expressed as pure data: no code, no new pipeline. Every
 * recipe runs through the SAME route -> gather -> draft -> verify -> deliver
 * spine as a hand-written skill, so a recipe can never bypass the evidence gate
 * or the approval classes. Built-in wave skills (thank-you letter, appeal
 * letter, impact story, grant report, board agenda) are static recipes in
 * `recipeCatalog.ts`; org-built skills are recipes stored in
 * `phil_org_skills` and parsed HERE with the same strict validator, so a
 * malformed or oversized stored recipe is rejected, never half-run.
 *
 * The output contract separates two surfaces:
 *   - `body`: the document's non-factual prose (greeting, structure, courtesy
 *     language). It may carry the literal token `[IMPACT]` on its own line
 *     marking where evidence belongs. The body must NOT assert org facts.
 *   - `impact`: the org-fact sentences, EACH carrying an inline `[kind:ref]`
 *     marker citing a source-pack row. Cite-or-strip runs on `impact` only:
 *     an unbacked impact sentence is dropped (and counted, so the turn can
 *     say "I removed N sentences I could not back with your data"), while the
 *     courtesy prose survives. This is what makes a letter-shaped skill both
 *     useful and honest.
 *
 * Pure module: no I/O, no provider, no DB, no `any`, no em dashes. Reuses the
 * grantDraft.io source types + sentence/citation helpers verbatim.
 */

import { isPhilV3Citation, type PhilV3Citation, type PhilV3CitationKind } from '../citation.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { fenceUntrusted, ORG_AUTHORED_SUBORDINATION, PROVENANCE_DIRECTIVE } from '../provenance.ts';
import {
  boundSnippet,
  citationKey,
  markerToKey,
  splitSentences,
  stripEmDash,
  type ChunkSource,
  type LedgerSource,
  type OutcomeSource,
  type ProgramSource,
} from './grantDraft.io.ts';
import { isLetterShapedRecipe } from './draftHygiene.ts';
import { foldForKeyword } from './keywordFold.ts';
import { RECIPE_GLOBAL_STAND_DOWN, RESERVED_SLUG_VOCABULARY } from './recipeVocabulary.ts';
import type { SkillContract, SkillSource, SkillTier } from './types.ts';

export { RECIPE_GLOBAL_STAND_DOWN, RESERVED_SLUG_VOCABULARY };
import { isSkillWorkspace, leadingSlashToken, type SkillWorkspace } from './workspace.ts';

// ─── The recipe shape (pure data; the stored / catalogued contract) ─────────

/** Source classes a recipe may ground in. Closed list; maps 1:1 to citation kinds. */
export type RecipeSourceKind = 'ledger' | 'programs' | 'outcomes' | 'chunks';

/** Where a recipe came from. Org recipes get an `org_` registry-name prefix. */
export type RecipeOrigin = 'built_in' | 'org';

/**
 * A skill expressed as data. Everything the registry, the validator, the
 * Settings pipeline view, and the eval harness need is on this shape; the ONLY
 * runtime is the shared `createRecipeSkill` factory.
 */
export interface PhilSkillRecipe {
  /** The `/slug` composer id. Lowercase kebab-case, 2..40 chars. */
  slug: string;
  /** Human label ("Thank-you letter"). */
  title: string;
  /** One-line goal shown in the slash menu and Settings. */
  description: string;
  /**
   * The workspace this skill files under, driving the composer menu's grouping,
   * ordering, and accent colour. Required on EVERY recipe, built-in or
   * org-built, which is what makes a skill a nonprofit creates through
   * `/skill-builder` show up in the right group with the right colour without
   * anyone maintaining a lookup table beside the menu.
   */
  workspace: SkillWorkspace;
  version: string;
  tier: SkillTier;
  /** Drafting verbs for the keyword route ("write", "draft"). */
  intentVerbs: string[];
  /** SPECIFIC context phrases that must co-occur with a verb ("thank you letter"). */
  intentContexts: string[];
  /** Negative guard: stand down when one of these appears (a dedicated skill owns it). */
  standDownWhen: string[];
  /** Source classes this recipe may read. Non-empty. */
  sources: RecipeSourceKind[];
  /** What to produce (the recipe body the prompt embeds). */
  instructions: string;
  /** Optional required section headings, in order. */
  outline: string[];
  /** Optional tone note. */
  tone: string | null;
  /** When true, abstain if the org has no citable source (report-shaped recipes). */
  requiresGrounding: boolean;
  /** Human-readable decline conditions, folded into the contract's abstainWhen. */
  declineWhen: string[];
  origin: RecipeOrigin;
}

/** Bounds the validator enforces. The single edit point. */
export const RECIPE_BOUNDS = {
  slug: /^[a-z][a-z0-9-]{1,39}$/,
  titleMax: 60,
  descriptionMax: 160,
  listMax: 12,
  listItemMax: 60,
  instructionsMax: 2400,
  outlineMax: 10,
  outlineItemMax: 80,
  toneMax: 200,
  declineMax: 8,
  declineItemMax: 160,
} as const;

const RECIPE_SOURCE_KINDS: readonly RecipeSourceKind[] = [
  'ledger',
  'programs',
  'outcomes',
  'chunks',
];

const RECIPE_TIERS: readonly SkillTier[] = ['light', 'balanced', 'strong'];

/** The one factual-claim key every recipe declares (asserted only when impact survives). */
export const RECIPE_IMPACT_CLAIM = 'recipe_impact_grounded';

/** The body token marking where surviving impact sentences are spliced. */
export const IMPACT_SPLICE_TOKEN = '[IMPACT]';

// ─── Recipe validation (shared by catalog, DB loader, and skill_builder) ────

/** Coerce to a trimmed string within a max, or null when absent / blank / oversized. */
function readBoundedString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/** Coerce to a bounded list of bounded non-empty strings ([] when not a list). */
function readBoundedList(value: unknown, maxItems: number, maxItem: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const raw of value) {
    const s = readBoundedString(raw, maxItem);
    if (s) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Parse an unknown value (a stored `phil_org_skills.recipe` jsonb, a builder
 * draft, or a catalog literal) into a valid `PhilSkillRecipe`, or null. STRICT
 * and fail-closed: any missing/oversized required field rejects the whole
 * recipe; optional fields degrade to safe defaults. Never throws.
 */
export function parsePhilSkillRecipe(raw: unknown, origin: RecipeOrigin): PhilSkillRecipe | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  const slug = readBoundedString(obj.slug, 40);
  if (!slug || !RECIPE_BOUNDS.slug.test(slug)) return null;
  // Org slugs may not carry grant-context vocabulary (their token turns would
  // be captured by the earlier-registered grant skills, never reaching them).
  if (origin === 'org' && RESERVED_SLUG_VOCABULARY.some((word) => slug.includes(word))) {
    return null;
  }
  const title = readBoundedString(obj.title, RECIPE_BOUNDS.titleMax);
  const description = readBoundedString(obj.description, RECIPE_BOUNDS.descriptionMax);
  const instructions = readBoundedString(obj.instructions, RECIPE_BOUNDS.instructionsMax);
  if (!title || !description || !instructions) return null;

  const rawSources = Array.isArray(obj.sources) ? obj.sources : [];
  const sources = RECIPE_SOURCE_KINDS.filter((kind) => rawSources.includes(kind));
  if (sources.length === 0) return null;

  // A recipe with no (or an unrecognised) workspace files under `phil` rather
  // than being rejected: an org skill whose builder could not place it is still
  // a usable skill, and a group it can always be found in beats a refusal.
  const workspace: SkillWorkspace = isSkillWorkspace(obj.workspace) ? obj.workspace : 'phil';

  const tierRaw = readBoundedString(obj.tier, 16);
  const tier: SkillTier = RECIPE_TIERS.includes(tierRaw as SkillTier)
    ? (tierRaw as SkillTier)
    : 'balanced';

  return {
    slug,
    title,
    description,
    workspace,
    version: readBoundedString(obj.version, 16) ?? '1.0.0',
    tier,
    intentVerbs: readBoundedList(obj.intentVerbs, RECIPE_BOUNDS.listMax, RECIPE_BOUNDS.listItemMax),
    intentContexts: readBoundedList(
      obj.intentContexts,
      RECIPE_BOUNDS.listMax,
      RECIPE_BOUNDS.listItemMax,
    ),
    standDownWhen: readBoundedList(
      obj.standDownWhen,
      RECIPE_BOUNDS.listMax,
      RECIPE_BOUNDS.listItemMax,
    ),
    sources,
    instructions,
    outline: readBoundedList(obj.outline, RECIPE_BOUNDS.outlineMax, RECIPE_BOUNDS.outlineItemMax),
    tone: readBoundedString(obj.tone, RECIPE_BOUNDS.toneMax),
    requiresGrounding: obj.requiresGrounding === true,
    declineWhen: readBoundedList(
      obj.declineWhen,
      RECIPE_BOUNDS.declineMax,
      RECIPE_BOUNDS.declineItemMax,
    ),
    origin,
  };
}

// ─── Contract derivation (the recipe IS the contract) ───────────────────────

/** Registry name for a recipe: slug with `_`; org recipes prefixed `org_`. */
export function recipeSkillName(recipe: PhilSkillRecipe): string {
  const base = recipe.slug.replace(/-/g, '_');
  return recipe.origin === 'org' ? `org_${base}` : base;
}

/** Map a recipe source class to the table it reads + the citation kind it may emit. */
const SOURCE_TABLES: Record<RecipeSourceKind, { tables: string[]; kind: PhilV3CitationKind }> = {
  ledger: {
    tables: ['nonprofit_mission', 'nonprofit_pillars', 'nonprofit_aspirations'],
    kind: 'ledger',
  },
  programs: { tables: ['nonprofit_programs'], kind: 'program' },
  outcomes: { tables: ['nonprofit_program_outcomes'], kind: 'outcome' },
  chunks: { tables: ['phil_knowledge_chunks'], kind: 'chunk' },
};

/**
 * Derive the declarative `SkillContract` from a recipe. Every recipe is
 * `read_only` with zero side effects in this wave: a recipe cannot write, by
 * construction (the factory has no write path to give it).
 */
export function recipeContract(recipe: PhilSkillRecipe): SkillContract {
  const sources: SkillSource[] = recipe.sources.flatMap((kind) =>
    SOURCE_TABLES[kind].tables.map((table) => ({ table, access: 'read' as const })),
  );
  const abstainWhen = [...recipe.declineWhen];
  if (recipe.requiresGrounding) {
    abstainWhen.push('the org has no citable source to ground this document');
  }
  abstainWhen.push('a grant / funding-opportunity phrasing routes to its own skill');
  return {
    name: recipeSkillName(recipe),
    version: recipe.version,
    tier: recipe.tier,
    label: recipe.title,
    // The recipe's one-line description IS its menu goal; `description` and
    // `goal` are the same concept under two names on the two shapes.
    goal: recipe.description,
    workspace: recipe.workspace,
    // The recipe's slug IS its composer token, so `registry.route()` honours it
    // through exactly the same path as a hand-written skill. This replaced the
    // per-recipe token check that used to live in `matchesRecipeIntent`.
    slash: recipe.slug,
    inputs: `free-form request following /${recipe.slug}`,
    sources,
    outputs: recipe.description,
    factualClaims: [RECIPE_IMPACT_CLAIM],
    allowedCitationKinds: recipe.sources.map((kind) => SOURCE_TABLES[kind].kind),
    approvalClass: 'read_only',
    sideEffects: [],
    abstainWhen,
  };
}

// ─── Routing predicate (slash token first, then conservative keywords) ──────

/**
 * Re-exported so existing importers of this module keep working. The helper
 * MOVED to `workspace.ts` on 2026-08-16 because the registry needs it too:
 * recipes stopped being the only thing a `/token` can route to.
 */
export { leadingSlashToken };

/**
 * Re-exported so existing importers of this module keep working. The helper itself
 * lives in `keywordFold.ts` because more than one predicate needs it.
 */
export { foldForKeyword };

/**
 * The recipe routing predicate. A leading `/slug` token routes DETERMINISTICALLY:
 * exactly this recipe's slug matches, any other token stands down (it belongs to
 * another skill). Without a token, the keyword route requires a drafting verb
 * AND one of the recipe's SPECIFIC multiword context phrases, and stands down on
 * the guard vocabulary, so a recipe never steals a grant / campaign / general
 * turn. Comparison is hyphenation-insensitive on both sides. Pure; never throws.
 */
export function matchesRecipeIntent(recipe: PhilSkillRecipe, text: string): boolean {
  const token = leadingSlashToken(text);
  if (token !== null) return token === recipe.slug;
  const folded = foldForKeyword(text);
  const guard = [...RECIPE_GLOBAL_STAND_DOWN, ...recipe.standDownWhen];
  if (guard.some((kw) => folded.includes(foldForKeyword(kw)))) return false;
  if (!recipe.intentVerbs.some((kw) => folded.includes(foldForKeyword(kw)))) return false;
  return recipe.intentContexts.some((kw) => folded.includes(foldForKeyword(kw)));
}

/** The user's request with a leading `/slug` token removed (the prompt payload). */
export function stripLeadingSlashToken(text: string): string {
  return text.replace(/^\s*\/[a-z0-9-]+\s*/i, '').trim();
}

// Letter-shape classification lives in draftHygiene.ts (structurally typed so
// there is no import cycle); re-exported here beside the recipe helpers it serves.
export { isLetterShapedRecipe };

// ─── Grounding pack (the gather step) ────────────────────────────────────────

/** The bounded, id-tagged source pack a recipe drafts from (no framing row). */
export interface RecipeGroundingPack {
  ledger: LedgerSource[];
  programs: ProgramSource[];
  outcomes: OutcomeSource[];
  chunks: ChunkSource[];
}

/** The injectable DB seam. Read-only by construction: no write method exists. */
export interface RecipeGroundingPort {
  /** Read the bounded pack, restricted to the recipe's declared source classes. */
  loadPack(nonprofitId: string, sources: RecipeSourceKind[]): Promise<RecipeGroundingPack>;
  /** Confirm a citation resolves to a live in-pack row. False on doubt; never throws. */
  resolveCitation(citation: PhilV3Citation): Promise<boolean>;
  /**
   * OPTIONAL org-identity read (the display name) used ONLY by the delivery
   * hygiene pass to fill sender/org placeholders and complete a letter's
   * sign-off. It is identity framing, never a citable fact, and a port without
   * it (the test fakes) degrades to the annotate-and-flag path. Empty-safe and
   * fail-closed: on any read problem it resolves `{ orgName: null }`.
   */
  loadOrgIdentity?(nonprofitId: string): Promise<{ orgName: string | null }>;
}

/** True when the pack holds at least one citable source. */
export function packHasCitableSource(pack: RecipeGroundingPack): boolean {
  return (
    pack.ledger.length > 0 ||
    pack.programs.length > 0 ||
    pack.outcomes.length > 0 ||
    pack.chunks.length > 0
  );
}

/** One indexed pack entry: the citation plus the snippet that backs it. */
export interface RecipePackEntry {
  citation: PhilV3Citation;
  snippet: string;
}

/** Index the pack's citable sources by stable key (matching `citationKey`). */
export function indexRecipePack(pack: RecipeGroundingPack): Map<string, RecipePackEntry> {
  const index = new Map<string, RecipePackEntry>();
  for (const l of pack.ledger)
    index.set(citationKey(l.citation), { citation: l.citation, snippet: l.snippet });
  for (const p of pack.programs)
    index.set(citationKey(p.citation), { citation: p.citation, snippet: p.snippet });
  for (const o of pack.outcomes)
    index.set(citationKey(o.citation), { citation: o.citation, snippet: o.snippet });
  for (const c of pack.chunks)
    index.set(citationKey(c.citation), { citation: c.citation, snippet: c.snippet });
  return index;
}

/** Serialize the pack as the compact, id-tagged list the model may cite from. */
export function serializeRecipePack(pack: RecipeGroundingPack): string {
  const lines: string[] = [];
  for (const l of pack.ledger)
    lines.push(`[ledger:${l.citation.table}:${l.citation.rowId}] ${l.snippet}`);
  for (const p of pack.programs) lines.push(`[program:${p.programId}] ${p.name}. ${p.snippet}`);
  for (const o of pack.outcomes) lines.push(`[outcome:${o.outcomeId}] ${o.snippet}`);
  for (const c of pack.chunks) lines.push(`[chunk:${c.chunkId}] ${c.snippet}`);
  return lines.join('\n');
}

// ─── Prompt (the draft step) ─────────────────────────────────────────────────

/**
 * Build the system + user prompt. The recipe's instructions/outline/tone shape
 * the document; the two-surface rule keeps facts honest: org facts go ONLY in
 * `impact`, each sentence cited `[kind:ref]` exactly as the pack lists it, and
 * the body may carry the `[IMPACT]` token where that evidence belongs. Pure.
 */
export function buildRecipePrompt(args: {
  recipe: PhilSkillRecipe;
  request: string;
  pack: RecipeGroundingPack;
}): { system: string; user: string } {
  const { recipe, pack } = args;
  // A letter's outline is narrative FLOW, not printable headings: rendering it
  // verbatim is how a prod appeal letter opened with a bare "Hook" line. A
  // report / agenda outline stays a real section list.
  const outline =
    recipe.outline.length > 0
      ? isLetterShapedRecipe(recipe)
        ? `\nMove through these beats, in order: ${recipe.outline.join('; ')}. ` +
          'They describe the flow only; never print them as headings or labels.'
        : `\nRequired sections, in order: ${recipe.outline.join('; ')}.`
      : '';
  const tone = recipe.tone ? `\nTone: ${recipe.tone}.` : '';
  // Letters must arrive ready to send: no bracketed fill-in slots, and a real
  // closing line. The hygiene pass enforces this after the fact; stating it
  // here is what makes the enforced draft and the requested draft the same.
  const letterRules = isLetterShapedRecipe(recipe)
    ? 'This is a letter: end it with a real closing sign-off line. Never leave a bracketed ' +
      'placeholder (like a name or link slot) in the text; write it ready to send. '
    : '';
  // ORG-AUTHORED TEXT IN A SYSTEM PROMPT. `recipe.title`, `recipe.instructions`,
  // `outline` and `tone` come from a stored `phil_org_skills.recipe` jsonb row. They are
  // spliced into the SYSTEM prompt, which is the highest-authority position in the whole
  // turn, and until now they carried no subordination header at all, unlike the
  // grant-writing playbook three files away (`grantPlaybook.io.ts`), which has always
  // wrapped its body. Whoever could write a recipe row could therefore edit Phil's
  // system prompt directly.
  //
  // A recipe is NOT fenced as untrusted data: it is supposed to instruct, and fencing it
  // would break the feature. It is subordinated instead, which is the same call the
  // playbook makes. `ORG_AUTHORED_SUBORDINATION` sits AFTER the recipe text and BEFORE
  // the citation rules, so the rules it must not override are the ones that follow it.
  //
  // Honest scope: ordering and framing make escalation harder to phrase, not impossible.
  // What actually bounds a malicious recipe is that `recipeContract` derives every recipe
  // as `read_only` with zero side effects, so a recipe cannot write no matter what its
  // prose says.
  const system =
    `You produce this document for a nonprofit: ${recipe.title}. ${recipe.instructions}${outline}${tone}\n` +
    `${ORG_AUTHORED_SUBORDINATION}\n` +
    `${letterRules}` +
    'Reply as JSON {"title": string, "body": string, "impact": string, "citations": [...]}. ' +
    'RULES: "body" is the document prose and must NOT state facts about this organization ' +
    '(no metrics, no program claims, no history). Where evidence about the organization ' +
    'belongs, put exactly one [IMPACT] token on its own line inside body. "impact" holds the ' +
    'factual sentences about this organization, and EVERY impact sentence must end with the ' +
    'id of the SOURCE PACK entry that backs it, in square brackets, exactly as the pack lists ' +
    'it (for example [program:abc] or [ledger:nonprofit_mission:xyz]). Do not invent sources, ' +
    'ids, dollar amounts, or metrics; if the pack does not support a fact, leave it out. ' +
    'The "citations" value must be an array of exact source key strings only, with no labels ' +
    'or descriptions. Each citation you use must appear there. Use commas or periods, not dashes.' +
    `\n${PROVENANCE_DIRECTIVE}`;
  const sourcePack = serializeRecipePack(pack);
  // REQUEST is the operator's own turn and stays outside the fence. The pack is
  // retrieved rows, which may carry ingested third-party text, so it is fenced.
  const fencedPack = fenceUntrusted('SOURCE PACK', sourcePack);
  const user =
    `REQUEST: ${boundSnippet(args.request.length > 0 ? args.request : recipe.title)}\n\n` +
    `SOURCE PACK (the only citable facts):\n${fencedPack.length > 0 ? fencedPack : '(empty)'}` +
    '\n\nTASK: Produce the document now.';
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

// ─── Parse the model reply ───────────────────────────────────────────────────

/** The model's reply, parsed. Malformed input degrades to empty fields. */
export interface ParsedRecipeReply {
  title: string;
  body: string;
  impact: string;
  citationKeys: Set<string>;
}

/** Reduce one declared citation entry to its stable key. Pure. */
function declaredCitationKey(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
    return markerToKey(inner);
  }
  if (!isPhilV3Citation(raw)) return null;
  return citationKey(raw);
}

/**
 * Parse the provider's text into `{ title, body, impact, citationKeys }`. A
 * non-JSON or malformed reply yields empty fields with an EMPTY key set, so
 * every impact sentence is then treated as uncited and stripped. Pure; never
 * throws.
 */
export function parseRecipeReply(text: string): ParsedRecipeReply {
  const empty: ParsedRecipeReply = {
    title: '',
    body: '',
    impact: '',
    citationKeys: new Set<string>(),
  };
  const trimmed = text.trim();
  if (trimmed.length === 0) return empty;
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return empty;
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return empty;
    const obj = parsed as Record<string, unknown>;
    const citationKeys = new Set<string>();
    for (const raw of Array.isArray(obj.citations) ? obj.citations : []) {
      const key = declaredCitationKey(raw);
      if (key) citationKeys.add(key);
    }
    return {
      title: typeof obj.title === 'string' ? obj.title.trim() : '',
      body: typeof obj.body === 'string' ? obj.body.trim() : '',
      impact: typeof obj.impact === 'string' ? obj.impact.trim() : '',
      citationKeys,
    };
  } catch {
    return empty;
  }
}

// ─── Impact cite-or-strip + document assembly (the verify + deliver steps) ──

/** The verified impact surface: surviving sentences, their citations, and the drop count. */
export interface CitedImpact {
  sentences: string[];
  citations: PhilV3Citation[];
  /** Impact sentences DROPPED as uncited / unresolvable (the honesty counter). */
  strippedCount: number;
}

/**
 * Normalize marker placement so a citation written AFTER the sentence's
 * closing punctuation ("...a week. [program:p1]") re-attaches to its sentence
 * BEFORE splitting ("...a week [program:p1]."). Both placements are natural
 * model outputs; without this the split severs the marker into its own
 * fragment and the cited sentence would be stripped as uncited. Pure.
 */
function attachTrailingMarkers(text: string): string {
  return text.replace(/([.!?])\s*(\[[a-z]+:[^\]]+\])/gi, ' $2$1');
}

/**
 * Cite-or-strip over the impact surface ONLY. Keeps a sentence when its inline
 * `[kind:ref]` marker was declared, resolves to an in-pack entry, AND passes
 * the injected resolver; drops (and counts) every other impact sentence. The
 * body prose is not touched here: it declared no facts. Never throws.
 */
export async function buildCitedImpact(args: {
  rawImpact: string;
  declaredKeys: Set<string>;
  packIndex: Map<string, RecipePackEntry>;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<CitedImpact> {
  const sentences = splitSentences(attachTrailingMarkers(stripEmDash(args.rawImpact)));
  const kept: string[] = [];
  const surviving = new Map<string, PhilV3Citation>();
  let strippedCount = 0;
  for (const sentence of sentences) {
    const marker = sentence.match(/\[[a-z]+:[^\]]+\]/i);
    const resolvedKey = marker ? markerToKey(marker[0].slice(1, -1)) : null;
    const found = resolvedKey ? args.packIndex.get(resolvedKey) : undefined;
    const declared = resolvedKey !== null && args.declaredKeys.has(resolvedKey);
    const live = found && declared ? await args.resolveCitation(found.citation) : false;
    if (found && declared && live) {
      surviving.set(resolvedKey as string, found.citation);
      kept.push(sentence.replace(/\s*\[[a-z]+:[^\]]+\]/gi, '').trim());
    } else {
      strippedCount += 1;
    }
  }
  return { sentences: kept, citations: [...surviving.values()], strippedCount };
}

/**
 * Assemble the delivered document: splice surviving impact sentences at the
 * body's `[IMPACT]` token (or append them as a closing paragraph when the token
 * is absent), and remove the token cleanly when nothing survived. Pure.
 */
export function assembleRecipeDocument(args: { body: string; impact: string[] }): string {
  const body = stripEmDash(args.body).trim();
  const impactParagraph = args.impact.join(' ').trim();
  if (body.includes(IMPACT_SPLICE_TOKEN)) {
    const first = body.indexOf(IMPACT_SPLICE_TOKEN);
    const before = body.slice(0, first);
    const after = body
      .slice(first + IMPACT_SPLICE_TOKEN.length)
      .split(IMPACT_SPLICE_TOKEN)
      .join('');
    const spliced = `${before}${impactParagraph}${after}`.replace(/\n{3,}/g, '\n\n');
    return spliced.trim();
  }
  if (impactParagraph.length === 0) return body;
  return `${body}\n\n${impactParagraph}`.trim();
}

// ─── Deterministic fallback (provider error is NOT an abstain) ───────────────

/**
 * A deterministic reply grounded only in the recipe's outline plus in-pack
 * citable snippets, returned in the SAME JSON shape the provider would produce,
 * so the skill parses it through the identical path and the impact sentences
 * survive cite-or-strip on their own real citations. Pure.
 */
export function deterministicRecipeReply(
  recipe: PhilSkillRecipe,
  pack: RecipeGroundingPack,
): string {
  const impactSentences: string[] = [];
  const citations: PhilV3Citation[] = [];
  const entries = [...indexRecipePack(pack).values()].slice(0, 3);
  for (const entry of entries) {
    const key = citationKey(entry.citation);
    impactSentences.push(`${boundSnippet(entry.snippet)} [${key}]`);
    citations.push(entry.citation);
  }
  // A LETTER fallback never renders outline headings as literal lines (that is
  // the "Hook" leak): it degrades to a minimal letter scaffold with a real
  // sign-off. Report / agenda fallbacks keep their genuine section headings.
  const scaffold = isLetterShapedRecipe(recipe)
    ? 'Dear friend,\n'
    : recipe.outline.length > 0
      ? recipe.outline.map((heading) => `${heading}:\n`).join('\n')
      : 'Draft:\n';
  const closing = isLetterShapedRecipe(recipe) ? '\n\nWith gratitude.' : '';
  const body =
    `${scaffold}\n${IMPACT_SPLICE_TOKEN}\n\n` +
    `I could not reach the drafting model, so this is a structural starting point from your data.${closing}`;
  return JSON.stringify({
    title: recipe.title,
    body,
    impact: impactSentences.join(' '),
    citations,
  });
}
