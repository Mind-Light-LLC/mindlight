/**
 * Phil campaign_draft skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The READ-ONLY campaign-drafting skill's type surface and side-effect-free
 * helpers. Per the `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`. It declares:
 *   - the draft input `CampaignDraftInput` (`{ campaignId, style? }`),
 *   - the campaign framing fields `CampaignFraming` (the campaign row's own
 *     NON-citable inputs the model shapes tone + scope from),
 *   - the bounded, id-tagged source pack `CampaignDraftSourcePack` (the campaign
 *     framing plus the SAME ledger / program / outcome / chunk citable sources
 *     grant_draft carries, each entry tagged with its resolvable `PhilCitation`),
 *   - the `CampaignDraftPort` interface (the injectable seam: `loadSourcePack`,
 *     `resolveCitation`; NO `writeDraft`, deliberately, because this is read-only
 *     and a write would need a method that does not exist here),
 *   - the source-pack caps (the single edit point),
 *   - `matchesCampaignDraftIntent(text)` (the routing predicate: a closed
 *     keyword list plus a negative guard that stands down on grant / nofo / rfp /
 *     funding words, mirroring `matchesBuildCardIntent` + `matchesGrantDraftIntent`),
 *   - `buildCampaignPrompt(args)` (the system + user prompt that instructs strict
 *     cite-from-pack JSON, mirroring `buildSectionPrompt`),
 *   - `parseCampaignReply(text)` (extract `{ title, narrative, ask, ctas[],
 *     citationKeys }` from JSON or degrade safely, mirroring `parseSectionReply`),
 *   - `buildCitedNarrative` (the pure sentence-level cite-or-strip that keeps only
 *     narrative sentences whose `[kind:ref]` marker resolves to a live in-pack
 *     citation, mirroring `assist.io.ts:stripUncitedSentences`),
 *   - `buildCampaignCard(args)` (the pure assembly of the `CardProposal` the skill
 *     hands to `buildCards`, with the narrative in `summary` so the factual gate
 *     keys off it), and
 *   - `deterministicCampaignDraft(pack)` (the structural draft grounded only in
 *     the campaign framing plus in-pack citable snippets, used when no provider is
 *     present or it errors, mirroring `deterministicFormProposal` + `deterministicReply`).
 *
 * It REUSES `LedgerSource` / `ProgramSource` / `OutcomeSource` / `ChunkSource` and
 * `splitSentences` / `stripEmDash` / `markerToKey` / `citationKey` / `boundSnippet`
 * from `grantDraft.io.ts`, and `CARD_CAPS` + the field-bounding from `cards.io.ts`,
 * via sibling modules. The provider-calling step stays in `campaignDraft.ts`;
 * everything here is side-effect-free (no provider, no DB).
 *
 * Consumes the spine only via sibling modules. No cross-runtime import. No `any`.
 * No em dashes.
 */

import { isPhilV3Citation, type PhilV3Citation } from '../citation.ts';
import type { PhilV3Block } from '../envelope.ts';
import { formatVoiceDirective, type OrgVoice } from './orgVoice.io.ts';
import { CARD_CAPS } from '../cards.io.ts';
import {
  buildDraftCardProposal,
  buildDraftDocumentBlocks,
  type DraftDoor,
} from './draftSurface.io.ts';
import type { CardProposal } from '../cardBuilder.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import {
  boundSnippet,
  citationKey,
  joinSentenceSegments,
  markerToKey,
  type SentenceSegment,
  splitSentenceSegments,
  stripEmDash,
  type ChunkSource,
  type LedgerSource,
  type OutcomeSource,
  type ProgramSource,
} from './grantDraft.io.ts';

// ─── Source-pack caps (the single edit point) ───────────────────────────────

/** Per-source-class caps keep the prompt token assembly bounded (mirrors SOURCE_PACK_CAPS). */
export const CAMPAIGN_DRAFT_CAPS = {
  /** Top K programs by recency. */
  programs: 8,
  /** Top K outcomes by recency. */
  outcomes: 12,
  /** Top K knowledge chunks (recency / chunk order; no query embedding here). */
  chunks: 12,
  /** Snippet truncation length for any source content the prompt serializes. */
  snippetMax: 480,
} as const;

