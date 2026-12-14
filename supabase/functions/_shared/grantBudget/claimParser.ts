/**
 * Pure text segmentation, monetary/rate claim extraction, and line matching helpers.
 */
import type { GrantBudgetLineItem } from './types.ts';

const MONEY_RE =
  /(?:\$\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*(million|thousand|[kKmM])?\b|\b([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s+dollars\b)/gi;
const INDIRECT_RATE_RE =
  /\b([0-9]+(?:\.[0-9]+)?)\s*%\s*(?:indirect|overhead|f&a|admin(?:istrative)?\s+(?:rate|cost|fee))|\b(?:indirect|overhead|f&a)\s+(?:rate|cost|fee)\s+(?:of|at|is)?\s*([0-9]+(?:\.[0-9]+)?)\s*%/gi;
const UNIT_RATE_RE =
  /^\s*(?:\/|\bper\b)\s*(?:hr|hour|day|week|month|year|student|participant|workshop|session|unit|mile|visit|meal|family|person|attendee)\b/i;

export const HISTORICAL_RE =
  /\[(?:ledger|past_answer|past_grant|org_fact):[^\]]*\]|\b(?:annual\s+operating\s+budget|annual\s+org(?:anizational?)?\s+budget|total\s+org(?:anizational?)?\s+budget|operating\s+budget|form\s*990|irs\s*990|prior\s+year|last\s+year|previous(?:ly)?\s+(?:awarded|funded|received|year)|historical|past\s+grant|net\s+assets|endowment)\b/i;
export const PROJECT_COST_RE =
  /\b(?:total\s+project\s+cost|overall\s+project\s+budget|combined\s+project\s+cost)\b/i;
export const TOTAL_REQ_RE =
  /\b(?:total\s+(?:grant\s+)?request(?:ed)?|requesting\s+(?:a\s+total\s+of\s+)?|grant\s+request\s+of|total\s+budget\s+of|seeking\s+(?:a\s+total\s+of\s+)?|total\s+funding\s+request(?:ed)?|award\s+request\s+of)\b/i;
export const GENERIC_REQ_RE =
  /\b(?:we\s+(?:are\s+)?(?:request(?:ing)?|seek(?:ing)?|apply(?:ing)?\s+for)|request\s+of|grant\s+of|award\s+of)\b/i;
export const INDIRECT_RE =
  /\b(?:indirect(?:\s+costs?)?|overhead|f&a|facilities\s+and\s+administrative|admin(?:istrative)?\s+(?:fee|cost|rate))\b/i;
export const MATCH_RE =
  /\b(?:match(?:ing)?(?:\s+funds?)?|cost[\s-]?share|in[\s-]?kind|cash\s+match|non[\s-]?federal\s+share)\b/i;
const STOP = new Set(
  'for the and of in to a an on with budget cost costs line item fund funds grant program total requested we will use allocate allocating includes include is are as be'.split(
    ' ',
  ),
);

export const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));

const stripUnmatchedParens = (s: string): string => {
  const open = (s.match(/\(/g) ?? []).length;
  const close = (s.match(/\)/g) ?? []).length;
  if (close > open && s.endsWith(')')) return s.slice(0, -1).trim();
  if (open > close && s.startsWith('(')) return s.slice(1).trim();
  return s;
};

export const splitClauses = (content: string): string[] =>
  content
    .replace(
      /(\$[0-9,.]+(?:\s*(?:k|m|thousand|million|dollars))?(?:\s+[a-z]+){0,3})\s*\(\s*(?=[a-z][^)]*(?:\$|\bdollars\b))/gi,
      '$1; ',
    )
    .split(/(?<=[!?])\s+|\n+|(?<!\d)\.(?!\d)(?=\s|$)/)
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((s) =>
      s
        .split(
          /\s*;\s*|,(?!\d{3}\b)\s+(?=(?:and\s+)?(?:\$|indirect|match|[0-9]+(?:,[0-9]{3})*\s+dollars\b))/i,
        )
        .map((p) => stripUnmatchedParens(p.trim()))
        .filter(Boolean),
    );

export function parseMonetaryClaims(clause: string): Array<{ amount: number; afterText: string }> {
  const out: Array<{ amount: number; afterText: string }> = [];
  MONEY_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MONEY_RE.exec(clause)) !== null) {
    const base = Number.parseFloat((m[1] ?? m[3] ?? '').replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const suf = (m[2] ?? '').toLowerCase();
    const mult =
      suf === 'k' || suf === 'thousand' ? 1000 : suf === 'm' || suf === 'million' ? 1_000_000 : 1;
    const afterText = clause.slice(m.index + m[0].length);
    if (!UNIT_RATE_RE.test(afterText))
      out.push({ amount: Math.round(base * mult * 100) / 100, afterText });
  }
  return out;
}

export function parseIndirectRatePct(clause: string): number | null {
  INDIRECT_RATE_RE.lastIndex = 0;
  const rm = INDIRECT_RATE_RE.exec(clause);
  if (!rm) return null;
  const pct = Number.parseFloat(rm[1] ?? rm[2] ?? '');
  return Number.isFinite(pct) ? pct : null;
}

export function matchBudgetLineGroup(clause: string, lines: GrantBudgetLineItem[]) {
  const low = clause.toLowerCase();
  const tokens = new Set(tokenize(clause));
  if (tokens.size === 0) return null;
  const nonMatch = lines.filter((l) => l.kind !== 'match');
  const groups = new Map<string, GrantBudgetLineItem[]>();
  for (const l of nonMatch)
    groups.set(l.category.trim().toLowerCase(), [
      ...(groups.get(l.category.trim().toLowerCase()) ?? []),
      l,
    ]);

  let best: GrantBudgetLineItem[] | null = null;
  let bestScore = 0;
  for (const [cat, grp] of groups.entries()) {
    const score =
      (cat.length > 2 && low.includes(cat) ? 10 : 0) +
      tokenize(cat).filter((t) => tokens.has(t)).length * 3 +
      tokenize(grp.map((g) => g.label).join(' ')).filter((t) => tokens.has(t)).length;
    if (score >= 3 && score > bestScore) {
      bestScore = score;
      best = grp;
    }
  }
  if (!best) {
    const single = nonMatch.find(
      (l) => l.label.trim().length > 3 && low.includes(l.label.trim().toLowerCase()),
    );
    if (single) best = [single];
  }
  if (!best) return null;
  if (best.length > 1) {
    const narrow = best.filter(
      (l) => l.label.trim().length > 3 && low.includes(l.label.trim().toLowerCase()),
    );
    if (narrow.length === 1) best = narrow;
  }
  return {
    lines: best,
    expectedAmount: Math.round(best.reduce((s, l) => s + l.amount, 0) * 100) / 100,
  };
}
