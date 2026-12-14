/**
 * Content and verified-arithmetic grounding for cited figures.
 *
 * A citation marker proves that a source was FETCHED this turn. It says nothing
 * about whether the sentence carrying it is supported by that source: a model
 * can write "$1,000,000 [chunk:x]" against a chunk that says $24,262,837 and
 * cite-or-strip keeps it, because the key resolves. This module turns "cited"
 * into "supported" for numeric tokens: every figure in a cited sentence must
 * either appear in the text the citation licenses or derive arithmetically
 * (sum, difference, percentage, or ratio) from figures in the cited sources.
 *
 * Scope applies to citation kinds whose retrieval snippet IS the evidence the
 * model read (`CONTENT_GROUNDED_KINDS`). Row-kind citations carry a label as
 * their snippet while figures live in the tool payload. Pure; never throws.
 */

import { isAblated } from '../ablation.ts';

/** Citation kinds whose snippet is the evidence text the model read. */
export const CONTENT_GROUNDED_KINDS: ReadonlySet<string> = new Set([
  'chunk',
  'assertion',
  'ledger',
  'aggregate',
]);

/** One numeric claim in a sentence, with the tolerance its written precision implies. */
export interface Figure {
  /** The token as written, for telemetry and messages. */
  raw: string;
  value: number;
  /** Half a unit of the last written digit, after any scale word. */
  tolerance: number;
}

export interface UnsupportedFiguresOptions {
  /** Allow verified arithmetic (sum, difference, percentage, ratio) over source figures. */
  readonly allowDerived?: boolean;
  /** Additional snippet text from other citations resolved in the same turn. */
  readonly turnSourceText?: string;
}

interface ParsedToken extends Figure {
  readonly isPercent: boolean;
  readonly isYear: boolean;
  readonly isPageLocator: boolean;
}

const SCALE: Readonly<Record<string, number>> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mm: 1e6,
  mn: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

const FIGURE_RE =
  /(?<![\w\-/])(?<!\d[.:])(\$)?\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|k|thousand|mm|mn|m|million|bn|b|billion)?(?![\w\-/])(?![.:]\d)/gi;

const EPS = 1e-9;
const MAX_MATH_POOL = 80;

function parseToken(
  match: RegExpMatchArray,
  text: string,
  requireWeight: boolean,
): ParsedToken | null {
  const [raw, dollar, numeral, suffixRaw] = match;
  const digits = numeral.replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(digits)) return null;
  const suffix = (suffixRaw ?? '').toLowerCase();
  const isPercent = suffix === '%';
  const scale = !isPercent && suffix ? (SCALE[suffix] ?? 1) : 1;
  if (requireWeight && !dollar && !isPercent && !suffix && digits.replace('.', '').length < 2) {
    return null;
  }
  const value = Number(digits) * scale;
  if (!Number.isFinite(value)) return null;
  const decimals = digits.includes('.') ? digits.length - digits.indexOf('.') - 1 : 0;
  const unit = Math.pow(10, -decimals) * scale;
  const isYear =
    !dollar &&
    !isPercent &&
    !suffix &&
    !numeral.includes(',') &&
    /^\d{4}$/.test(digits) &&
    value >= 1900 &&
    value <= 2100;
  const prefix = text.slice(Math.max(0, (match.index ?? 0) - 10), match.index ?? 0);
  const isPageLocator = /\b(?:page|p\.)\s*$/i.test(prefix);
  return { raw: raw.trim(), value, tolerance: unit / 2, isPercent, isYear, isPageLocator };
}

function scanTokens(text: string, requireWeight: boolean): ParsedToken[] {
  const out: ParsedToken[] = [];
  for (const match of text.matchAll(FIGURE_RE)) {
    const tok = parseToken(match, text, requireWeight);
    if (tok) out.push(tok);
  }
  return out;
}

/** The figures a cited sentence claims. Weightless tokens (single bare digits) are excluded. */
export function extractFigures(sentence: string): Figure[] {
  return scanTokens(sentence, true).map(({ raw, value, tolerance }) => ({ raw, value, tolerance }));
}

/** Every numeric value a source text contains, at any weight, for matching against. */
export function sourceValues(text: string): number[] {
  return scanTokens(text, false).map((t) => t.value);
}

function within(candidate: number, fig: Figure): boolean {
  return Number.isFinite(candidate) && Math.abs(candidate - fig.value) <= fig.tolerance + EPS;
}

/**
 * True when `figure` derives via sum (`a + b`), difference (`a - b` / `|a - b|`),
 * percentage (`(a / b) * 100` or margin `(|a - b| / b) * 100`), or ratio (`a / b`)
 * from `values` within `figure.tolerance`. Pure; bounded; never throws.
 */
