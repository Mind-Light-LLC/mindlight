/**
 * Phil draft hygiene (Edge / Deno runtime). PURE: no I/O, no provider, no DB.
 *
 * The generation-time counterpart of the offline email grader
 * (`scripts/agents/evals/phil/emailPolicy.mjs`). The eval measured three defect
 * families in production letter drafts, and until this module nothing at
 * generation time checked for any of them:
 *
 *   1. Unresolved bracket placeholders ("[Your Name]", "[Organization Name]",
 *      "[your donation link]") shipping inside a clean-looking draft.
 *   2. Letter-shaped drafts with no closing sign-off line.
 *   3. Explicit calendar dates in body prose that no grounding row backs
 *      (the amount surface is cite-or-strip guarded; dates were not), plus
 *      outline headings ("Hook") leaking into letters as literal lines.
 *
 * Detection matches SHAPES, never enumerated phrases, porting the lesson the
 * grader learned twice (SIGNOFF_PATTERNS, CTA_PATTERNS): a fixed phrase list
 * is wrong the day after it is written. A placeholder is a bracketed word run;
 * a sign-off is a short closing-shaped line; a date is one of the two explicit
 * calendar shapes.
 *
 * Repairs are deterministic and honest: org-identity placeholders fill from
 * the REAL org name when the caller has one, a missing sign-off completes from
 * the same identity, and everything unfixable is either stripped (polished
 * narrative surfaces) or delivered visibly incomplete (letters staged for
 * human review), never silently clean. No `any`. No em dashes.
 */

import { isAblated } from '../ablation.ts';

/**
 * True for a recipe-shaped document that is a LETTER (or note): addressed to a
 * reader, must end with a real sign-off, and its outline describes narrative
 * beats rather than printable section headings. Structurally typed so this
 * module needs nothing from recipe.io (recipe.io imports from here). Pure.
 */
export function isLetterShapedRecipe(recipe: {
  slug: string;
  title: string;
  intentContexts: readonly string[];
}): boolean {
  const haystack =
    `${recipe.slug} ${recipe.title} ${recipe.intentContexts.join(' ')}`.toLowerCase();
  return /\b(?:letter|note)\b/.test(haystack);
}

/** The org/user identity a caller can ground fills in. Never citable, never a claim. */
export interface DraftIdentity {
  /** The org display name, or null when the caller has none on file. */
  orgName: string | null;
}

/** What to do with a placeholder no identity can fill. */
export type UnfillablePolicy = 'annotate' | 'strip';

/** The hygiene pass arguments. */
export interface DraftHygieneArgs {
  text: string;
  /** True for letter-shaped drafts: a closing sign-off line is required. */
  requireSignoff: boolean;
  identity: DraftIdentity;
  /** Outline headings that must NOT appear as bare literal lines (letters). */
  outline?: readonly string[];
  /**
   * Dates (normalized YYYY-MM-DD) the grounding pack actually contains. Any
   * explicit date in the text outside this set is ungrounded and its sentence
   * is dropped. Pass `null` to skip date policing entirely (a surface whose
   * dates are already row-grounded, like the stewardship template).
   */
  groundedDates: readonly string[] | null;
  /** 'annotate' leaves unfillable placeholders visible; 'strip' drops their sentences. */
  unfillable: UnfillablePolicy;
}

/** The hygiene pass result. `clean === false` MUST be surfaced, never swallowed. */
export interface DraftHygieneResult {
  text: string;
  /** True only when nothing unresolved remains and no required sign-off is missing. */
  clean: boolean;
  filledPlaceholders: string[];
  unresolvedPlaceholders: string[];
  strippedDateSentences: number;
  strippedPlaceholderSentences: number;
  leakedHeadings: string[];
  signoffAdded: boolean;
  missingSignoff: boolean;
}

// ─── Placeholders (shape: a short bracketed word run, not a citation marker) ──

/**
 * A bracketed run of 1..6 plain words. A citation marker (`[program:p1]`)
 * carries a colon so it can never match; `[IMPACT]` (the splice token) and
 * `[TO CONFIRM]` (the progress-report recipe's DELIBERATE visible-gap marker)
 * are excluded by name below.
 */
