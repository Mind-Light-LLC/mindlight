/**
 * Mission Ledger — heuristic extractors for the bootstrapper.
 *
 * Sprint 1.2 ships an LLM-free starter ledger. Field-level mission, pillar, and
 * aspiration extraction is rule-based against the crawled website corpus and
 * the IRS BMF row that `_shared/irsFeedParsing.ts` already produces. No new
 * dependencies; everything here is pure functions over strings.
 *
 * Sprint 1.3 will bolt the LLM evidence contract on top — those extractors
 * land in a separate module so this rule-based path stays available as a
 * fallback when the LLM call fails or budget is exhausted.
 *
 * Modularity note: this file is intentionally a thin layer of regex + string
 * search. If any extractor needs more than ~30 lines, it belongs in its own
 * module. The 300-line cap on this file is deliberate.
 */

const EVIDENCE_MAX_CHARS = 600;

/** Truncate evidence to the same bound the source adapters use. */
function clamp(raw: string | null): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (t.length === 0) return null;
  return t.length <= EVIDENCE_MAX_CHARS ? t : `${t.slice(0, EVIDENCE_MAX_CHARS)}...`;
}

/**
 * Strip the bootstrapper's "--- PAGE: url\n" page delimiters out of a corpus
 * string before regex scanning. The corpus is built by `crawlSiteForText` as
 * a concatenation of pages; the delimiters are useful for evidence quotes but
 * confuse sentence-level extraction.
 */
function strippedCorpus(corpus: string): string {
  return corpus.replace(/--- PAGE: [^\n]*\n/g, '\n');
}

// ─── Mission statement extraction ─────────────────────────────────────────

/**
 * Find the first sentence on the site that looks like a mission statement.
 * Heuristics (cheapest first):
 *   1. "Our mission is to X." / "The mission of X is to Y."
 *   2. "Mission: X" (label-prefixed bullet on About pages)
 *   3. Sentence starting with "We <verb> [population] [outcome]" near the
 *      word "mission" within 200 chars.
 *
 * Returns null when no signal exceeds a minimum length. The bootstrapper is
 * evidence-first: a bad mission claim is worse than no claim.
 */
export function extractMissionStatement(corpus: string): { text: string; evidence: string } | null {
  const t = strippedCorpus(corpus);
  // 1. "Our mission is to X" / "Our mission: X" / "X's mission is to Y"
  const p1 = /\b(?:our|the)\s+mission\s+(?:is\s+to|is|:)\s+([A-Z][^.!?\n]{20,300}[.!?])/i;
  const m1 = t.match(p1);
  if (m1?.[1]) {
    const text = m1[1].trim().replace(/\s+/g, ' ');
    return { text, evidence: clamp(m1[0]) || text };
  }
  // 2. "Mission: ..." line-start label
  const p2 = /^\s*Mission\s*[:\-]\s*([A-Z][^.!?\n]{20,300}[.!?])/m;
  const m2 = t.match(p2);
  if (m2?.[1]) {
    const text = m2[1].trim().replace(/\s+/g, ' ');
    return { text, evidence: clamp(m2[0]) || text };
  }
  return null;
}

/**
 * Look for a vision sentence; same shape as `extractMissionStatement`.
 * Vision claims tend to use "we envision", "our vision is", or "imagine a
 * world where".
 */
export function extractVisionStatement(corpus: string): { text: string; evidence: string } | null {
  const t = strippedCorpus(corpus);
  const patterns = [
    /\b(?:our|the)\s+vision\s+(?:is\s+to|is|:)\s+([A-Z][^.!?\n]{20,300}[.!?])/i,
    /\bwe\s+envision\s+([a-z][^.!?\n]{15,280}[.!?])/i,
    /\bimagine\s+a\s+world\s+where\s+([a-z][^.!?\n]{15,280}[.!?])/i,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m?.[1]) {
      const text = m[1].trim().replace(/\s+/g, ' ');
      return { text, evidence: clamp(m[0]) || text };
    }
  }
  return null;
}

