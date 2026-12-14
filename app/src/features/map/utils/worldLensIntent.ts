/**
 * Which World Lens verbs a question calls for, decided from its words and
 * nothing else. Returns null for a question that is not about a lens or a
 * place, which the shell then sends down the crisis path as before.
 */
import { WORLD_LENS_OPTIONS, type WorldLensCode } from './worldLensCatalog';

export type WorldLensIntent =
  | { kind: 'rank'; code: WorldLensCode; order: 'lowest' | 'highest'; limit: number }
  | { kind: 'where'; code: WorldLensCode; op: 'below' | 'above'; threshold: number }
  | { kind: 'indicator'; code: WorldLensCode; place: string }
  | { kind: 'who'; place: string; cause: string | null };

const LENS_WORDS: ReadonlyArray<[WorldLensCode, RegExp]> = [
  ['poverty', /\bpoverty\b|\bpoor\b|poverty line/i],
  ['homelessness', /homeless|without a home/i],
  ['children_out_of_school', /out of school|not in school/i],
  ['girls_finishing_primary', /\bgirls?\b.*\b(finish|complet|primary)|primary.*\bgirls?\b/i],
  ['adult_literacy', /litera|cannot read|can't read|read and write/i],
  ['births_per_woman', /births? per woman|fertility|birth rate/i],
];

const RANK_LOW = /\b(least|lowest|fewest)\b/i;
const RANK_HIGH = /\b(most|highest)\b/i;
const RANK_WORST = /\b(worst|hardest hit)\b/i;
const WHO =
  /\b(who|which (?:organi[sz]ations|nonprofits|charities|groups))\b.*\b(work|working|works|help|helping|respond|serv|operat)/i;
const THRESHOLD =
  /\b(below|under|less than|fewer than|over|above|more than)\s+(?:(\d+(?:\.\d+)?)\s*%?|(half)\b)/i;
const PLACE = /\b(?:in|across|for|around)\s+(?:the\s+)?([A-Z][\w'.-]*(?:[ -][A-Z][\w'.-]*){0,3})/;
const PLACE_LOOSE = /\b(?:in|across)\s+([a-z][\w'.-]*(?:\s+[a-z][\w'.-]*){0,2})\s*[?.!]?$/i;
const CAUSE_WORDS: ReadonlyArray<[string, RegExp]> = [
  ['Education', /educat|school|litera|teach/i],
  ['Health', /health|clinic|hospital|medic/i],
  ['Housing', /housing|shelter|homeless/i],
];

export function detectLens(query: string): WorldLensCode | null {
  for (const [code, re] of LENS_WORDS) if (re.test(query)) return code;
  return null;
}

function detectPlace(query: string): string | null {
  const strict = PLACE.exec(query);
  if (strict) return strict[1].replace(/[?.!,]+$/, '').trim();
  const loose = PLACE_LOOSE.exec(query);
  return loose ? loose[1].trim() : null;
}

function detectCause(query: string): string | null {
  for (const [cause, re] of CAUSE_WORDS) if (re.test(query)) return cause;
  return null;
}

export function detectWorldLensIntent(query: string): WorldLensIntent | null {
  const q = query.trim();
  if (q.length < 6) return null;
  const code = detectLens(q);
  const place = detectPlace(q);
  if (WHO.test(q) && place) return { kind: 'who', place, cause: detectCause(q) };
  if (!code) return null;
  const option = WORLD_LENS_OPTIONS.find((o) => o.code === code);
  const threshold = THRESHOLD.exec(q);
  if (threshold) {
    const value = threshold[3] ? 50 : Number(threshold[2]);
    const op = /over|above|more than/i.test(threshold[1]) ? 'above' : 'below';
    return { kind: 'where', code, op, threshold: value };
  }
  if (RANK_LOW.test(q)) return { kind: 'rank', code, order: 'lowest', limit: 5 };
  if (RANK_HIGH.test(q)) return { kind: 'rank', code, order: 'highest', limit: 5 };
  if (RANK_WORST.test(q)) {
    return { kind: 'rank', code, order: option?.higherIsBetter ? 'lowest' : 'highest', limit: 5 };
  }
  if (place) return { kind: 'indicator', code, place };
  return { kind: 'rank', code, order: option?.higherIsBetter ? 'lowest' : 'highest', limit: 5 };
}
