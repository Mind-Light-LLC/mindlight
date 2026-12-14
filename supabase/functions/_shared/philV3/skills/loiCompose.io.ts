/**
 * Phil LOI composition typed io + pure helpers (Edge / Deno runtime).
 *
 * The grounded Letter-of-Intent composer for the LOI action vertical. Per the
 * `<skill>.io.ts` pattern this module is PURE: no I/O, no provider, no DB, no `any`.
 * It declares:
 *   - the bounded, id-tagged source pack `LoiSourcePack` (mission ledger +
 *     `nonprofit_programs` + `phil_knowledge_chunks` + funder-priority entries, each
 *     carrying its resolvable `PhilV3Citation`),
 *   - the `LoiComposePort` interface (the injectable seam that loads the pack),
 *   - `composeLoiSections(pack)` returning the grounded About / The Need / Our
 *     Programs / Alignment sections plus the EXPLICIT placeholder set, and
 *   - `loiSectionsToExportInput(sections)` mapping the composed sections into the
 *     reused browser `ExportInput` question/answer shape.
 *
 * The grounding contract mirrors `grantDraft.io.ts`: a section is grounded ONLY from
 * real, id-tagged pack rows; when nothing cites, the section degrades to an honest
 * bracketed placeholder rather than invented prose (abstain-rather-than-fabricate).
 * The three financial / outcome unknowns (the ask amount, the specific outcome, the
 * beneficiary count) are ALWAYS bracketed placeholders here, NEVER numbers, even if a
 * number appears elsewhere in the pack. The composition strips em dashes so the output
 * stays compliant.
 *
 * No cross-runtime import (the `ExportInput` SHAPE is mirrored as a local type, not
 * imported from `src/`). No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';

// ─── Caps + constants (the single edit point) ───────────────────────────────

/** Per-source-class caps keep the composed prose bounded. */
export const LOI_PACK_CAPS = {
  /** Top K programs by recency for the Our Programs section. */
  programs: 6,
  /** Top K knowledge chunks for the About / The Need sections. */
  chunks: 8,
  /** Snippet truncation length for any source content the prose serializes. */
  snippetMax: 360,
} as const;

/** The em dash code point, derived so this source file holds no literal em dash. */
export const LOI_EM_DASH = String.fromCharCode(0x2014);

/**
 * The honest bracketed placeholders. These are the ONLY way the unknowns appear in a
 * composed LOI; the composition never promotes a number into them. The strings are the
 * stable, asserted-nowhere-else placeholder vocabulary the card and tests check.
 */
export const LOI_PLACEHOLDERS = {
  amount: '[ASK AMOUNT TO BE CONFIRMED]',
  outcome: '[SPECIFIC OUTCOME TO BE CONFIRMED]',
  beneficiaries: '[BENEFICIARY COUNT NEEDS DATA]',
  about: '[ABOUT US NEEDS DATA]',
  need: '[THE NEED NEEDS DATA]',
  programs: '[OUR PROGRAMS NEEDS DATA]',
  alignment: '[FUNDER PRIORITIES NEEDED]',
} as const;

// ─── Source pack (id-tagged, resolvable) ────────────────────────────────────

/** A Mission Ledger source row, carrying its resolvable ledger citation. */
export interface LoiLedgerSource {
  /** Display content the prose serializes (snippet-bounded). */
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'ledger' }>;
}

/** A `nonprofit_programs` source row, carrying its resolvable program citation. */
export interface LoiProgramSource {
  programId: string;
  name: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'program' }>;
}

/** A `phil_knowledge_chunks` RAG source, carrying its chunk citation. */
export interface LoiChunkSource {
  chunkId: string;
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'chunk' }>;
}

/** One funder-priority line read from the opportunity row, carrying its citation. */
export interface LoiFunderPrioritySource {
  snippet: string;
  citation: Extract<PhilV3Citation, { kind: 'opportunity' }>;
}

/**
 * The bounded, id-tagged LOI source pack. Every entry carries a resolvable
 * `PhilV3Citation`, so a composed section traces to a real row or it does not exist.
 * Any facet may be empty; the composer degrades the corresponding section to an honest
 * placeholder rather than inventing prose.
 */
export interface LoiSourcePack {
  /** The org display name (framing only; not itself a citeable claim). */
  organizationName: string;
  /** Mission ledger rows (mission / pillars / aspirations). */
  ledger: LoiLedgerSource[];
  /** `nonprofit_programs` rows. */
  programs: LoiProgramSource[];
  /** `phil_knowledge_chunks` website RAG rows. */
  chunks: LoiChunkSource[];
  /** Funder-priority lines from the opportunity row (empty when absent). */
  funderPriorities: LoiFunderPrioritySource[];
}

