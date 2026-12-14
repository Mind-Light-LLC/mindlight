/**
 * Phil strategize skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The proactive strategic-suggestion skill's type surface and side-effect-free
 * helpers. Per the `<skill>.io.ts` pattern this module is pure: no I/O, no
 * provider, no DB, no `any`. It declares:
 *   - the bounded strategic-outlook shapes the world model produces
 *     (`SuggestedAction`, `KeyPrediction`, `StrategicOutlook`) plus the
 *     `summarizeOutlook` shaping helper that projects a `StrategicPlan` +
 *     `predictAll` map into the bounded top-k outlook (no planning / dynamics
 *     logic; only projection + clamp),
 *   - the two injectable port interfaces the skill consumes (`CognizePort`,
 *     `CognizeSnapshotSource`, `StrategizePerceivePort`) re-exported so tests
 *     inject fakes, and the real `createCognizePort` (in `phil/lib/`) imports
 *     these from the spine,
 *   - the caps object `STRATEGIZE_CAPS` (the single edit point),
 *   - the strategic-suggestion intent predicate `matchesStrategizeIntent` (a
 *     closed keyword list plus a negative guard so a pure grant / mission verb
 *     falls through to its own skill), and
 *   - the bounded context assembly + cite-or-strip helpers the skill body and
 *     tests share: `buildStrategyContext` (id-tagged citable suggestion lines +
 *     honestly framed, non-citable prediction lines + the in-context driver
 *     index), `serializeStrategyContext`, `indexStrategyCitations`,
 *     `parseStrategizeReply`, and `stripUncitedSuggestions` (keep only a
 *     suggestion sentence whose inline `[kind:ref]` marker resolves to a live,
 *     in-context driver handle).
 *
 * The cite-or-strip marker idiom is identical to assist's: a model marks each
 * suggestion sentence with `[kind:ref]` exactly as the context lists it, and a
 * sentence survives only when its marker resolves to a live, in-context driver
 * handle. The provider-calling step stays in `strategize.ts`; everything here is
 * pure.
 *
 * Reuses the world-model planning / dynamics TYPES (imported, not re-declared)
 * and the grant_draft pure helpers (`splitSentences`, `stripEmDash`,
 * `markerToKey`, `citationKey`) via a relative import, mirroring `assist.io.ts`.
 * No cross-runtime import. No `any`. No em dashes.
 */

import {
  citationKey,
  joinSentenceSegments,
  markerToKey,
  type SentenceSegment,
  splitSentenceSegments,
  stripEmDash,
} from './grantDraft.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { WorldModelSnapshot } from '../../world-model/domain/snapshot.ts';
import type { ScoredAction, StrategicPlan } from '../../world-model/planning/mod.ts';
import type { ActionCategory } from '../../world-model/planning/mod.ts';
import type { PredictionBundle, PredictorResult } from '../../world-model/dynamics/mod.ts';
import type { PredictionDomain } from '../../world-model/dynamics/mod.ts';
import type { AssistLedgerSnippets } from './assist.io.ts';

// ─── Caps (the single edit point) ───────────────────────────────────────────

/** Bounds that keep the strategic outlook (and the answer) bounded regardless of org size. */
export const STRATEGIZE_CAPS = {
  /** Max suggested actions surfaced (top-k). `generatePlan` bounds steps to 3; this re-clamps. */
  actions: 3,
  /** Max driver citation handles attached to one suggestion line. */
  driversPerAction: 4,
  /** Max key predictions surfaced (one per domain; four domains total). */
  predictions: 4,
  /** Snippet truncation length for any context line. */
  snippetMax: 480,
  /** Defensive cap on the surviving answer length. */
  answerMax: 4000,
  /** Bound on a single action name. */
  nameMax: 160,
  /** Bound on a rationale / interpretation string. */
  rationaleMax: 480,
} as const;

// ─── Re-exported world-model types (single source; no re-declaration) ────────

export type { ActionCategory, PredictionDomain, ScoredAction, StrategicPlan };

// ─── Strategic-outlook shapes (the bounded projection the skill consumes) ────

/** Data-sufficiency band, shared by suggestions and predictions. */
export type StrategyDataSufficiency = 'insufficient' | 'minimal' | 'moderate' | 'strong';

