/**
 * The email's door, as a query contract. The reporter email links to
 * `/dashboard?flags=<uuid>&answer=fixed|still`; `DashboardRedirect` forwards
 * the search string onto `/dashboard/<org>`, and this module is the one
 * reader. Strict on both keys: a flag id that is not a UUID reads as null, and
 * an answer that is not one of the two exact words reads as null. The answer
 * only pre-selects which of the two words the person sees; nothing read here
 * ever writes. That fixed it and Still happening stay the only write.
 */
export type FlagTrailAnswer = 'fixed' | 'still';

export interface FlagTrailQuery {
  flagId: string | null;
  answer: FlagTrailAnswer | null;
}

const FLAG_KEY = 'flags';
const ANSWER_KEY = 'answer';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isAnswer = (value: string | null): value is FlagTrailAnswer =>
  value === 'fixed' || value === 'still';

/** Read the two keys off a search string (with or without its leading `?`). */
export function readFlagTrailQuery(search: string): FlagTrailQuery {
  const params = new URLSearchParams(search);
  const flag = params.get(FLAG_KEY);
  const answer = params.get(ANSWER_KEY);
  return {
    flagId: flag && UUID_RE.test(flag) ? flag.toLowerCase() : null,
    answer: isAnswer(answer) ? answer : null,
  };
}

/** The key of one `k=v` pair, decoded; an undecodable key is compared raw. */
function keyOf(pair: string): string {
  const eq = pair.indexOf('=');
  const key = eq === -1 ? pair : pair.slice(0, eq);
  try {
    return decodeURIComponent(key.replace(/\+/g, ' '));
  } catch {
    return key;
  }
}

/**
 * The same search string without the two keys, every other pair kept verbatim
 * (no re-encoding), so what the tab hooks wrote stays exactly as they wrote it.
 * Returns `''` when nothing is left, which is what `location.search` reads then.
 */
export function stripFlagTrailQuery(search: string): string {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const kept = raw.split('&').filter((pair) => {
    if (pair.length === 0) return false;
    const key = keyOf(pair);
    return key !== FLAG_KEY && key !== ANSWER_KEY;
  });
  return kept.length > 0 ? `?${kept.join('&')}` : '';
}