/**
 * The injectable loader seam. The deployable entrypoint injects the real pack loader
 * (a read over the mission ledger + programs + chunks + the opportunity row); tests
 * inject a fake returning a scripted pack, so the composition is provable with no live
 * DB. Read-only by contract.
 */
export interface LoiComposePort {
  loadSourcePack(nonprofitId: string, opportunityId: string): Promise<LoiSourcePack>;
}

// ─── Composed sections + placeholders ───────────────────────────────────────

/**
 * The grounded LOI sections. Each is either grounded prose (traced to pack ids) or an
 * honest bracketed placeholder from {@link LOI_PLACEHOLDERS}; never invented prose.
 */
export interface LoiSections {
  about: string;
  theNeed: string;
  ourPrograms: string;
  alignment: string;
}

/**
 * The result of composing an LOI: the sections, the per-section surviving citation
 * (null when the section is a placeholder, so `groundingRefs` carries no forged ref),
 * and the explicit list of honest placeholders present (for the card + the staged
 * action `args`). The ask amount, specific outcome, and beneficiary count placeholders
 * are ALWAYS present.
 */
export interface LoiComposition {
  sections: LoiSections;
  groundingRefs: {
    about: string | null;
    theNeed: string | null;
    ourPrograms: string | null;
    alignment: string | null;
  };
  placeholders: string[];
}

// ─── Pure helpers ───────────────────────────────────────────────────────────

/** Replace every em dash with a comma so composed output stays compliant. */
export function stripLoiEmDash(text: string): string {
  return text.split(LOI_EM_DASH).join(', ');
}

/** Bound + clean a single snippet (trim, strip em dash, cap length). */
function cleanSnippet(snippet: string): string {
  const trimmed = stripLoiEmDash(typeof snippet === 'string' ? snippet : '').trim();
  if (trimmed.length <= LOI_PACK_CAPS.snippetMax) return trimmed;
  return `${trimmed.slice(0, LOI_PACK_CAPS.snippetMax).trimEnd()}...`;
}

/** Join a bounded set of cleaned snippets into a single grounded paragraph. */
function joinSnippets(snippets: string[], cap: number): string {
  const cleaned: string[] = [];
  for (const s of snippets) {
    const c = cleanSnippet(s);
    if (c.length > 0) cleaned.push(c);
    if (cleaned.length >= cap) break;
  }
  return cleaned.join(' ');
}

/** A stable citation reference string for `groundingRefs` (kind + row id). */
function refString(citation: PhilV3Citation): string {
  switch (citation.kind) {
    case 'ledger':
      return `ledger:${citation.table}:${citation.rowId}`;
    case 'program':
      return `program:${citation.programId}`;
    case 'chunk':
      return `chunk:${citation.chunkId}`;
    case 'opportunity':
      return citation.field
        ? `opportunity:${citation.opportunityId}:${citation.field}`
        : `opportunity:${citation.opportunityId}`;
    default:
      return `${citation.kind}`;
  }
}

/**
 * Compose the grounded LOI sections from a source pack. Each section is grounded ONLY
 * from real pack rows; an empty facet yields the honest placeholder for that section.
 * The ask amount, specific outcome, and beneficiary count are ALWAYS appended as
 * bracketed placeholders (never numbers). Pure: same pack in, same composition out.
 */