/** Risk band of a suggested action (from `ScoredAction.riskLevel`). */
export type StrategyRiskLevel = 'low' | 'moderate' | 'high';

/** Confidence band of the overall plan (from `StrategicPlan.confidence`). */
export type StrategyConfidence = 'high' | 'moderate' | 'low';

/**
 * One suggested action, projected from a world-model `ScoredAction`, with the
 * snapshot-field citation handle(s) that drove it (closed citation
 * kinds: program / outcome / ledger). These are the SAME handles perceive
 * surfaced, so the skill's cite-or-strip resolves against the loaded context.
 */
export interface SuggestedAction {
  /** `ScoredAction.candidate.action.name` (verbatim, bounded). */
  name: string;
  /** `ScoredAction.candidate.category`. */
  category: ActionCategory;
  /** Bounded, from `ScoredAction.candidate.rationale`. */
  rationale: string;
  /** `ScoredAction.goalDelta`. */
  goalDelta: number;
  /** `ScoredAction.riskLevel`. */
  riskLevel: StrategyRiskLevel;
  /** `ScoredAction.candidate.estimatedEffort`. */
  estimatedEffort: number;
  /**
   * The snapshot fields that grounded this suggestion: the targeted program(s)
   * and / or mission-ledger / outcome rows. Bounded to
   * `STRATEGIZE_CAPS.driversPerAction`.
   */
  drivers: PhilV3Citation[];
}

/** One key prediction, projected from a world-model `PredictionBundle`. */
export interface KeyPrediction {
  /** `PredictionBundle.domain`. */
  domain: PredictionDomain;
  /** Top `PredictorResult.label`. */
  label: string;
  /** Top `PredictorResult.prediction.estimate`. */
  estimate: number;
  /** `PredictionBundle.dataSufficiency`. */
  dataSufficiency: StrategyDataSufficiency;
  /** True when `dataSufficiency === 'insufficient'` (sector priors only). */
  sectorBaseline: boolean;
  /** Bounded `PredictorResult.interpretation`. */
  interpretation: string;
}

/** The bounded strategic outlook the skill consumes. */
export interface StrategicOutlook {
  nonprofitId: string;
  /** Capped at `STRATEGIZE_CAPS.actions` (top-k). */
  suggestedActions: SuggestedAction[];
  /** One per domain, capped at `STRATEGIZE_CAPS.predictions`. */
  predictions: KeyPrediction[];
  /** Bounded `StrategicPlan.narrative`. */
  rationale: string;
  /** `StrategicPlan.confidence`. */
  confidence: StrategyConfidence;
  /** `StrategicPlan.dataSufficiency`. */
  dataSufficiency: StrategyDataSufficiency;
}

// ─── Injectable ports (re-exported so tests inject fakes) ────────────────────

/**
 * The snapshot source the cognize port reads from (the perceive seam, narrowed
 * to just the snapshot). In production this is backed by the slice-7 perceive
 * port's `loadSnapshot`; tests inject a fake returning a scripted snapshot.
 */
export interface CognizeSnapshotSource {
  loadSnapshot(nonprofitId: string): Promise<WorldModelSnapshot>;
}

/**
 * The cognize dependency the strategize skill consumes: turn a nonprofit id into
 * a bounded strategic outlook by reusing the world model. Declared here (the
 * spine-exportable file) so the real `createCognizePort` in `phil/lib/` and
 * the test fakes both implement one interface.
 */
export interface CognizePort {
  cognize(nonprofitId: string): Promise<StrategicOutlook>;
}

/**
 * What the strategize skill perceives in one pass: the snapshot PLUS the Mission
 * Ledger snippets (the citation source for ledger / outcome drivers). Mirrors
 * the assist `PerceiveSnapshot`.
 */
export interface StrategizePerceived {
  snapshot: WorldModelSnapshot;
  ledgerSnippets: AssistLedgerSnippets;
}

/** The perceive dependency the strategize skill consumes (snapshot + ledger snippets). */
export interface StrategizePerceivePort {
  perceive(nonprofitId: string): Promise<StrategizePerceived>;
}

// ─── Pure helpers: bounding ──────────────────────────────────────────────────