export function isArithmeticallyGrounded(
  figure: Figure,
  values: readonly number[],
  options?: { readonly isPercent?: boolean; readonly percentValues?: readonly number[] },
): boolean {
  const isPct = options?.isPercent ?? figure.raw.endsWith('%');
  const pool = values.slice(0, MAX_MATH_POOL);
  if (isPct) {
    const pcts = (options?.percentValues ?? []).slice(0, MAX_MATH_POOL);
    for (let i = 0; i < pcts.length; i += 1) {
      const p = pcts[i];
      if (p > 0 && p <= 100 && within(100 - p, figure)) return true;
      for (let j = i + 1; j < pcts.length; j += 1) {
        if (within(p + pcts[j], figure) || within(Math.abs(p - pcts[j]), figure)) return true;
      }
    }
    for (let i = 0; i < pool.length; i += 1) {
      for (let j = 0; j < pool.length; j += 1) {
        if (i === j || pool[j] === 0) continue;
        const a = pool[i];
        const b = pool[j];
        if (within((a / b) * 100, figure)) return true;
        if (a > 0 && b > 0 && Math.max(a, b) / Math.min(a, b) <= 100) {
          if (within((Math.abs(a - b) / b) * 100, figure)) return true;
        }
      }
    }
    return false;
  }
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = 0; j < pool.length; j += 1) {
      if (i === j) continue;
      const a = pool[i];
      const b = pool[j];
      if (within(a + b, figure) || within(a - b, figure) || within(Math.abs(a - b), figure)) {
        return true;
      }
      if (b !== 0 && within(a / b, figure)) return true;
    }
  }
  return false;
}

function subsetSums(nums: readonly number[]): number[] {
  const capped = nums.slice(0, 6);
  const sums: number[] = [];
  const totalMasks = 1 << capped.length;
  for (let mask = 3; mask < totalMasks; mask += 1) {
    if ((mask & (mask - 1)) === 0) continue;
    let sum = 0;
    for (let bit = 0; bit < capped.length; bit += 1) {
      if ((mask & (1 << bit)) !== 0) sum += capped[bit];
    }
    sums.push(sum);
  }
  return sums;
}

/**
 * The figures in `sentence` that no value or verified arithmetic derivation in
 * `sourceText` (plus optional `turnSourceText`) supports within tolerance.
 */
export function unsupportedFigures(
  sentence: string,
  sourceText: string,
  options?: UnsupportedFiguresOptions,
): Figure[] {
  if (isAblated('claim_grounding')) return [];
  const claimed = scanTokens(sentence, true);
  if (claimed.length === 0) return [];
  const allowDerived = options?.allowDerived !== false;
  const combinedSource =
    allowDerived && options?.turnSourceText
      ? `${sourceText}\n${options.turnSourceText}`
      : sourceText;
  const srcTokens = scanTokens(combinedSource, false);
  const directPool = srcTokens.map((t) => t.value);
  const mathPool = srcTokens.filter((t) => !t.isYear && !t.isPageLocator).map((t) => t.value);
  const yearPool = srcTokens.filter((t) => t.isYear).map((t) => t.value);
  const pctPool = srcTokens.filter((t) => t.isPercent).map((t) => t.value);

  const sentenceMathGrounded = claimed
    .filter((f) => !f.isYear && !f.isPercent && directPool.some((v) => within(v, f)))
    .map((f) => f.value);
  const multiSums = allowDerived ? subsetSums(sentenceMathGrounded) : [];
  const extendedMathPool = multiSums.length > 0 ? [...mathPool, ...multiSums] : mathPool;
  const pctCue = /\bpercent(?:age)?\b/i.test(sentence);

  return claimed
    .filter((fig) => {
      if (directPool.some((v) => within(v, fig))) return false;
      if (!allowDerived) return true;
      if (fig.isYear) return !multiSums.some((s) => within(s, fig));
      if (!fig.isPercent && multiSums.some((s) => within(s, fig))) return false;
      const checkPct = fig.isPercent || pctCue;
      if (
        isArithmeticallyGrounded(fig, extendedMathPool, {
          isPercent: checkPct,
          percentValues: pctPool,
        })
      ) {
        return false;
      }
      if (
        !fig.isPercent &&
        pctCue &&
        isArithmeticallyGrounded(fig, extendedMathPool, { isPercent: false })
      ) {
        return false;
      }
      for (let i = 0; i < yearPool.length; i += 1) {
        for (let j = i + 1; j < yearPool.length; j += 1) {
          if (!fig.isPercent && within(Math.abs(yearPool[i] - yearPool[j]), fig)) return false;
        }
      }
      return true;
    })
    .map(({ raw, value, tolerance }) => ({ raw, value, tolerance }));
}