const PLACEHOLDER_RE = /\[([A-Za-z][A-Za-z'./-]*(?:[ \t]+[A-Za-z'./-]+){0,5})\]/g;

/** Bracketed tokens that are NOT placeholders (protocol tokens, deliberate gaps). */
const PLACEHOLDER_EXEMPT = new Set(['impact', 'to confirm']);

/** Find every unresolved placeholder token (with brackets), in order, de-duplicated. */
export function findBracketPlaceholders(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(PLACEHOLDER_RE)) {
    const inner = match[1].trim().toLowerCase();
    if (PLACEHOLDER_EXEMPT.has(inner)) continue;
    const token = `[${match[1].trim()}]`;
    if (!seen.has(token.toLowerCase())) {
      seen.add(token.toLowerCase());
      found.push(token);
    }
  }
  return found;
}

/** True when the bracketed inner text names the ORGANIZATION's identity. */
function isOrgPlaceholder(inner: string): boolean {
  return /\b(?:organization|organisation|nonprofit|charity|org)\b/i.test(inner);
}

/**
 * True when the bracketed inner text names the SENDER's identity (the letter's
 * signatory). Recipient-side name slots ("[Donor Name]", "[First Name]") are
 * deliberately NOT sender shapes: filling them with the org would misaddress
 * the reader, so they stay unresolved for the human.
 */
function isSenderPlaceholder(inner: string): boolean {
  return /\b(?:your name|sender name|signatory|signature|signed by)\b/i.test(inner);
}

/** Deterministic sender identity derived from the org name ("The X team"). */
function senderIdentity(orgName: string): string {
  return `The ${orgName} team`;
}

/**
 * Fill org-identity and sender-identity placeholders from the real org name.
 * Everything else (links, recipient names, amounts) is left for the caller's
 * unfillable policy. Pure.
 */
export function fillIdentityPlaceholders(
  text: string,
  identity: DraftIdentity,
): { text: string; filled: string[] } {
  const orgName = identity.orgName?.trim() ?? '';
  if (orgName.length === 0) return { text, filled: [] };
  const filled: string[] = [];
  const next = text.replace(PLACEHOLDER_RE, (whole: string, inner: string) => {
    const trimmed = inner.trim();
    if (PLACEHOLDER_EXEMPT.has(trimmed.toLowerCase())) return whole;
    if (isOrgPlaceholder(trimmed)) {
      filled.push(whole);
      return orgName;
    }
    if (isSenderPlaceholder(trimmed)) {
      filled.push(whole);
      return senderIdentity(orgName);
    }
    return whole;
  });
  return { text: next, filled };
}

// ─── Sign-off (shape of a closing line, ported from emailPolicy.mjs) ─────────

/**
 * A closing-shaped line: an optional opener word, at most one adjective, then a
 * closer word, an optional short comma-led attribution, then optional trailing
 * punctuation, matched as a WHOLE line. The shape (not a phrase list) is what
 * recognizes "With genuine gratitude," and "Kindest regards" without enumerating
 * either.
 *
 * The attribution slot is a short NAME/TEAM phrase (an optional "the" plus one
 * to three plain words), never a trailing clause. A negative lookahead rejects
 * clause-starter words ("and", "we", "for", "to") right after the comma, so
 * mid-body lines like "Thanks, and thanks again." or "Warmly, we remember that
 * day." fail the shape; the word cap (at most three words after "the") keeps
 * longer prose ("Thanks, the shelter stayed open all winter.") out too. This
 * holds the invariant the offline grader (emailPolicy.mjs SIGNOFF_PATTERNS)
 * maintains and the original slot broke: a warm mid-body sentence never counts
 * as a closing.
 */
const SIGNOFF_LINE_RE =
  /^[ \t]*(?:with|in|kind(?:est)?|all|very|yours)?[ \t]*(?:[A-Za-z]+[ \t]+)?(?:sincerely|warmly|warm|regards|gratefully|gratitude|appreciation|thanks|thank you|partnership|yours|best|respectfully|cheers)(?:,[ \t]*(?:the[ \t]+)?(?![ \t]*(?:and|we|for|to)[ \t])[A-Za-z]+(?:[ \t]+[A-Za-z]+){0,2})?[ \t]*[,.!]?[ \t]*$/i;