/** Bound a string to a max length without an ellipsis character. Pure. */
export function boundStrategyText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** Coerce a possibly non-finite number to a finite one, defaulting to 0. */
function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Resolve the snapshot-field driver citation handles for one scored action. The
 * action targets a program through its effects: an `add_entity` (grant /
 * campaign) carries the targeted `entity.programId`, and an `update_entity` on
 * the `programs` collection carries the targeted `entityId`. A driver is emitted
 * ONLY when the targeted program id is present in the loaded snapshot, so a
 * suggestion can never cite a program the perceive read did not surface. When no
 * program is targeted (or none is loaded), the mission-ledger row is the driver,
 * so a structurally grounded suggestion still carries a live handle. Pure.
 */
export function resolveActionDrivers(
  action: ScoredAction,
  snapshot: WorldModelSnapshot,
  ledgerSnippets: AssistLedgerSnippets,
): PhilV3Citation[] {
  const loadedProgramIds = new Set(
    snapshot.programs.map((p) => p.id).filter((id) => typeof id === 'string' && id.length > 0),
  );
  const targeted = new Set<string>();
  for (const effect of action.candidate.action.effects) {
    if (effect.kind === 'add_entity' && effect.collection === 'programs') {
      const id = effect.entity.id;
      if (typeof id === 'string' && loadedProgramIds.has(id)) targeted.add(id);
    } else if (effect.kind === 'add_entity') {
      const programId = (effect.entity as Record<string, unknown>).programId;
      if (typeof programId === 'string' && loadedProgramIds.has(programId)) targeted.add(programId);
    } else if (effect.kind === 'update_entity' && effect.collection === 'programs') {
      if (loadedProgramIds.has(effect.entityId)) targeted.add(effect.entityId);
    }
  }

  const drivers: PhilV3Citation[] = [];
  for (const programId of targeted) {
    drivers.push({ kind: 'program', programId });
    if (drivers.length >= STRATEGIZE_CAPS.driversPerAction) return drivers;
  }

  // Fall back to the mission-ledger driver(s) so a structurally valid suggestion
  // that targets no loaded program still carries a live citation handle.
  if (drivers.length === 0) {
    for (const line of ledgerSnippets.ledger) {
      drivers.push(line.citation);
      if (drivers.length >= STRATEGIZE_CAPS.driversPerAction) break;
    }
  }
  return drivers;
}

/**
 * Project a `StrategicPlan` + a `predictAll` map into the bounded
 * `StrategicOutlook`. PURE: it reuses the world-model output and only shapes /
 * clamps it (no planning or dynamics logic, no re-scoring). Takes the top
 * `STRATEGIZE_CAPS.actions` plan steps, projects each into a `SuggestedAction`
 * with its resolved driver handles, takes the top `PredictorResult` per
 * `PredictionBundle`, and bounds every string. Never throws.
 */
export function summarizeOutlook(
  plan: StrategicPlan,
  predictions: Map<PredictionDomain, PredictionBundle>,
  snapshot: WorldModelSnapshot,
  ledgerSnippets: AssistLedgerSnippets,
): StrategicOutlook {
  const suggestedActions: SuggestedAction[] = [];
  for (const step of plan.steps.slice(0, STRATEGIZE_CAPS.actions)) {
    const scored = step.action;
    const name = boundStrategyText(scored.candidate.action.name, STRATEGIZE_CAPS.nameMax);
    if (name.length === 0) continue;
    suggestedActions.push({
      name,
      category: scored.candidate.category,
      rationale: boundStrategyText(scored.candidate.rationale, STRATEGIZE_CAPS.rationaleMax),
      goalDelta: finiteOr(scored.goalDelta, 0),
      riskLevel: scored.riskLevel,
      estimatedEffort: Math.max(0, finiteOr(scored.candidate.estimatedEffort, 0)),
      drivers: resolveActionDrivers(scored, snapshot, ledgerSnippets),
    });
  }

  const keyPredictions: KeyPrediction[] = [];
  for (const bundle of predictions.values()) {
    if (keyPredictions.length >= STRATEGIZE_CAPS.predictions) break;
    const top: PredictorResult | undefined = bundle.predictions[0];
    if (!top) continue;
    keyPredictions.push({
      domain: bundle.domain,
      label: boundStrategyText(top.label, STRATEGIZE_CAPS.nameMax),
      estimate: finiteOr(top.prediction.estimate, 0),
      dataSufficiency: bundle.dataSufficiency,
      sectorBaseline: bundle.dataSufficiency === 'insufficient',
      interpretation: boundStrategyText(top.interpretation, STRATEGIZE_CAPS.rationaleMax),
    });
  }

  return {
    nonprofitId: snapshot.nonprofitId,
    suggestedActions,
    predictions: keyPredictions,
    rationale: boundStrategyText(plan.narrative, STRATEGIZE_CAPS.rationaleMax),
    confidence: plan.confidence,
    dataSufficiency: plan.dataSufficiency,
  };
}