// ─── Input ──────────────────────────────────────────────────────────────────

/**
 * The skill input. `style` is an optional free-form tone hint (the user's voice
 * preference); when omitted the skill drafts in a neutral, grounded register.
 */
export interface CampaignDraftInput {
  campaignId: string;
  style?: string;
}

// ─── Source pack (id-tagged, resolvable; the grounding) ─────────────────────

/**
 * The campaign row's own framing fields. NON-citable context the model uses to
 * shape tone and scope (the user's own campaign inputs, mirroring how assist
 * treats org identity as non-citable framing). A factual claim about the org's
 * work / impact in the narrative must still cite a ledger / program / outcome /
 * chunk source from the pack.
 */
export interface CampaignFraming {
  campaignId: string;
  name: string;
  description: string | null;
  goal: number | null;
  raised: number | null;
  impactStatement: string | null;
  targetAudience: string | null;
  campaignType: string | null;
  status: string | null;
}

/**
 * The bounded, structured source pack the model drafts from. The campaign framing
 * is non-citable; every other entry carries the typed `PhilCitation` that
 * addresses its live row, so the model can only cite ids that exist in the pack
 * and `resolveCitation` is an in-pack membership check (no second DB round trip).
 */
export interface CampaignDraftSourcePack {
  campaign: CampaignFraming;
  ledger: LedgerSource[];
  programs: ProgramSource[];
  outcomes: OutcomeSource[];
  chunks: ChunkSource[];
  /**
   * The org's established writing voice, when it has one on file.
   *
   * OPTIONAL on purpose: a port need not supply it (the skill test fakes do
   * not), and an org with no `nonprofit_voice_profile` row composes exactly as
   * before. Deliberately NOT one of the citable source arrays above: voice
   * governs how the narrative reads, never what it may claim, so it can never
   * satisfy the citation gate.
   */
  voice?: OrgVoice | null;
}

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject
 * a fake (no live DB), and the entrypoint injects the real service-role port.
 * There is NO `writeDraft` method: this skill is read-only by construction, so a
 * write is impossible (it would need a method that does not exist here). That is a
 * TYPE invariant, mirroring how `grantDraft.io.ts` omits the status columns.
 */
export interface CampaignDraftPort {
  /** Read the bounded, id-tagged source pack for this org + campaign. */
  loadSourcePack(nonprofitId: string, campaignId: string): Promise<CampaignDraftSourcePack>;
  /** Confirm a citation resolves to a live row in the loaded pack. False on doubt; never throws. */
  resolveCitation(citation: PhilV3Citation): Promise<boolean>;
  // NO writeDraft: read-only by construction (a write would need a method that does not exist here).
}

// ─── The parsed model reply (the campaign draft shape) ──────────────────────

/**
 * The model's reply, parsed: the campaign title, the narrative (the factual prose
 * grounded in the pack), the funding ask, the calls to action, and the set of
 * model-declared citation keys the cite-or-strip loop will honor.
 */
export interface ParsedCampaignReply {
  title: string;
  narrative: string;
  ask: string;
  ctas: string[];
  /** The citation keys the model claims back its factual narrative sentences. */
  citationKeys: Set<string>;
}

// ─── Intent predicate: campaignDraftIntent.io.ts (re-exported for callers and tests) ───

export { lastAssistantTurnText, matchesCampaignDraftIntent } from './campaignDraftIntent.io.ts';

/** True when the pack has at least one citable ledger / program / outcome / chunk source. */
export function hasCitableSource(pack: CampaignDraftSourcePack): boolean {
  return (
    pack.ledger.length > 0 ||
    pack.programs.length > 0 ||
    pack.outcomes.length > 0 ||
    pack.chunks.length > 0
  );
}