/**
 * How many trailing non-empty lines can form a closing block: a closer line
 * ("With gratitude,") followed by up to two attribution name lines ("The
 * Bright Futures team" / "Bright Futures"). A sign-off is a CLOSING, so only
 * the letter's final lines are inspected; a closer-shaped line deep in the body
 * can never satisfy the check on its own. The original pass ran the regex over
 * the whole text with the `/m` flag, so ANY mid-body line that matched was
 * enough, which is the defect this guards against. Bounded at three because a
 * closing is a closer line plus at most a couple of name lines, never body
 * paragraphs.
 */
const SIGNOFF_CLOSING_LINES = 3;

/**
 * True when the text carries a closing-shaped sign-off among its final non-empty
 * lines (not any line in the body). Pure.
 */
export function hasSignoffLine(text: string): boolean {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return false;
  return lines.slice(-SIGNOFF_CLOSING_LINES).some((line) => SIGNOFF_LINE_RE.test(line));
}

/** The deterministic sign-off appended when a letter is missing one. */
export function buildSignoff(orgName: string): string {
  return `With gratitude,\n${senderIdentity(orgName)}`;
}

// ─── Outline-heading leaks (a bare heading line inside a letter) ─────────────

/**
 * Find outline headings rendered as bare literal lines ("Hook" or "Hook:" on a
 * line of its own). This is how a prompt's structural outline leaks into a
 * delivered letter. Pure.
 */
export function findLeakedOutlineHeadings(text: string, outline: readonly string[]): string[] {
  if (outline.length === 0) return [];
  const headings = new Set(outline.map((h) => h.trim().toLowerCase()));
  const leaked: string[] = [];
  for (const line of text.split('\n')) {
    const bare = line.trim().replace(/[:.]$/, '').trim().toLowerCase();
    if (bare.length > 0 && headings.has(bare) && !leaked.includes(bare)) leaked.push(bare);
  }
  return leaked;
}