// ─── Intent predicate (closed keyword list + negative guard) ─────────────────

/**
 * Strategic-suggestion phrases the routing predicate recognizes. A closed list,
 * not a catch-all (assist remains the universal fallback for general questions).
 */
const STRATEGIZE_INTENT_KEYWORDS: readonly string[] = [
  'what should i focus',
  'what should we focus',
  'what do you suggest',
  'what would you suggest',
  'what should i do next',
  'what should we do next',
  'where should we',
  'where should i',
  'recommend',
  'next step',
  'priorit',
  'how are we doing',
];

/**
 * Verbs a more-specific dedicated skill owns. When one of these is present the
 * strategize predicate stands down so a pure grant or mission phrasing routes to
 * its own skill first (the guard plus registration order keeps the first-match
 * contract deterministic). `grant` / `funding` cover grant_search; `mission` /
 * `pillar` / `aspiration` cover the mission skills.
 */
const STRATEGIZE_NEGATIVE_GUARD: readonly string[] = [
  'grant',
  'funding',
  'funder',
  'nofo',
  'rfp',
  'mission statement',
  'pillar',
  'aspiration',
  // Keep strategize off pure finance / donor ranking asks so assist (or a
  // dedicated read tool) owns "how much did we raise" / "who lapsed".
  'how much',
  'year to date',
  'ytd',
  'lapsed',
  'top donor',
  'biggest donor',
];

/**
 * True when the message reads as a strategic-suggestion intent AND does NOT also
 * contain a more-specific verb a dedicated skill owns. Pure, no I/O, mirroring
 * `matchesGrantSearchIntent`. Never throws.
 */
export function matchesStrategizeIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (STRATEGIZE_NEGATIVE_GUARD.some((verb) => lower.includes(verb))) return false;
  return STRATEGIZE_INTENT_KEYWORDS.some((phrase) => lower.includes(phrase));
}

// ─── Bounded context (id-tagged citable suggestions + honest predictions) ────

/** One citable suggestion line: bounded text plus its live driver citation handle(s). */
export interface StrategySuggestionLine {
  /** The id-tagged suggestion text (bounded). */
  text: string;
  /** The driver citation handle(s) this suggestion is grounded on (>= 1). */
  drivers: PhilV3Citation[];
}

/**
 * One prediction framing line. NON-citable: a prediction is a sector-grounded
 * estimate, not a per-row claim about the org, so it is honest framing the model
 * may restate but never cites as evidence.
 */
export interface StrategyPredictionLine {
  text: string;
  sectorBaseline: boolean;
}

/** The bounded, structured context the model rephrases from. */
export interface StrategyContext {
  /** Non-citable framing (confidence, data sufficiency, plan narrative). */
  framingLines: string[];
  /** Citable suggestion lines, each carrying its live driver handle(s). */
  suggestions: StrategySuggestionLine[];
  /** Honestly framed, non-citable prediction lines. */
  predictions: StrategyPredictionLine[];
  /** True when at least one citable suggestion (with a live driver) is present. */
  hasCitableSource: boolean;
}

/** One indexed context entry: the citation plus the suggestion text that backs it. */
export interface StrategyContextEntry {
  citation: PhilV3Citation;
  snippet: string;
}

/** Render the inline `[kind:ref]` marker for a driver citation, matching `serializeContext`. */
function driverMarker(citation: PhilV3Citation): string {
  if (citation.kind === 'ledger') return `[ledger:${citation.table}:${citation.rowId}]`;
  if (citation.kind === 'program') return `[program:${citation.programId}]`;
  if (citation.kind === 'outcome') return `[outcome:${citation.outcomeId}]`;
  // Other kinds never appear as strategize drivers (closed to program/outcome/ledger).
  return '';
}

