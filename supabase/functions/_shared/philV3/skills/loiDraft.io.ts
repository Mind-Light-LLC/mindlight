/**
 * Phil loi_draft skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The grounded Letter of Inquiry (LOI) composer. The payoff of grant discovery:
 * from a discovered grant OR a matched foundation, a nonprofit asks Phil to
 * "generate an LOI" and gets a cited, structured, 1-2 page short-form draft.
 *
 * This is the MODEL-DRIVEN skill (the ReAct / cite-or-strip lineage of
 * `grantDraft.io.ts`), distinct from the deterministic `loiCompose.io.ts` mockup
 * composer: the model drafts each section from a bounded, id-tagged source pack,
 * and a cite-or-strip loop keeps ONLY sentences that cite a real pack row. Unlike
 * `grant_draft` it WRITES NOTHING: the LOI is a DRAFT the human reviews, edits,
 * copies, and sends themselves (an LOI goes to the funder, not through the org's
 * own comms), so there is no write payload and no send path by construction.
 *
 * Per the `<skill>.io.ts` pattern this module is PURE: no I/O, no provider, no DB,
 * no `any`. It declares:
 *   - the fixed ordered LOI section set (`LOI_SECTIONS`): fit-with-funder, the
 *     community need, the program summary, the request, org credibility/capacity,
 *   - the bounded, id-tagged source pack `LoiDraftSourcePack` (a funder facet
 *     carrying its `opportunity` OR `foundation` citation, plus the Mission Ledger
 *     / programs / outcomes / org chunks / GLOBAL sector craft guidance, each
 *     carrying its resolvable `PhilV3Citation`),
 *   - the LOI intent predicate (`matchesLoiIntent`), the abstain gate
 *     (`loiHasCitableSource`), and the pack serialization / index / per-section
 *     prompt / assembly helpers the skill body and tests share.
 *
 * The generic cite-or-strip primitives (sentence split, marker resolution,
 * `buildCitedAnswer`, guidance rendering, citation keying) are REUSED from the
 * sibling `grantDraft.io.ts` rather than duplicated, so the two grant-family
 * skills enforce citations identically.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import {
  citationKey,
  renderGuidanceBlock,
  type GrantDraftGuidanceFacets,
  type PackEntry,
  type VoiceFacet,
} from './grantDraft.io.ts';

// ─── Caps (the single edit point) ───────────────────────────────────────────

/** Per-source-class caps keep the LOI prompt token assembly bounded. */
export const LOI_SOURCE_PACK_CAPS = {
  /** Top K programs by recency. */
  programs: 6,
  /** Top K outcomes by recency. */
  outcomes: 8,
  /** Top K org knowledge chunks (recency / chunk order; no query embedding here). */
  chunks: 8,
  /** Top K GLOBAL sector-corpus craft chunks (semantic; appended AFTER org chunks). */
  sector: 4,
  /** Snippet truncation length for any source content the prompt serializes. */
  snippetMax: 420,
} as const;

/** Bound on the tier-resolved model call so one LOI section stays bounded. */
export const LOI_SECTION_MAX_TOKENS = 900;

// ─── Input + funder reference ───────────────────────────────────────────────

/**
 * The skill input, resolved from the turn ctx. Exactly ONE funder anchor is
 * required: a discovered grant `opportunityId` OR a matched `foundationId`. The
 * skill abstains (recoverable) when neither is present.
 */
export interface LoiDraftInput {
  opportunityId?: string;
  foundationId?: string;
}

// ─── The fixed LOI section model ────────────────────────────────────────────

/** One LOI section id (stable; the assembled letter renders them in this order). */
export type LoiSectionKey =
  'fit_with_funder' | 'community_need' | 'program_summary' | 'request' | 'org_capacity';

/** A declarative LOI section: its heading and its drafting purpose. */
export interface LoiSectionSpec {
  key: LoiSectionKey;
  /** Human heading rendered in the assembled letter. */
  heading: string;
  /** What the model should write for this section (bounded, grounded, cited). */
  purpose: string;
}

/**
 * The fixed, ordered LOI short-form: five sections that make a 1-2 page Letter of
 * Inquiry. Deterministic (like grant_draft's parsed-question order, but the LOI
 * form is fixed rather than NOFO-derived). Each section grounds in and cites the
 * org's real records plus the funder row.
 */
