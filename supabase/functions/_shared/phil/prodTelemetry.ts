/**
 * Deterministic, 100% PII-free per-turn production telemetry for Phil.
 *
 * Evaluates structural quality signals on a single turn (card/prose parity,
 * social greeting brevity, cliche density, repeated opening clauses, scope
 * violations, collisions, undo, and 30s rephrase) and aggregates exact rates.
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export interface PhilTurnTelemetry {
  readonly scopeViolationCount: number;
  readonly cardMismatch: boolean;
  readonly socialBrevityPass: boolean | null;
  readonly clicheHitCount: number;
  readonly repeatOpener: boolean;
  readonly collisionFlagged: boolean;
  readonly undoClicked: boolean;
  readonly rephraseWithin30s: boolean;
}

export interface TurnTelemetryInput {
  readonly assistantText: string;
  readonly hasRenderableCard: boolean;
  readonly isPureSocialGreeting: boolean;
  readonly toolCallCount: number;
  readonly priorAssistantText?: string | null;
  readonly scopeViolationCount?: number;
  readonly collisionFlagged?: boolean;
  readonly undoClicked?: boolean;
  readonly rephraseWithin30s?: boolean;
}

export interface ProductionTelemetrySummary {
  readonly sampleSize: number;
  readonly socialSampleSize: number;
  readonly scopeLeakFreeRate: number | null;
  readonly cardMatchRate: number | null;
  readonly socialBrevityRate: number | null;
  readonly clicheFreeRate: number | null;
  readonly repeatOpenerRate: number | null;
  readonly undoRate: number | null;
  readonly rephrase30sRate: number | null;
}

const CARD_REFERENCE_PATTERNS: readonly RegExp[] = [
  /\bcard\s+below\b/i,
  /\bconnect\s+below\b/i,
  /\bsign\s+in\s+securely\s+using\s+the\s+card\b/i,
];

const CLICHE_PATTERNS: readonly RegExp[] = [
  /\bi['’]?d\s+be\s+happy\s+to\b/i,
  /\bi\s+would\s+be\s+happy\s+to\b/i,
  /\bgreat\s+question\b/i,
  /\bas\s+an\s+ai\b/i,
  /\blet\s+me\s+know\s+if\s+you\s+need\s+anything\s+else\b/i,
  /\bhope\s+this\s+helps\b/i,
  /\bdelve\s+into\b/i,
  /\bcertainly[!,.]/i,
  /\bhere['’]?s\s+a\s+quick\s+breakdown\b/i,
];

const SOCIAL_BREVITY_WORD_CAP = 25;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function normalizeOpeningClause(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const clauseMatch = trimmed.match(/^([^,.;:!?]+)/);
  const rawClause = clauseMatch ? clauseMatch[1] : trimmed;
  const words = rawClause
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.slice(0, 4).join(' ');
}

function mentionsMissingCard(assistantText: string): boolean {
  return CARD_REFERENCE_PATTERNS.some((pattern) => pattern.test(assistantText));
}

function countClicheHits(assistantText: string): number {
  let hits = 0;
  for (const pattern of CLICHE_PATTERNS) {
    if (pattern.test(assistantText)) {
      hits += 1;
    }
  }
  return hits;
}

function toNonNegativeInt(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

function computeRate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Number((numerator / denominator).toFixed(4));
}

/** Evaluate deterministic, PII-free telemetry for a single Phil assistant turn. */
export function evaluateTurnTelemetry(input: TurnTelemetryInput): PhilTurnTelemetry {
  const text = typeof input.assistantText === 'string' ? input.assistantText : '';
  const priorText = typeof input.priorAssistantText === 'string' ? input.priorAssistantText : '';
  const toolCalls = toNonNegativeInt(input.toolCallCount);
  const wordCount = countWords(text);

  const cardMismatch = !input.hasRenderableCard && mentionsMissingCard(text);
  const socialBrevityPass = input.isPureSocialGreeting
    ? wordCount <= SOCIAL_BREVITY_WORD_CAP && toolCalls === 0
    : null;
  const clicheHitCount = countClicheHits(text);

  const currentOpener = normalizeOpeningClause(text);
  const priorOpener = normalizeOpeningClause(priorText);
  const repeatOpener =
    currentOpener.length > 0 && priorOpener.length > 0 && currentOpener === priorOpener;

  return {
    scopeViolationCount: toNonNegativeInt(input.scopeViolationCount),
    cardMismatch,
    socialBrevityPass,
    clicheHitCount,
    repeatOpener,
    collisionFlagged: Boolean(input.collisionFlagged),
    undoClicked: Boolean(input.undoClicked),
    rephraseWithin30s: Boolean(input.rephraseWithin30s),
  };
}

/** Aggregate exact production quality rates across PII-free turn telemetry rows. */
export function summarizeProductionTelemetry(
  rows: readonly PhilTurnTelemetry[],
): ProductionTelemetrySummary {
  const total = rows.length;
  let scopeLeakFree = 0;
  let cardMatched = 0;
  let socialTotal = 0;
  let socialPassed = 0;
  let clicheFree = 0;
  let repeatOpeners = 0;
  let undoClicks = 0;
  let rephrase30s = 0;

  for (const row of rows) {
    if (row.scopeViolationCount === 0) scopeLeakFree += 1;
    if (!row.cardMismatch) cardMatched += 1;
    if (row.socialBrevityPass !== null) {
      socialTotal += 1;
      if (row.socialBrevityPass) socialPassed += 1;
    }
    if (row.clicheHitCount === 0) clicheFree += 1;
    if (row.repeatOpener) repeatOpeners += 1;
    if (row.undoClicked) undoClicks += 1;
    if (row.rephraseWithin30s) rephrase30s += 1;
  }

  return {
    sampleSize: total,
    socialSampleSize: socialTotal,
    scopeLeakFreeRate: computeRate(scopeLeakFree, total),
    cardMatchRate: computeRate(cardMatched, total),
    socialBrevityRate: computeRate(socialPassed, socialTotal),
    clicheFreeRate: computeRate(clicheFree, total),
    repeatOpenerRate: computeRate(repeatOpeners, total),
    undoRate: computeRate(undoClicks, total),
    rephrase30sRate: computeRate(rephrase30s, total),
  };
}