// ─── Pillar extraction ────────────────────────────────────────────────────

/**
 * Pillar candidates from headings that look like "Our Programs" / "What We Do"
 * sub-sections. The crawler already preferentially fetches those URLs, so we
 * just need to read the heading text the stripper preserved.
 *
 * Returns 0..9 candidates, each with a name and any short trailing description
 * sentence. Empty array when nothing matches.
 *
 * Note: extraction is intentionally conservative — false-positive pillars
 * pollute Phil's context pack. We prefer to under-extract and let the admin
 * add missing pillars manually during review.
 */
export interface PillarCandidate {
  name: string;
  description: string | null;
  evidence: string;
}

const PILLAR_MAX = 9;
const PILLAR_MIN_NAME_CHARS = 4;
const PILLAR_MAX_NAME_CHARS = 80;
const PILLAR_GENERIC_TITLES = new Set([
  'our programs',
  'programs',
  'what we do',
  'what we do.',
  'our work',
  'services',
  'our services',
  'home',
  'about',
  'about us',
  'contact',
  'donate',
  'support',
  'volunteer',
  'careers',
  'news',
  'blog',
  'events',
  'mission',
  'vision',
  'values',
  'team',
  'staff',
  'board',
  'leadership',
  'history',
  'impact',
]);

function isGenericTitle(raw: string): boolean {
  return PILLAR_GENERIC_TITLES.has(raw.toLowerCase().trim());
}

/**
 * Best-effort: scan stripped corpus for capitalized title-cased lines that
 * follow a "Our Programs" / "What We Do" anchor. The crawler's text stripper
 * preserves block-level whitespace, which makes title lines stand alone.
 */
export function extractPillarCandidates(corpus: string): PillarCandidate[] {
  const t = strippedCorpus(corpus);
  const anchor =
    /\b(?:our\s+programs|what\s+we\s+do|our\s+work|programs?:|initiatives?:|services?:)\b/i;
  const anchorIdx = t.search(anchor);
  if (anchorIdx < 0) return [];

  // Look in a 4 KB window after the anchor.
  const window = t.slice(anchorIdx, anchorIdx + 4000);
  // Title-case lines: start of line + 1-6 capitalized words + optional ":"
  const titleLine =
    /(?:^|\n)\s*([A-Z][A-Za-z0-9\- &]{3,79})(?:\s*[:\-])?\s*(?:\n|$)([^\n]{0,240})/g;
  const out: PillarCandidate[] = [];
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = titleLine.exec(window)) && out.length < PILLAR_MAX) {
    const name = (m[1] || '').trim().replace(/\s+/g, ' ');
    if (name.length < PILLAR_MIN_NAME_CHARS || name.length > PILLAR_MAX_NAME_CHARS) continue;
    if (isGenericTitle(name)) continue;
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const descRaw = (m[2] || '').trim().replace(/\s+/g, ' ');
    const description = descRaw.length >= 20 ? descRaw.slice(0, 200) : null;
    out.push({
      name,
      description,
      evidence: clamp(`${m[1]}\n${descRaw}`.trim()) || name,
    });
  }
  return out;
}

/**
 * Stable slug for a pillar name. Lowercase, hyphenated, ASCII-only, length 50.
 * Matches the migration's slug column (TEXT, indexed via UNIQUE on
 * (nonprofit_id, slug)). The bootstrapper picks slugs in advance so admin
 * renames stay distinct from the original auto-slug.
 */
export function slugifyPillarName(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return base || 'pillar';
}

// ─── Aspiration extraction ───────────────────────────────────────────────

/**
 * Aspiration phrases on nonprofit sites tend to follow the templates:
 *   - "By 2030 we will X" / "Our 2030 goal: X"
 *   - "We aim to X by Y"
 *   - "Our goal is to X"
 *
 * Returns at most 5 candidates. target_horizon is captured from the year/date
 * fragment when present.
 */
