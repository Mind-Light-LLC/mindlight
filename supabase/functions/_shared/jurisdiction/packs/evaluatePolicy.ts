/**
 * The policy evaluator (Edge / Deno runtime).
 *
 * `evaluatePolicy(chain, verb, payload, { asOf })` answers one question: under
 * the packs that govern this organization, may this verb run, and what must
 * the payload carry for it to run? It is pure and deterministic. Same inputs,
 * same record. That is what makes the record a decision a director can defend
 * and not an opinion a model had once.
 *
 * TIME. The clause version that decides is the one in force on `asOf`, which
 * is the date the verb is governed by (`VERB_AS_OF_BASIS`), not the date of
 * the click. A caller that passes the wrong clock is a programming error and
 * gets an exception, not a quietly wrong answer. No version in force on that
 * date is `abstain`, never `permit`: a gap in our history is not permission.
 *
 * HONESTY. Every pack in the chain must have researched the verb's dimension.
 * Law is cumulative, so a subdivision that has not looked at receipting cannot
 * be spoken for by its country's federal rules. Any `unresearched` in the
 * chain is `abstain`, naming the pack. `stale` (past `reviewBy`) still
 * evaluates, because a statute does not lapse on our review schedule, but it
 * rides on the record so the citation can say review overdue.
 *
 * COMPOSITION. Child replaces parent by clause id. A child may bind a verb the
 * parent does not, or disable one the parent does (a refusal, with authority).
 * Effects compose by strictness: refuse > abstain > require > permit.
 */

import { isTaxToken } from './entityAndTaxonomy.ts';
import { mostSpecificCode } from './packChain.ts';
import {
  VERB_AS_OF_BASIS,
  VERB_DIMENSION,
  type AsOfBasis,
  type ClauseEffect,
  type ClauseVersion,
  type DatedValue,
  type EvaluationInput,
  type GovernedVerb,
  type IsoDate,
  type JurisdictionPack,
  type PackCode,
  type PolicyDecision,
  type PolicyGap,
  type Requirement,
  type UsedClause,
} from './packTypes.ts';

export interface EvaluateOptions {
  readonly asOf: IsoDate;
  /** Must equal `VERB_AS_OF_BASIS[verb]`; the evaluator throws otherwise. */
  readonly asOfBasis: AsOfBasis;
  /** Drives `stale`. Defaults to `asOf`. */
  readonly today?: IsoDate;
}

/** The action payload the predicates and requirements read. */
export type PolicyPayload = EvaluationInput | Readonly<Record<string, unknown>>;

const STRICTNESS: Readonly<Record<ClauseEffect, number>> = Object.freeze({
  permit: 0,
  require: 1,
  abstain: 2,
  refuse: 3,
});

/** refuse > abstain > require > permit. Empty input is `abstain`: nothing spoke. */
export function composeEffects(effects: readonly ClauseEffect[]): ClauseEffect {
  if (effects.length === 0) return 'abstain';
  return effects.reduce((worst, effect) =>
    STRICTNESS[effect] > STRICTNESS[worst] ? effect : worst,
  );
}

function inForce(
  window: { effectiveFrom: IsoDate; effectiveTo: IsoDate | null },
  asOf: IsoDate,
): boolean {
  return window.effectiveFrom <= asOf && (window.effectiveTo === null || asOf < window.effectiveTo);
}

/** The published version whose `[effectiveFrom, effectiveTo)` contains asOf, or null. */
export function versionInForce(
  versions: readonly ClauseVersion[],
  asOf: IsoDate,
): ClauseVersion | null {
  return versions.find((clause) => clause.status === 'published' && inForce(clause, asOf)) ?? null;
}

/** The dated value in force at asOf, or null when the series has a gap there. */
export function valueInForce<T>(
  series: readonly DatedValue<T>[],
  asOf: IsoDate,
): DatedValue<T> | null {
  return series.find((entry) => inForce(entry, asOf)) ?? null;
}

type Collected = { readonly pack: PackCode; readonly versions: ClauseVersion[] };