/** Remove bare outline-heading lines, collapsing the blank space they leave. Pure. */
function stripLeakedOutlineHeadings(text: string, outline: readonly string[]): string {
  const headings = new Set(outline.map((h) => h.trim().toLowerCase()));
  const kept = text.split('\n').filter((line) => {
    const bare = line.trim().replace(/[:.]$/, '').trim().toLowerCase();
    return !(bare.length > 0 && headings.has(bare));
  });
  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ─── Explicit dates (two calendar shapes, normalized to YYYY-MM-DD) ──────────

const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const WRITTEN_DATE_RE = new RegExp(
  `\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`,
  'gi',
);

/** Normalize month name + day + year to YYYY-MM-DD. */
function normalizeWritten(month: string, day: string, year: string): string {
  const monthIndex = MONTHS.indexOf(month.toLowerCase()) + 1;
  return `${year}-${String(monthIndex).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/**
 * Every EXPLICIT calendar date in the text, normalized to YYYY-MM-DD. Bare
 * months ("this December") and relative phrases are deliberately not dates:
 * the guard is against a draft asserting a specific day no row backs. Pure.
 */
export function extractExplicitDates(text: string): string[] {
  const dates = new Set<string>();
  for (const m of text.matchAll(ISO_DATE_RE)) dates.add(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of text.matchAll(WRITTEN_DATE_RE)) dates.add(normalizeWritten(m[1], m[2], m[3]));
  return [...dates];
}

// ─── Sentence-level strip (mirrors the impact cite-or-strip discipline) ──────

/** Split a paragraph line into sentences, keeping terminal punctuation. */
function splitLineSentences(line: string): string[] {
  return line.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 0);
}

/**
 * Drop sentences the predicate rejects, preserving the paragraph structure the
 * letter's layout depends on. Returns the surviving text plus the drop count.
 */
function stripSentencesWhere(
  text: string,
  drop: (sentence: string) => boolean,
): {
  text: string;
  dropped: number;
} {
  let dropped = 0;
  const lines = text.split('\n').map((line) => {
    if (line.trim().length === 0) return line;
    const kept = splitLineSentences(line).filter((sentence) => {
      if (drop(sentence)) {
        dropped += 1;
        return false;
      }
      return true;
    });
    return kept.join(' ');
  });
  return {
    text: lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    dropped,
  };
}

/** True when the sentence states an explicit date outside the grounded set. */
function hasUngroundedDate(sentence: string, grounded: ReadonlySet<string>): boolean {
  return extractExplicitDates(sentence).some((date) => !grounded.has(date));
}

// ─── The visible completion note (what makes "incomplete" visible) ───────────

/**
 * The line appended to a delivered-but-incomplete draft so a human can see at
 * a glance what still needs filling. Never empty when called with findings.
 */
export function draftCompletionNote(result: DraftHygieneResult): string {
  const parts: string[] = [];
  if (result.unresolvedPlaceholders.length > 0) {
    parts.push(`fill in ${result.unresolvedPlaceholders.join(', ')}`);
  }
  if (result.missingSignoff) parts.push('add your closing sign-off');
  if (parts.length === 0) return '';
  return `Before this goes out: ${parts.join(', and ')}.`;
}

// ─── The pass ────────────────────────────────────────────────────────────────

/**
 * Run the full hygiene pass in a fixed order: strip leaked outline headings,
 * drop sentences asserting ungrounded explicit dates, fill identity
 * placeholders from the real org name, apply the unfillable policy, and
 * complete or flag the sign-off. `clean` is false whenever anything a human
 * must still fix remains, and the caller MUST surface that. Pure; never throws.
 */
export function applyDraftHygiene(args: DraftHygieneArgs): DraftHygieneResult {
  // Ablated (eval only, ablation.ts): the draft ships as the model wrote it.
  if (isAblated('draft_hygiene')) {
    return {
      text: args.text.trim(),
      clean: true,
      filledPlaceholders: [],
      unresolvedPlaceholders: [],
      strippedDateSentences: 0,
      strippedPlaceholderSentences: 0,
      leakedHeadings: [],
      signoffAdded: false,
      missingSignoff: false,
    };
  }
  const outline = args.outline ?? [];
  const leakedHeadings = findLeakedOutlineHeadings(args.text, outline);
  let text = leakedHeadings.length > 0 ? stripLeakedOutlineHeadings(args.text, outline) : args.text;

  let strippedDateSentences = 0;
  if (args.groundedDates !== null) {
    const grounded = new Set(args.groundedDates);
    const result = stripSentencesWhere(text, (sentence) => hasUngroundedDate(sentence, grounded));
    text = result.text;
    strippedDateSentences = result.dropped;
  }

  const filledResult = fillIdentityPlaceholders(text, args.identity);
  text = filledResult.text;

  let unresolvedPlaceholders = findBracketPlaceholders(text);
  let strippedPlaceholderSentences = 0;
  if (args.unfillable === 'strip' && unresolvedPlaceholders.length > 0) {
    const result = stripSentencesWhere(text, (s) => findBracketPlaceholders(s).length > 0);
    text = result.text;
    strippedPlaceholderSentences = result.dropped;
    unresolvedPlaceholders = [];
  }

  let signoffAdded = false;
  let missingSignoff = false;
  if (args.requireSignoff && text.trim().length > 0 && !hasSignoffLine(text)) {
    const orgName = args.identity.orgName?.trim() ?? '';
    if (orgName.length > 0) {
      text = `${text.trim()}\n\n${buildSignoff(orgName)}`;
      signoffAdded = true;
    } else {
      missingSignoff = true;
    }
  }

  return {
    text: text.trim(),
    clean: unresolvedPlaceholders.length === 0 && !missingSignoff,
    filledPlaceholders: filledResult.filled,
    unresolvedPlaceholders,
    strippedDateSentences,
    strippedPlaceholderSentences,
    leakedHeadings,
    signoffAdded,
    missingSignoff,
  };
}

/** The bounded hygiene report a skill mirrors onto `draftAction`. */
export function hygieneActionFields(result: DraftHygieneResult): Record<string, unknown> {
  return {
    incomplete: !result.clean,
    hygiene: {
      filledPlaceholders: result.filledPlaceholders,
      unresolvedPlaceholders: result.unresolvedPlaceholders,
      strippedDateSentences: result.strippedDateSentences,
      strippedPlaceholderSentences: result.strippedPlaceholderSentences,
      leakedHeadings: result.leakedHeadings,
      signoffAdded: result.signoffAdded,
      missingSignoff: result.missingSignoff,
    },
  };
}