export const LOI_SECTIONS: readonly LoiSectionSpec[] = [
  {
    key: 'fit_with_funder',
    heading: 'Fit with the funder',
    purpose:
      'Open by connecting this organization to the funder. Name what the funder cares about ' +
      '(cite the opportunity or foundation) and how this organization mission and work align ' +
      '(cite the mission, a pillar, or a program). Two or three sentences.',
  },
  {
    key: 'community_need',
    heading: 'The community need',
    purpose:
      'Describe the specific community need or problem this organization addresses, grounded ' +
      'in the mission, pillars, aspirations, and any documented context (cite ledger and ' +
      'chunks). Name the population and geography served where the sources state them.',
  },
  {
    key: 'program_summary',
    heading: 'Program summary',
    purpose:
      'Summarize the program or programs this request would support: what the organization ' +
      'does, for whom, and the approach (cite programs).',
  },
  {
    key: 'request',
    heading: 'The request',
    purpose:
      'State what the organization is requesting and over what period. Reference the funder ' +
      'stated funding range and typical grant period where the sources give them (cite the ' +
      'opportunity or foundation). Do NOT invent a specific dollar figure that no source states.',
  },
  {
    key: 'org_capacity',
    heading: 'Organizational credibility and capacity',
    purpose:
      'Establish why this organization is credible and able to deliver: track record, ' +
      'measurable outcomes, and capacity (cite outcomes and programs).',
  },
] as const;

// ─── Source pack (id-tagged, resolvable) ────────────────────────────────────

/**
 * The funder facet of the pack: EITHER a discovered grant opportunity OR a matched
 * foundation, carrying its resolvable citation. `label` is the human funder name /
 * title used only for framing (never itself a citeable claim).
 */
export interface LoiDraftFunderSource {
  /** Which anchor produced this facet (drives the serialized marker + citation kind). */
  origin: 'opportunity' | 'foundation';
  /** Funder display name / opportunity title, for the letter framing line. */
  label: string;
  /** The citeable snippet the prompt serializes (priorities, focus, range, period). */
  snippet: string;
  citation:
    | Extract<PhilV3Citation, { kind: 'opportunity' }>
    | Extract<PhilV3Citation, { kind: 'foundation' }>;
}

/** A Mission Ledger source row, carrying its resolvable ledger citation. */
export interface LoiDraftLedgerSource {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'ledger' }>;
}

/** A `nonprofit_programs` source row, carrying its resolvable program citation. */
export interface LoiDraftProgramSource {
  programId: string;
  name: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'program' }>;
}

/** A `nonprofit_program_outcomes` source row, carrying its outcome citation. */
export interface LoiDraftOutcomeSource {
  outcomeId: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'outcome' }>;
}

/** A `phil_knowledge_chunks` org RAG source, carrying its chunk citation (+score). */
export interface LoiDraftChunkSource {
  chunkId: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'chunk' }>;
}

/** A GLOBAL `phil_sector_knowledge_chunks` craft source, carrying its sector citation. */
export interface LoiDraftSectorSource {
  chunkId: string;
  label: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'sector' }>;
}

/**
 * The bounded, structured LOI source pack the model drafts from. The funder facet
 * plus every org entry carries the typed `PhilV3Citation` addressing its live row,
 * so the model can only cite ids present here and `resolveCitation` is an in-pack
 * membership check.
 *
 * `sector` (craft guidance) and `guidance` (methodology / lexicon / voice) are
 * citeable-for-craft / non-citable-for-structure respectively, and BOTH are
 * excluded from `loiHasCitableSource`: neither can make an org with no own sources
 * draftable (that guard fires on the ledger / program / outcome / chunk facets).
 */
export interface LoiDraftSourcePack {
  funder: LoiDraftFunderSource | null;
  ledger: LoiDraftLedgerSource[];
  programs: LoiDraftProgramSource[];
  outcomes: LoiDraftOutcomeSource[];
  chunks: LoiDraftChunkSource[];
  /** GLOBAL sector craft sources (citeable, kind `sector`), appended AFTER org chunks. */
  sector?: LoiDraftSectorSource[];
  /** NON-citable structure and wording guidance for the CURRENT section. */
  guidance?: GrantDraftGuidanceFacets;
}

// ─── Evidence + assembled result ────────────────────────────────────────────

/** One grounded LOI section: the kept, cited text and its surviving citations. */
export interface LoiResolvedSection {
  key: LoiSectionKey;
  heading: string;
  content: string;
  citations: PhilV3Citation[];
}

// ─── Intent predicate ───────────────────────────────────────────────────────