/** One indexed pack entry: the citation plus the snippet that backs it. */
export interface CampaignPackEntry {
  citation: PhilV3Citation;
  snippet: string;
}

/** Index the pack's citable sources by stable key (matching `citationKey`). */
export function indexCampaignCitations(
  pack: CampaignDraftSourcePack,
): Map<string, CampaignPackEntry> {
  const index = new Map<string, CampaignPackEntry>();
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

/**
 * The non-citable campaign framing lines (name, type, goal, audience, the user's
 * own impact statement). These shape tone + scope only; they are NOT a basis for
 * an org-impact claim and carry no citation handle.
 */
function buildFramingLines(framing: CampaignFraming): string[] {
  const lines: string[] = [];
  const name = framing.name.trim();
  lines.push(`Campaign: ${name.length > 0 ? name : 'Untitled campaign'}.`);
  if (framing.campaignType && framing.campaignType.trim().length > 0) {
    lines.push(`Type: ${framing.campaignType.trim()}.`);
  }
  if (framing.goal !== null && Number.isFinite(framing.goal)) {
    lines.push(`Fundraising goal: ${framing.goal}.`);
  }
  if (framing.targetAudience && framing.targetAudience.trim().length > 0) {
    lines.push(`Audience: ${boundSnippet(framing.targetAudience)}.`);
  }
  if (framing.description && framing.description.trim().length > 0) {
    lines.push(`User description: ${boundSnippet(framing.description)}`);
  }
  if (framing.impactStatement && framing.impactStatement.trim().length > 0) {
    lines.push(`User impact note: ${boundSnippet(framing.impactStatement)}`);
  }
  return lines;
}

/**
 * Serialize the bounded source pack as a compact, id-tagged list the model can
 * cite from. The non-citable framing comes first; the model is told it may ONLY
 * cite ids that appear in the SOURCE PACK section, which is exactly what the
 * cite-or-strip step then verifies. Snippets are bounded upstream by the port.
 */
export function serializeCampaignPack(pack: CampaignDraftSourcePack): string {
  const lines: string[] = [];
  for (const l of pack.ledger)
    lines.push(`[ledger:${l.citation.table}:${l.citation.rowId}] ${l.snippet}`);
  for (const p of pack.programs) lines.push(`[program:${p.programId}] ${p.name}. ${p.snippet}`);
  for (const o of pack.outcomes) lines.push(`[outcome:${o.outcomeId}] ${o.snippet}`);
  for (const c of pack.chunks) lines.push(`[chunk:${c.chunkId}] ${c.snippet}`);
  return lines.join('\n');
}

// ─── Pure helpers (prompt) ──────────────────────────────────────────────────

/**
 * Build the system + user prompt. Instructs the model to draft a title,
 * narrative, ask, and CTAs, to state ONLY org facts a pack source supports, to
 * cite each factual narrative sentence inline with `[kind:ref]` exactly as the
 * pack lists it, and to forbid em dashes. Mirrors `buildSectionPrompt`. Pure.
 */
export function buildCampaignPrompt(args: {
  pack: CampaignDraftSourcePack;
  style?: string;
  /** The org's established writing voice, when it has one on file. */
  voice?: OrgVoice | null;
}): {
  system: string;
  user: string;
} {
  const system =
    'You draft a fundraising campaign for a nonprofit. Draft a short campaign title, a ' +
    'persuasive narrative, a clear funding ask, and two or three calls to action. In the ' +
    'narrative you may state ONLY facts about this organization that a source in the provided ' +
    'SOURCE PACK supports, and after every factual narrative sentence you MUST cite the id of ' +
    'the source that backs it, in square brackets, exactly as it appears in the pack (for ' +
    'example [program:abc] or [ledger:nonprofit_mission:xyz]). Do not invent sources, ids, ' +
    'metrics, or testimonials. The campaign framing fields are the user inputs and are not a ' +
    'basis for an impact claim. Use commas or periods, not dashes. Reply as JSON ' +
    '{"title": string, "narrative": string, "ask": string, "ctas": [string], ' +
    '"citations": [{...}]} where each citation matches a pack id.';
  const framing = buildFramingLines(args.pack.campaign).join('\n');
  const sourcePack = serializeCampaignPack(args.pack);
  const styleLine =
    args.style && args.style.trim().length > 0 ? `\n\nTONE: ${boundSnippet(args.style)}` : '';
  const user =
    `CAMPAIGN FRAMING (user inputs, not citable):\n${framing}\n\n` +
    `SOURCE PACK (the only citable facts):\n${sourcePack}` +
    styleLine +
    '\n\nTASK: Draft the campaign now.';
  // The org's own voice, when it has one on file. Appended as its own paragraph
  // rather than joined into the sentence run above, because the directive is
  // multi-line (samples list one per line) and joining would collapse them.
  // It governs HOW the narrative reads, never WHAT it may claim: voice is not in
  // the source pack, so it can never satisfy the citation gate below.
  const voiceDirective = formatVoiceDirective(args.voice ?? null);
  const withVoice = voiceDirective.length > 0 ? `${system}\n\n${voiceDirective}` : system;
  return { system: composeSystemPrompt(PHIL_IDENTITY, withVoice), user };
}

// ─── Pure helpers (parse the model reply) ───────────────────────────────────

/** Reduce one declared citation entry to its stable key (matching `citationKey`). Pure. */
function declaredCitationKey(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
    return markerToKey(inner);
  }
  if (!isPhilV3Citation(raw)) return null;
  return citationKey(raw);
}