/** Clauses for the verb across the chain, child replacing parent by clause id. */
function collectClauses(
  chain: readonly JurisdictionPack[],
  verb: GovernedVerb,
): { byId: Map<string, Collected>; disabledBy: PackCode | null } {
  const byId = new Map<string, Collected>();
  let disabledBy: PackCode | null = null;
  for (const pack of chain) {
    if (pack.disabledVerbs.some((entry) => entry.verb === verb)) {
      byId.clear();
      disabledBy = pack.code;
      continue;
    }
    for (const clause of pack.clauses) {
      if (clause.verb !== verb || clause.status !== 'published') continue;
      const own = byId.get(clause.clauseId);
      if (own && own.pack === pack.code) own.versions.push(clause);
      else byId.set(clause.clauseId, { pack: pack.code, versions: [clause] });
    }
    if (byId.size > 0) disabledBy = null;
  }
  return { byId, disabledBy };
}

function readStrings(payload: PolicyPayload, field: string): string[] {
  const value = payload[field];
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function requirementMet(requirement: Requirement, payload: PolicyPayload): boolean {
  switch (requirement.kind) {
    case 'disclosure_text':
      return readStrings(payload, 'disclosureTexts').includes(requirement.text);
    case 'registration_on_file':
      return readStrings(payload, 'registrationsOnFile').includes(requirement.authority);
    case 'content_field': {
      const value = payload[requirement.field];
      return value !== undefined && value !== null && String(value).trim() !== '';
    }
  }
}

/** Whether the clause's predicate applies; `PolicyGap` when the payload cannot answer it. */
function applies(
  clause: ClauseVersion,
  payload: PolicyPayload,
  asOf: IsoDate,
): boolean | PolicyGap {
  const when = clause.when;
  if (when.kind === 'always') return true;
  const dimension = clause.dimension;
  if (when.kind === 'entity_type_in') {
    const entityType = payload.entityType;
    if (typeof entityType !== 'string') {
      return { pack: null, dimension, reason: 'missing_input', detail: 'entityType' };
    }
    return when.types.includes(entityType);
  }
  if (when.kind === 'tax_status_in') {
    if (payload.taxStatuses !== undefined) {
      if (!Array.isArray(payload.taxStatuses)) {
        return { pack: null, dimension, reason: 'missing_input', detail: 'taxStatuses' };
      }
      const statuses = readStrings(payload, 'taxStatuses')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
      return statuses.some((status) => when.statuses.includes(status));
    }
    const entityType = payload.entityType;
    if (typeof entityType === 'string' && entityType.trim().length > 0) {
      return when.statuses.includes(entityType.trim());
    }
    return { pack: null, dimension, reason: 'missing_input', detail: 'taxStatuses' };
  }
  if (when.kind === 'legal_form_in') {
    const legalForm = payload.legalForm;
    if (typeof legalForm !== 'string' || legalForm.trim().length === 0) {
      return { pack: null, dimension, reason: 'missing_input', detail: 'legalForm' };
    }
    const normalized = legalForm.trim();
    if (isTaxToken(normalized)) return false;
    return when.forms.includes(normalized);
  }
  const amount = payload[when.field];
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return { pack: null, dimension, reason: 'missing_input', detail: when.field };
  }
  const threshold = valueInForce(when.threshold, asOf);
  if (!threshold) {
    return {
      pack: null,
      dimension,
      reason: 'no_version_effective_at',
      detail: `${clause.clauseId} threshold`,
    };
  }
  return amount >= threshold.value;
}

/** The verb's dimension must be researched by EVERY pack in the chain. */
function unresearchedGaps(chain: readonly JurisdictionPack[], verb: GovernedVerb): PolicyGap[] {
  const dimension = VERB_DIMENSION[verb];
  return chain
    .filter((pack) => pack.dimensions[dimension].status === 'unresearched')
    .map((pack) => ({ pack: pack.code, dimension, reason: 'unresearched' as const, detail: null }));
}

