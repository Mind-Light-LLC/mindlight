/**
 * Resolve a funder NAME to an EIN through ProPublica's Nonprofit Explorer search.
 *
 * The live grant scan enumerates funders by name (that is what a director says:
 * "the Parsons Foundation", not an EIN). Everything the IRS knows about that
 * funder is keyed by EIN, so this is the hinge between the two. Search is free,
 * keyless, and returns candidates; the pick is the row whose name matches best,
 * and a weak match returns null rather than the wrong foundation's giving.
 *
 * Pure scoring is exported so the pick can be tested without a network.
 * No `any`. No em dashes.
 */

const SEARCH_URL = 'https://projects.propublica.org/nonprofits/api/v2/search.json';
const FETCH_TIMEOUT_MS = 8_000;

export interface FoundationNameHit {
  ein: string;
  name: string;
  state: string | null;
  /** 3 is a 501(c)(3); private foundations file under it. */
  subsectionCode: number | null;
}

const NOISE = new Set([
  'the',
  'inc',
  'incorporated',
  'foundation',
  'fund',
  'trust',
  'of',
  'and',
  'for',
  'a',
]);

/** Lowercase word tokens with the words every foundation name shares removed. */
export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !NOISE.has(t));
}

/**
 * 0..1: the share of the QUERY's distinctive tokens the candidate carries. The
 * query is what the person or the enumerator said; the candidate is the legal
 * name. "Ralph M. Parsons Foundation" vs "Parsons Ralph M Foundation" scores 1.
 */
export function nameMatchScore(query: string, candidate: string): number {
  const q = nameTokens(query);
  if (q.length === 0) return 0;
  const c = new Set(nameTokens(candidate));
  const hits = q.filter((t) => c.has(t)).length;
  return hits / q.length;
}

/** The threshold below which a search hit is not the funder that was named. */
export const NAME_MATCH_MIN = 0.67;

/** Pick the best hit for a name, or null when nothing matches well enough. */
export function pickFoundationHit(
  query: string,
  hits: readonly FoundationNameHit[],
): FoundationNameHit | null {
  let best: { hit: FoundationNameHit; score: number } | null = null;
  for (const hit of hits) {
    const score = nameMatchScore(query, hit.name);
    // A 501(c)(3) is the only subsection a private foundation files under; a
    // hit under another subsection with the same words is a different entity.
    if (hit.subsectionCode !== null && hit.subsectionCode !== 3) continue;
    if (!best || score > best.score) best = { hit, score };
  }
  return best && best.score >= NAME_MATCH_MIN ? best.hit : null;
}

function cleanEin(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.length === 9 ? digits : '';
}

/** Parse a ProPublica search page into hits. Defensive on shape. */
export function parseFoundationHits(doc: unknown): FoundationNameHit[] {
  const root = doc && typeof doc === 'object' ? (doc as Record<string, unknown>) : {};
  const rows = Array.isArray(root.organizations) ? root.organizations : [];
  const out: FoundationNameHit[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const org = raw as Record<string, unknown>;
    const ein = cleanEin(org.ein);
    const name = typeof org.name === 'string' ? org.name.trim() : '';
    if (!ein || !name) continue;
    const sub = Number(org.subseccd);
    out.push({
      ein,
      name,
      state: typeof org.state === 'string' && org.state.trim() ? org.state.trim() : null,
      subsectionCode: Number.isInteger(sub) ? sub : null,
    });
  }
  return out;
}

/** Search ProPublica by name and pick the funder. Null on any failure. */
export async function findFoundationByName(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FoundationNameHit | null> {
  // Search on the distinctive tokens. Measured 2026-09-05: "The Ralph M. Parsons
  // Foundation" returns zero results and "ralph parsons" returns the foundation;
  // the period and the filler words are what break it.
  const q = nameTokens(name).join(' ') || name.trim();
  if (!q) return null;
  try {
    const url = `${SEARCH_URL}?q=${encodeURIComponent(q)}`;
    const resp = await fetchImpl(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return pickFoundationHit(q, parseFoundationHits(await resp.json()));
  } catch {
    return null;
  }
}