export function composeLoiSections(pack: LoiSourcePack): LoiComposition {
  const orgName = stripLoiEmDash(pack.organizationName || 'Our organization').trim();

  // About: mission ledger first, then website chunks as supporting context.
  const aboutLedger = joinSnippets(
    pack.ledger.map((l) => l.snippet),
    2,
  );
  const aboutChunks = joinSnippets(
    pack.chunks.map((c) => c.snippet),
    2,
  );
  const aboutBody = [aboutLedger, aboutChunks].filter((s) => s.length > 0).join(' ');
  const aboutGrounded = aboutBody.length > 0;
  const about = aboutGrounded ? `${orgName}. ${aboutBody}` : LOI_PLACEHOLDERS.about;
  const aboutRef = aboutGrounded ? refString((pack.ledger[0] ?? pack.chunks[0]).citation) : null;

  // The Need: website chunks (the RAG corpus describes the problem context). The
  // SPECIFIC outcome and beneficiary count are never asserted here; they are honest
  // placeholders appended below.
  const needBody = joinSnippets(
    pack.chunks.map((c) => c.snippet),
    LOI_PACK_CAPS.chunks,
  );
  const needGrounded = needBody.length > 0;
  const theNeed = needGrounded
    ? `${needBody} Our intended outcome is ${LOI_PLACEHOLDERS.outcome}, reaching ${LOI_PLACEHOLDERS.beneficiaries}.`
    : `${LOI_PLACEHOLDERS.need} Our intended outcome is ${LOI_PLACEHOLDERS.outcome}, reaching ${LOI_PLACEHOLDERS.beneficiaries}.`;
  const needRef = needGrounded ? refString(pack.chunks[0].citation) : null;

  // Our Programs: the program rows, each by name + bounded snippet.
  const programLines: string[] = [];
  for (const p of pack.programs) {
    if (programLines.length >= LOI_PACK_CAPS.programs) break;
    const name = stripLoiEmDash(p.name || 'Program').trim();
    const snippet = cleanSnippet(p.snippet);
    programLines.push(snippet.length > 0 ? `${name}: ${snippet}` : name);
  }
  const programsGrounded = programLines.length > 0;
  const ourPrograms = programsGrounded ? programLines.join(' ') : LOI_PLACEHOLDERS.programs;
  const ourProgramsRef = programsGrounded ? refString(pack.programs[0].citation) : null;

  // Alignment: funder priorities from the opportunity row. Degrades to a placeholder
  // when absent; never fabricated.
  const alignmentBody = joinSnippets(
    pack.funderPriorities.map((f) => f.snippet),
    4,
  );
  const alignmentGrounded = alignmentBody.length > 0;
  const alignment = alignmentGrounded
    ? `${orgName}'s work aligns with the funder's priorities: ${alignmentBody}. We respectfully request ${LOI_PLACEHOLDERS.amount} to advance this work.`
    : `${LOI_PLACEHOLDERS.alignment} We respectfully request ${LOI_PLACEHOLDERS.amount} to advance this work.`;
  const alignmentRef = alignmentGrounded ? refString(pack.funderPriorities[0].citation) : null;

  // The honest placeholder set present in the composition. The three unknowns are
  // ALWAYS present; the per-section degradations are added when they fired.
  const placeholders: string[] = [
    LOI_PLACEHOLDERS.amount,
    LOI_PLACEHOLDERS.outcome,
    LOI_PLACEHOLDERS.beneficiaries,
  ];
  if (!aboutGrounded) placeholders.push(LOI_PLACEHOLDERS.about);
  if (!needGrounded) placeholders.push(LOI_PLACEHOLDERS.need);
  if (!programsGrounded) placeholders.push(LOI_PLACEHOLDERS.programs);
  if (!alignmentGrounded) placeholders.push(LOI_PLACEHOLDERS.alignment);

  return {
    sections: {
      about: stripLoiEmDash(about),
      theNeed: stripLoiEmDash(theNeed),
      ourPrograms: stripLoiEmDash(ourPrograms),
      alignment: stripLoiEmDash(alignment),
    },
    groundingRefs: {
      about: aboutRef,
      theNeed: needRef,
      ourPrograms: ourProgramsRef,
      alignment: alignmentRef,
    },
    placeholders,
  };
}

// ─── Export-input mapping (browser ExportInput shape, mirrored locally) ──────

/**
 * The browser `ExportInput` SHAPE, mirrored here as a local type (NOT imported from
 * `src/`, per the cross-runtime rule). `loiSectionsToExportInput` returns this; the
 * browser `buildNarrativeDocx` consumes the identically-shaped real type. The
 * duplication is intentional and the field set is the bounded subset the LOI uses.
 */
export interface LoiExportInput {
  title: string;
  questionAnswers: Record<string, { content: string }>;
  nofoParsedQuestions: Array<{ id: string; text: string }>;
}

/** The ordered LOI section ids + their human headings (the document model order). */
export const LOI_SECTION_ORDER: ReadonlyArray<{ id: keyof LoiSections; heading: string }> = [
  { id: 'about', heading: 'About Us' },
  { id: 'theNeed', heading: 'The Need' },
  { id: 'ourPrograms', heading: 'Our Programs' },
  { id: 'alignment', heading: 'Alignment' },
] as const;

/**
 * Map composed LOI sections into the reused `ExportInput` question/answer shape so the
 * existing `.docx` builder renders them with no pipeline change. Each section becomes a
 * "question" (the heading) plus its content (grounded prose or the verbatim bracketed
 * placeholder). A blank title degrades to a safe default downstream.
 */
export function loiSectionsToExportInput(sections: LoiSections, title: string): LoiExportInput {
  const questionAnswers: Record<string, { content: string }> = {};
  const nofoParsedQuestions: Array<{ id: string; text: string }> = [];
  for (const { id, heading } of LOI_SECTION_ORDER) {
    nofoParsedQuestions.push({ id, text: heading });
    questionAnswers[id] = { content: stripLoiEmDash(sections[id]) };
  }
  return {
    title: stripLoiEmDash(typeof title === 'string' ? title : '').trim() || 'Letter of Intent',
    questionAnswers,
    nofoParsedQuestions,
  };
}