export function evaluatePolicy(
  chain: readonly JurisdictionPack[],
  verb: GovernedVerb,
  payload: PolicyPayload,
  opts: EvaluateOptions,
): PolicyDecision {
  const expectedBasis = VERB_AS_OF_BASIS[verb];
  if (opts.asOfBasis !== expectedBasis) {
    throw new Error(`${verb} is governed by ${expectedBasis}, not ${opts.asOfBasis}`);
  }
  const today = opts.today ?? opts.asOf;
  const dimension = VERB_DIMENSION[verb];
  const base = {
    verb,
    asOf: opts.asOf,
    asOfBasis: opts.asOfBasis,
    jurisdiction: mostSpecificCode(chain),
    chain: chain.map((pack) => ({ code: pack.code, version: pack.version })),
  };
  const gaps: PolicyGap[] = unresearchedGaps(chain, verb);
  const { byId, disabledBy } = collectClauses(chain, verb);
  const used: UsedClause[] = [];
  const usedVersions: ClauseVersion[] = [];
  const effects: ClauseEffect[] = [];
  const met: Requirement[] = [];
  const unmet: Requirement[] = [];

  if (gaps.length === 0 && byId.size === 0 && disabledBy === null) {
    gaps.push({ pack: base.jurisdiction, dimension, reason: 'no_clause', detail: null });
  }
  for (const [clauseId, { pack, versions }] of byId) {
    const current = versionInForce(versions, opts.asOf);
    if (!current) {
      gaps.push({ pack, dimension, reason: 'no_version_effective_at', detail: clauseId });
      continue;
    }
    const verdict = applies(current, payload, opts.asOf);
    if (verdict === false) continue;
    if (verdict !== true) {
      gaps.push({ ...verdict, pack });
      continue;
    }
    used.push({ clauseId, version: current.version, pack, effect: current.effect });
    usedVersions.push(current);
    effects.push(current.effect);
    if (current.effect === 'require') {
      for (const requirement of current.requires) {
        (requirementMet(requirement, payload) ? met : unmet).push(requirement);
      }
    }
  }
  if (disabledBy !== null) effects.push('refuse');
  if (gaps.length > 0) effects.push('abstain');
  // The chain researched the dimension, bound the verb, and no clause binds this
  // payload (an acknowledgment under the threshold). That is a permit, said by
  // the pack, not a silence.
  if (effects.length === 0) effects.push('permit');

  const verifiedDates = usedVersions.map((clause) => clause.verifiedAt).sort();
  return {
    ...base,
    decision: composeEffects(effects),
    clauses: used,
    requirementsMet: met,
    requirementsUnmet: unmet,
    gaps,
    disabledBy,
    oldestVerifiedAt: verifiedDates[0] ?? null,
    stale: usedVersions.some((clause) => clause.reviewBy < today),
  };
}

export interface Replay {
  readonly same: boolean;
  /** True when the set of clause versions that decided differs from the record. */
  readonly ruleChanged: boolean;
  readonly before: PolicyDecision;
  readonly after: PolicyDecision;
}

function clauseKey(entry: UsedClause): string {
  return `${entry.pack}:${entry.clauseId}@${entry.version}`;
}

/**
 * Re-run a recorded decision against the packs as they are now. `ruleChanged`
 * attributes a different answer to a rule change rather than to memory; `same`
 * is the decision and its requirements agreeing.
 */
export function replayDecision(
  record: PolicyDecision,
  chainNow: readonly JurisdictionPack[],
  payload: PolicyPayload,
  today?: IsoDate,
): Replay {
  const after = evaluatePolicy(chainNow, record.verb, payload, {
    asOf: record.asOf,
    asOfBasis: record.asOfBasis,
    today,
  });
  const before = new Set(record.clauses.map(clauseKey));
  const now = new Set(after.clauses.map(clauseKey));
  const ruleChanged = before.size !== now.size || [...before].some((key) => !now.has(key));
  const same =
    record.decision === after.decision &&
    JSON.stringify(record.requirementsUnmet) === JSON.stringify(after.requirementsUnmet);
  return { same, ruleChanged, before: record, after };
}