/** The LOI phrases the routing predicate recognizes (specific, not a catch-all). */
export const LOI_INTENT_PHRASES: readonly string[] = [
  'letter of inquiry',
  'letter of intent',
  'concept paper',
  'concept note',
  'inquiry letter',
] as const;

/**
 * True when the message asks for a Letter of Inquiry / concept paper. Matches the
 * explicit phrases OR the `loi` token on a word boundary (so "generate an LOI" and
 * "draft the LOI" route here). Deliberately independent of grant_draft's verb+context
 * predicate: registered BEFORE grant_draft, an LOI keyword wins the first-match route
 * while a plain "draft the grant application" (no LOI keyword) still falls to grant_draft.
 * Pure; no I/O.
 */
export function matchesLoiIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (LOI_INTENT_PHRASES.some((p) => lower.includes(p))) return true;
  return /\bloi\b/i.test(text);
}

// ─── Abstain gate ───────────────────────────────────────────────────────────

/**
 * True when the pack has at least one citeable org source (ledger / program /
 * outcome / chunk). The funder facet and sector craft are deliberately EXCLUDED:
 * a funder row and generic craft guidance never make an org with no own records
 * groundable, so an empty-org LOI abstains honestly.
 */
export function loiHasCitableSource(pack: LoiDraftSourcePack): boolean {
  return (
    pack.ledger.length > 0 ||
    pack.programs.length > 0 ||
    pack.outcomes.length > 0 ||
    pack.chunks.length > 0
  );
}

// ─── Pack serialization + index (pure) ──────────────────────────────────────

/**
 * Serialize the bounded source pack as a compact, id-tagged list the model may
 * cite from. The funder facet is emitted FIRST (it anchors fit + request), then
 * org evidence, then sector craft LAST (org evidence outranks sector).
 */
export function serializeLoiSourcePack(pack: LoiDraftSourcePack): string {
  const lines: string[] = [];
  if (pack.funder) {
    const c = pack.funder.citation;
    const marker =
      c.kind === 'opportunity' ? `opportunity:${c.opportunityId}` : `foundation:${c.foundationId}`;
    lines.push(`[${marker}] ${pack.funder.label}. ${pack.funder.snippet}`);
  }
  for (const l of pack.ledger)
    lines.push(`[ledger:${l.citation.table}:${l.citation.rowId}] ${l.snippet}`);
  for (const p of pack.programs) lines.push(`[program:${p.programId}] ${p.name}. ${p.snippet}`);
  for (const o of pack.outcomes) lines.push(`[outcome:${o.outcomeId}] ${o.snippet}`);
  for (const c of pack.chunks) lines.push(`[chunk:${c.chunkId}] ${c.snippet}`);
  for (const s of pack.sector ?? []) lines.push(`[sector:${s.chunkId}] ${s.label}: ${s.snippet}`);
  return lines.join('\n');
}

/** Index the pack's citations by stable key so a model marker can be matched + snippet-resolved. */
export function indexLoiPackCitations(pack: LoiDraftSourcePack): Map<string, PackEntry> {
  const index = new Map<string, PackEntry>();
  if (pack.funder)
    index.set(citationKey(pack.funder.citation), {
      citation: pack.funder.citation,
      snippet: pack.funder.snippet,
    });
  for (const l of pack.ledger)
    index.set(citationKey(l.citation), { citation: l.citation, snippet: l.snippet });
  for (const p of pack.programs)
    index.set(citationKey(p.citation), { citation: p.citation, snippet: p.snippet });
  for (const o of pack.outcomes)
    index.set(citationKey(o.citation), { citation: o.citation, snippet: o.snippet });
  for (const c of pack.chunks)
    index.set(citationKey(c.citation), { citation: c.citation, snippet: c.snippet });
  for (const s of pack.sector ?? [])
    index.set(citationKey(s.citation), { citation: s.citation, snippet: s.snippet });
  return index;
}

/** Collect the stable keys of every citation in a pack (the resolve membership set). */
export function collectLoiPackKeys(pack: LoiDraftSourcePack): Set<string> {
  const keys = new Set<string>();
  if (pack.funder) keys.add(citationKey(pack.funder.citation));
  for (const l of pack.ledger) keys.add(citationKey(l.citation));
  for (const p of pack.programs) keys.add(citationKey(p.citation));
  for (const o of pack.outcomes) keys.add(citationKey(o.citation));
  for (const c of pack.chunks) keys.add(citationKey(c.citation));
  for (const s of pack.sector ?? []) keys.add(citationKey(s.citation));
  return keys;
}