/** Coerce an unknown value into a trimmed string, defaulting to ''. */
function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Coerce an unknown value into a bounded list of non-empty strings. */
function asStringList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const raw of value) {
    const s = asString(raw);
    if (s.length > 0) out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Parse the provider's text into `{ title, narrative, ask, ctas, citationKeys }`.
 * The model is asked for JSON `{ title, narrative, ask, ctas, citations: [...] }`;
 * each declared citation is shape-checked and reduced to its stable key. A
 * non-JSON or malformed reply yields empty fields with an EMPTY key set, so every
 * narrative sentence is then treated as uncited and stripped. Pure; never throws.
 */
export function parseCampaignReply(text: string): ParsedCampaignReply {
  const empty: ParsedCampaignReply = {
    title: '',
    narrative: '',
    ask: '',
    ctas: [],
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
    const rawCitations = Array.isArray(obj.citations) ? obj.citations : [];
    for (const raw of rawCitations) {
      const key = declaredCitationKey(raw);
      if (key) citationKeys.add(key);
    }
    return {
      title: asString(obj.title),
      narrative: asString(obj.narrative),
      ask: asString(obj.ask),
      ctas: asStringList(obj.ctas, 4),
      citationKeys,
    };
  } catch {
    return empty;
  }
}

// ─── Pure helpers (sentence-level cite-or-strip) ────────────────────────────

/** The result of cite-or-strip: the surviving narrative text + the citations that backed it. */
export interface CitedNarrative {
  narrative: string;
  citations: PhilV3Citation[];
}

/**
 * Cite-or-strip over the model's narrative. Keeps a sentence ONLY when its inline
 * `[kind:ref]` marker (a) was a declared citation, (b) resolves to a live source
 * present in the pack, AND (c) passes the injected `resolveCitation` hook. Any
 * other sentence is dropped as uncited. The surviving citations are exactly those
 * that back a kept sentence (never over-counts). Mirrors `stripUncitedSentences`.
 * Never throws (the resolver is non-throwing).
 */
export async function buildCitedNarrative(args: {
  rawNarrative: string;
  declaredKeys: Set<string>;
  packIndex: Map<string, CampaignPackEntry>;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<CitedNarrative> {
  const segments = splitSentenceSegments(stripEmDash(args.rawNarrative));
  const kept: SentenceSegment[] = [];
  const surviving = new Map<string, PhilV3Citation>();
  for (const segment of segments) {
    const sentence = segment.text;
    const marker = sentence.match(/\[[a-z]+:[^\]]+\]/i);
    if (!marker) continue;
    const resolvedKey = markerToKey(marker[0].slice(1, -1));
    const found = resolvedKey ? args.packIndex.get(resolvedKey) : undefined;
    const declared = resolvedKey !== null && args.declaredKeys.has(resolvedKey);
    const live = found && declared ? await args.resolveCitation(found.citation) : false;
    if (found && declared && live) {
      surviving.set(resolvedKey as string, found.citation);
      kept.push({ text: sentence.replace(/\s*\[[a-z]+:[^\]]+\]/gi, '').trim(), gap: segment.gap });
    }
  }
  const narrative = joinSentenceSegments(kept);
  return { narrative, citations: [...surviving.values()] };
}

// ─── Pure helpers (card assembly) ───────────────────────────────────────────

/** Bound a string to a max length without an ellipsis character. Pure. */
function clamp(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * Assemble the bounded summary prose from the cited narrative, the ask, and the
 * CTAs. The narrative is the factual surface (it carries the cited org claims);
 * the ask + CTAs are the campaign's call. The whole is clamped to
 * `CARD_CAPS.summaryMax` (the field-free card carries no unbounded text). Pure.
 */
export function assembleCampaignSummary(args: {
  narrative: string;
  ask: string;
  ctas: string[];
}): string {
  const parts: string[] = [];
  if (args.narrative.trim().length > 0) parts.push(args.narrative.trim());
  if (args.ask.trim().length > 0) parts.push(`Ask: ${args.ask.trim()}`);
  if (args.ctas.length > 0) parts.push(`Calls to action: ${args.ctas.join('; ')}`);
  return clamp(parts.join(' '), CARD_CAPS.summaryMax);
}

/**
 * Assemble the `CardProposal` the skill hands to `buildCards`. The narrative +
 * ask + CTA prose goes in `summary` so `cardAssertsFactualClaim` gates it (a
 * non-empty summary asserts a factual claim and MUST cite or be dropped). The
 * surviving citations back it. `data` carries the bounded structured mirror
 * (`{ title, narrative, ask, ctas }`) so a later client save reads the fields
 * without re-parsing the prose; `data` is non-factual structure, not a separate
 * claim surface. Pure: no id is synthesized here (the card-builder does that).
 */
export const CAMPAIGN_DOCUMENT_TITLE = 'Campaign narrative';
export const CAMPAIGN_DOWNLOAD_NAME = 'campaign-narrative.md';

/**
 * The structural card summary. Non-empty ON PURPOSE: `cardAssertsFactualClaim`
 * trips on any non-empty summary of a non-plan card, so this keeps the campaign
 * card inside cite-or-strip exactly as the prose summary did, without repeating
 * a narrative the document block already carries in full.
 */
export const CAMPAIGN_CARD_SUMMARY =
  'A campaign narrative drawn from your programs and your recorded outcomes. ' +
  'The full draft is above with the ask and the calls to action, ready to read or save.';

/** Doors: where the campaign goes next, then who it goes to. */
export const CAMPAIGN_DOORS: readonly DraftDoor[] = [
  { label: 'Open Campaigns', target: 'programs:campaigns' },
  { label: 'Choose recipients', target: 'donors:segments' },
];

/**
 * The campaign's document body: the narrative at full length, then the ask, then
 * the calls to action. Markdown, because the document block renders through the
 * same sanitizer the prose block uses.
 */
export function assembleCampaignDocument(args: {
  narrative: string;
  ask: string;
  ctas: string[];
}): string {
  const parts: string[] = [];
  if (args.narrative.trim().length > 0) parts.push(args.narrative.trim());
  if (args.ask.trim().length > 0) parts.push(`**The ask.** ${args.ask.trim()}`);
  if (args.ctas.length > 0) {
    parts.push(['**Calls to action.**', ...args.ctas.map((c) => `- ${c.trim()}`)].join('\n'));
  }
  return parts.join('\n\n');
}

/**
 * Assemble the campaign's blocks: one `document` carrying the FULL narrative.
 * Before this, the narrative reached the reader through the card summary, which
 * `CARD_CAPS` bounds at 600, so a campaign narrative of any real length was cut
 * off with nothing saying so.
 */
export function buildCampaignDraftBlocks(args: {
  narrative: string;
  ask: string;
  ctas: string[];
  citations: PhilV3Citation[];
}): PhilV3Block[] {
  return buildDraftDocumentBlocks({
    title: CAMPAIGN_DOCUMENT_TITLE,
    body: assembleCampaignDocument(args),
    downloadName: CAMPAIGN_DOWNLOAD_NAME,
    citations: args.citations,
  });
}

export function buildCampaignCard(args: {
  title: string;
  narrative: string;
  ask: string;
  ctas: string[];
  citations: PhilV3Citation[];
  campaignId: string;
}): CardProposal {
  const title = clamp(
    args.title.length > 0 ? args.title : 'Fundraising campaign',
    CARD_CAPS.titleMax,
  );
  const proposal = buildDraftCardProposal({
    cardKind: 'campaign_draft',
    dataKind: 'campaign_draft',
    title,
    summary: CAMPAIGN_CARD_SUMMARY,
    body: assembleCampaignDocument(args),
    doors: CAMPAIGN_DOORS,
    citations: args.citations,
  });
  // `data` is the bounded structured mirror a later client save reads. Kept as
  // it was: non-factual structure, not a second claim surface.
  proposal.data = {
    campaignId: args.campaignId,
    title,
    narrative: clamp(args.narrative, CARD_CAPS.summaryMax),
    ask: clamp(args.ask, CARD_CAPS.summaryMax),
    ctas: args.ctas.slice(0, 4).map((c) => clamp(c, CARD_CAPS.labelMax)),
  };
  return proposal;
}

// ─── Pure helpers (deterministic fallback) ──────────────────────────────────

/**
 * A deterministic campaign draft grounded ONLY in the campaign framing plus the
 * in-pack citable snippets, used when no provider is present or it errors. Each
 * narrative sentence keeps its inline `[kind:ref]` marker AND the reply DECLARES
 * every cited source, so the SAME cite-or-strip pass keeps the sentences. That is
 * why a provider error does NOT abstain: the draft is deterministic from the pack
 * and survives the gate on its own real citations. Mirrors `deterministicReply`
 * + `deterministicFormProposal`. Returns the SAME JSON shape the provider would,
 * so the skill parses it through the identical path. Pure.
 */
export function deterministicCampaignDraft(pack: CampaignDraftSourcePack): string {
  const sentences: string[] = [];
  const citations: PhilV3Citation[] = [];
  for (const l of pack.ledger) {
    sentences.push(`${boundSnippet(l.snippet)} [ledger:${l.citation.table}:${l.citation.rowId}]`);
    citations.push(l.citation);
  }
  for (const p of pack.programs) {
    const body = boundSnippet([p.name, p.snippet].filter((s) => s.trim().length > 0).join('. '));
    sentences.push(`${body} [program:${p.programId}]`);
    citations.push(p.citation);
  }
  for (const o of pack.outcomes) {
    sentences.push(`${boundSnippet(o.snippet)} [outcome:${o.outcomeId}]`);
    citations.push(o.citation);
  }
  for (const c of pack.chunks) {
    sentences.push(`${boundSnippet(c.snippet)} [chunk:${c.chunkId}]`);
    citations.push(c.citation);
  }
  const name = pack.campaign.name.trim();
  const title = name.length > 0 ? `Support ${name}` : 'Support our work';
  const goal =
    pack.campaign.goal !== null && Number.isFinite(pack.campaign.goal)
      ? `Help us reach our goal of ${pack.campaign.goal}.`
      : 'Your gift powers this work.';
  return JSON.stringify({
    title,
    narrative: sentences.join(' '),
    ask: goal,
    ctas: ['Give today', 'Share this campaign'],
    citations,
  });
}