/**
 * Collapse internal sentence-ending punctuation so the composed suggestion stays
 * ONE sentence (the inline `[kind:ref]` marker MUST ride the same sentence as the
 * load-bearing text, or `splitSentences` would split the marker onto its own
 * fragment and cite-or-strip would drop the suggestion). Pure.
 */
function flattenToClause(value: string): string {
  return value
    .replace(/[.!?]+/g, ',')
    .replace(/\s*,\s*/g, ', ')
    .replace(/(,\s*)+$/g, '')
    .trim();
}

/** Honest, present-tense phrasing for one prediction (sector baseline vs personalized). */
function predictionPhrase(prediction: KeyPrediction): string {
  const pct = Math.round(prediction.estimate * 100);
  const basis = prediction.sectorBaseline ? 'sector baseline' : 'your history plus sector data';
  const label = prediction.label.length > 0 ? prediction.label : prediction.domain;
  return `${label}: about ${pct} percent (${basis}).`;
}

/**
 * Assemble the BOUNDED strategy context from the outlook plus the perceive
 * snapshot / ledger snippets. Pure: no DB, no network. Every CITABLE suggestion
 * line carries its live driver handle(s) and an inline `[kind:ref]` marker;
 * predictions are honestly framed and non-citable; the plan narrative is
 * non-citable framing. A suggestion with NO live driver handle is dropped (it
 * cannot be grounded), so the context only ever offers groundable suggestions.
 */
export function buildStrategyContext(args: {
  outlook: StrategicOutlook;
  ledgerSnippets: AssistLedgerSnippets;
  snapshot: WorldModelSnapshot;
}): StrategyContext {
  const { outlook } = args;

  const framingLines: string[] = [];
  if (outlook.rationale.length > 0) framingLines.push(outlook.rationale);
  framingLines.push(
    `Plan confidence: ${outlook.confidence}. Data sufficiency: ${outlook.dataSufficiency}.`,
  );

  // Mission-ledger fallback drivers, used when a suggested action targets no
  // loaded program: a structurally valid suggestion still grounds on the org's
  // mission ledger. These are the SAME live handles perceive surfaced.
  const ledgerFallback: PhilV3Citation[] = args.ledgerSnippets.ledger
    .slice(0, STRATEGIZE_CAPS.driversPerAction)
    .map((line) => line.citation);

  const suggestions: StrategySuggestionLine[] = [];
  for (const action of outlook.suggestedActions) {
    const resolved = action.drivers.length > 0 ? action.drivers : ledgerFallback;
    const drivers = resolved.slice(0, STRATEGIZE_CAPS.driversPerAction);
    if (drivers.length === 0) continue; // ungroundable suggestion is dropped
    const markers = drivers
      .map(driverMarker)
      .filter((m) => m.length > 0)
      .join(' ');
    if (markers.length === 0) continue;
    // ONE sentence ending with the marker(s) before the period, so cite-or-strip
    // keeps the marker attached to the suggestion text. Internal sentence breaks in
    // the name / rationale are flattened to commas.
    const name = flattenToClause(action.name);
    const because =
      action.rationale.length > 0 ? ` because ${flattenToClause(action.rationale)}` : '';
    const text = boundStrategyText(
      `Focus on ${name}${because} ${markers}.`,
      STRATEGIZE_CAPS.snippetMax + STRATEGIZE_CAPS.nameMax,
    );
    suggestions.push({ text, drivers });
  }

  const predictions: StrategyPredictionLine[] = outlook.predictions
    .slice(0, STRATEGIZE_CAPS.predictions)
    .map((p) => ({ text: predictionPhrase(p), sectorBaseline: p.sectorBaseline }));

  const hasCitableSource = suggestions.length > 0;
  return { framingLines, suggestions, predictions, hasCitableSource };
}

/**
 * Serialize the strategy context as a compact, id-tagged block the model can
 * rephrase from. The model is told it may ONLY cite ids that appear here, exactly
 * what `stripUncitedSuggestions` then verifies. Pure.
 */
export function serializeStrategyContext(context: StrategyContext): string {
  const lines: string[] = [];
  for (const line of context.framingLines) lines.push(line);
  for (const suggestion of context.suggestions) lines.push(suggestion.text);
  for (const prediction of context.predictions) lines.push(prediction.text);
  return lines.join('\n');
}