export interface AspirationCandidate {
  title: string;
  description: string | null;
  target_horizon: string | null;
  evidence: string;
}

const ASPIRATION_MAX = 5;

export function extractAspirationCandidates(corpus: string): AspirationCandidate[] {
  const t = strippedCorpus(corpus);
  const out: AspirationCandidate[] = [];
  const seen = new Set<string>();

  // "By 2030 we will X."
  const p1 =
    /\bby\s+(20\d{2}|Q[1-4]\s+20\d{2})\s+(?:we\s+(?:will|aim|hope)\s+to\s+)([^.!?\n]{15,200}[.!?])/gi;
  let m: RegExpExecArray | null;
  while ((m = p1.exec(t)) && out.length < ASPIRATION_MAX) {
    const horizon = (m[1] || '').trim();
    const title = (m[2] || '')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[.!?]$/, '');
    if (title.length < 10) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: title.slice(0, 120),
      description: title.length > 120 ? title : null,
      target_horizon: horizon,
      evidence: clamp(m[0]) || title,
    });
  }

  // "Our goal is to X." / "We aim to X."
  if (out.length < ASPIRATION_MAX) {
    const p2 =
      /\b(?:our\s+(?:goal|aspiration)\s+is\s+to|we\s+aim\s+to|we\s+strive\s+to)\s+([a-z][^.!?\n]{15,200}[.!?])/gi;
    while ((m = p2.exec(t)) && out.length < ASPIRATION_MAX) {
      const title = (m[1] || '')
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/[.!?]$/, '');
      if (title.length < 10) continue;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        title: title.slice(0, 120),
        description: title.length > 120 ? title : null,
        target_horizon: null,
        evidence: clamp(m[0]) || title,
      });
    }
  }

  return out;
}

// ─── Voice profile extraction ────────────────────────────────────────────

/**
 * The voice bootstrap (Sprint 2.4) is the proper extractor; for Sprint 1.2 we
 * harvest 0-5 short verbatim phrases from the homepage that look like the
 * org's preferred wording. Heuristics:
 *   - Sentences 6-18 words long
 *   - Start with "We" (org-voice indicator)
 *   - Not generic boilerplate ("we are a 501(c)(3)…")
 *
 * Returns at most 5 examples plus a tone descriptor when one of the BMF
 * NTEE codes maps cleanly (e.g. arts/culture -> 'creative').
 */
export function extractVoiceDoExamples(corpus: string): string[] {
  const t = strippedCorpus(corpus);
  // Find sentences that start with "We "
  const matches = t.match(/\bWe\s+[a-z][^.!?\n]{20,140}[.!?]/g);
  if (!matches) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const skip = /501\s*\(c\)\s*\(3\)|tax[- ]deductible|guidestar|charity\s+navigator|donate now/i;
  for (const raw of matches) {
    const clean = raw.trim().replace(/\s+/g, ' ');
    if (skip.test(clean)) continue;
    const words = clean.split(' ').length;
    if (words < 6 || words > 18) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 5) break;
  }
  return out;
}

/** Rough NTEE-major-code -> tone descriptor mapping. Returns null when no map. */
export function ntee2ToneDescriptor(nteeCode: string | null): string | null {
  if (!nteeCode) return null;
  const major = nteeCode.trim().charAt(0).toUpperCase();
  // From IRS NTEE major codes: A=arts, B=education, C/D=environment/animal,
  // E/F/G=health, J=employment, P=human services, Q=international, X=religion.
  const map: Record<string, string> = {
    A: 'creative',
    B: 'educational',
    C: 'environmental',
    D: 'environmental',
    E: 'caring',
    F: 'caring',
    G: 'caring',
    H: 'rigorous',
    P: 'caring',
    Q: 'global',
    X: 'reverent',
  };
  return map[major] ?? null;
}