// ─── Guidance facets (non-citable structure + wording) ──────────────────────

/**
 * Build the NON-citable guidance facets for ONE LOI section: the optional org
 * voice. Generic grant methodology and the lexicon's standard phrasings were cut
 * from this path on 2026-10-13 (the models already hold them; see the `distilled`
 * shim entries). Shapes WORDING only and is never a citation source. Pure.
 */
export function buildLoiGuidanceFacets(voice: VoiceFacet | null): GrantDraftGuidanceFacets {
  return { voice };
}

// ─── Per-section prompt (pure) ──────────────────────────────────────────────

/**
 * Build the per-section system + user prompt. Instructs strict cite-from-pack JSON
 * (`{ content, citations: [...] }`) with inline `[kind:id]` markers, exactly like
 * grant_draft, so the shared `buildCitedAnswer` cite-or-strip loop enforces it.
 */
export function buildLoiSectionPrompt(args: {
  pack: LoiDraftSourcePack;
  section: LoiSectionSpec;
  priorText: string | null;
}): { system: string; user: string } {
  const system =
    'You draft one section of a nonprofit Letter of Inquiry to a funder. You may state ' +
    'ONLY facts that a source in the provided SOURCE PACK supports, and after every ' +
    'factual sentence you MUST cite the id of the source that backs it, in square ' +
    'brackets, exactly as it appears in the pack (for example [program:abc], ' +
    '[opportunity:xyz], or [ledger:nonprofit_mission:m1]). Do not invent sources, ids, ' +
    'or specific dollar figures. The STRUCTURE AND WORDING GUIDANCE block shapes how you ' +
    'organize and word the section, but it is NOT a source: never cite it, and it does not ' +
    'satisfy the citation requirement for any factual sentence. Keep the section to a few ' +
    'sentences (this is a one to two page letter). Use commas or periods, not dashes. Reply ' +
    'as JSON {"content": string, "citations": [{...}]} where each citation matches a pack id.';
  const sourcePack = serializeLoiSourcePack(args.pack);
  const guidanceBlock = renderGuidanceBlock(args.pack.guidance);
  const guidance = guidanceBlock ? `\n\n${guidanceBlock}` : '';
  const retry = args.priorText
    ? '\n\nYour previous draft had uncited claims that were removed. Re-draft so EVERY ' +
      'factual sentence cites a pack id. Prior (stripped) draft:\n' +
      args.priorText
    : '';
  const user =
    `SOURCE PACK:\n${sourcePack}${guidance}\n\n` +
    `SECTION (${args.section.key}): ${args.section.heading}.\n${args.section.purpose}` +
    retry;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

// ─── Assembly + user-visible copy (pure) ────────────────────────────────────

/**
 * Assemble the grounded sections into the final Letter of Inquiry text. A short
 * framing line names the org and funder; each grounded section renders under its
 * heading. Ungrounded sections are simply omitted. Pure; never throws.
 */
export function assembleLoiLetter(args: {
  organizationName: string;
  funderLabel: string | null;
  sections: LoiResolvedSection[];
}): string {
  const org = args.organizationName.trim() || 'Our organization';
  const opening = args.funderLabel
    ? `Letter of Inquiry from ${org} to ${args.funderLabel.trim()}.`
    : `Letter of Inquiry from ${org}.`;
  const body = args.sections
    .filter((s) => s.content.trim().length > 0)
    .map((s) => `${s.heading}\n${s.content.trim()}`)
    .join('\n\n');
  return `${opening}\n\n${body}`;
}

/** User-visible result copy. Names no domain, URL, or email; no em dash. */
export function renderLoiText(groundedCount: number, droppedCount: number): string {
  const head =
    groundedCount === 1
      ? 'I drafted a Letter of Inquiry with 1 grounded section.'
      : `I drafted a Letter of Inquiry with ${groundedCount} grounded sections.`;
  const tail =
    droppedCount > 0
      ? ` I left ${droppedCount} section(s) out because I had no source to ground them.`
      : '';
  return `${head}${tail} Review, edit, and send it yourself. It is a draft, not sent.`;
}

/** Reasoning summary: which sections grounded, which were dropped. No em dash. */
export function buildLoiReasoningSummary(
  grounded: LoiSectionKey[],
  dropped: LoiSectionKey[],
): string {
  const base = `Grounded ${grounded.length} LOI section(s) with cited sources.`;
  if (dropped.length === 0) return base;
  return `${base} Could not ground section(s): ${dropped.join(', ')}.`;
}