/** Index the context's citable suggestion drivers by stable key (matching `citationKey`). */
export function indexStrategyCitations(
  context: StrategyContext,
): Map<string, StrategyContextEntry> {
  const index = new Map<string, StrategyContextEntry>();
  for (const suggestion of context.suggestions) {
    for (const driver of suggestion.drivers) {
      index.set(citationKey(driver), { citation: driver, snippet: suggestion.text });
    }
  }
  return index;
}

/**
 * Reduce one declared citation entry to its stable key. Accepts either a typed
 * citation object or a `[kind:ref]` marker string. Returns null for an
 * unrecognized shape. Pure (mirrors the assist declared-citation reducer).
 */
function declaredStrategyKey(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
    return markerToKey(inner);
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const kind = typeof obj.kind === 'string' ? obj.kind : '';
  if (kind === 'ledger' && typeof obj.rowId === 'string') return `ledger:${obj.rowId}`;
  if (kind === 'program' && typeof obj.programId === 'string') return `program:${obj.programId}`;
  if (kind === 'outcome' && typeof obj.outcomeId === 'string') return `outcome:${obj.outcomeId}`;
  return null;
}

/**
 * Parse the provider's reply into `{ content, declaredKeys }`. The model is asked
 * for JSON `{ summary, citations: [...] }`; a non-JSON or malformed reply yields
 * the raw text with an EMPTY declared-key set, so every sentence is then treated
 * as uncited and stripped. Pure; never throws.
 */
export function parseStrategizeReply(text: string): { content: string; declaredKeys: Set<string> } {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { content: '', declaredKeys: new Set() };
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      return { content: trimmed, declaredKeys: new Set() };
    }
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return { content: trimmed, declaredKeys: new Set() };
    }
    const obj = parsed as Record<string, unknown>;
    const content =
      typeof obj.summary === 'string'
        ? obj.summary
        : typeof obj.answer === 'string'
          ? obj.answer
          : '';
    const declaredKeys = new Set<string>();
    const rawCitations = Array.isArray(obj.citations) ? obj.citations : [];
    for (const raw of rawCitations) {
      const key = declaredStrategyKey(raw);
      if (key) declaredKeys.add(key);
    }
    return { content, declaredKeys };
  } catch {
    return { content: trimmed, declaredKeys: new Set() };
  }
}

/** The structured strategize answer: surviving cited text + the driver citations. */
export interface StrategyAnswer {
  text: string;
  citations: PhilV3Citation[];
}

/**
 * Cite-or-strip over the model's rephrased suggestions. Keeps a sentence ONLY
 * when its inline `[kind:ref]` marker (a) was a declared citation, (b) resolves
 * to a live driver present in the assembled context, AND (c) passes the injected
 * `resolveCitation` hook. Any other sentence is dropped as uncited. The surviving
 * citations are exactly those that back a kept sentence (never over-counts).
 * Never throws.
 */
export async function stripUncitedSuggestions(args: {
  rawContent: string;
  declaredKeys: Set<string>;
  contextIndex: Map<string, StrategyContextEntry>;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<StrategyAnswer> {
  const segments = splitSentenceSegments(stripEmDash(args.rawContent));
  const kept: SentenceSegment[] = [];
  const surviving = new Map<string, PhilV3Citation>();
  for (const segment of segments) {
    const sentence = segment.text;
    const marker = sentence.match(/\[[a-z]+:[^\]]+\]/i);
    if (!marker) continue;
    const resolvedKey = markerToKey(marker[0].slice(1, -1));
    const found = resolvedKey ? args.contextIndex.get(resolvedKey) : undefined;
    const declared = resolvedKey !== null && args.declaredKeys.has(resolvedKey);
    const live = found && declared ? await args.resolveCitation(found.citation) : false;
    if (found && declared && live) {
      surviving.set(resolvedKey as string, found.citation);
      kept.push({ text: sentence.replace(/\s*\[[a-z]+:[^\]]+\]/gi, '').trim(), gap: segment.gap });
    }
  }
  const text = joinSentenceSegments(kept).slice(0, STRATEGIZE_CAPS.answerMax);
  return { text, citations: [...surviving.values()] };
}
