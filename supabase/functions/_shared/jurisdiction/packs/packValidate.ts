/**
 * Pack validation (Edge / Deno runtime).
 *
 * The evaluator trusts a pack's shape; this is where the shape is earned. Every
 * rule here is a rule about honesty rather than syntax: a covered dimension has
 * to carry the proof that somebody checked it, a new clause version has to say
 * what it replaced and why, and two versions of one clause cannot both claim to
 * be the law on the same day. A pack that fails here never reaches the
 * evaluator, so the evaluator never has to wonder.
 *
 * `definePack` is the factory data packs use. It validates, throws on the first
 * pack that lies about itself, and freezes the record so a consumer cannot
 * mutate shared registry state, mirroring `jurisdiction()` next door.
 */

import {
  GOVERNED_VERBS,
  PACK_DIMENSIONS,
  isIsoDate,
  type ClauseVersion,
  type DatedValue,
  type JurisdictionPack,
  type PackDimension,
} from './packTypes.ts';

const CODE = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const CLAUSE_ID = /^[a-zA-Z]+\.[a-z][a-z0-9_]*$/;

export interface PackValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

/** [from, to) windows overlap when each starts before the other ends. */
function windowsOverlap(
  a: { effectiveFrom: string; effectiveTo: string | null },
  b: { effectiveFrom: string; effectiveTo: string | null },
): boolean {
  const aEnd = a.effectiveTo ?? '9999-12-31';
  const bEnd = b.effectiveTo ?? '9999-12-31';
  return a.effectiveFrom < bEnd && b.effectiveFrom < aEnd;
}

function checkWindow(
  label: string,
  window: { effectiveFrom: string; effectiveTo: string | null },
  errors: string[],
): void {
  if (!isIsoDate(window.effectiveFrom)) errors.push(`${label}: effectiveFrom is not an ISO date`);
  if (window.effectiveTo !== null) {
    if (!isIsoDate(window.effectiveTo)) errors.push(`${label}: effectiveTo is not an ISO date`);
    else if (window.effectiveTo <= window.effectiveFrom) {
      errors.push(`${label}: effectiveTo must be after effectiveFrom`);
    }
  }
}

function checkSeries(
  label: string,
  series: readonly DatedValue<unknown>[],
  errors: string[],
): void {
  if (series.length === 0) errors.push(`${label}: threshold series is empty`);
  series.forEach((entry, index) => {
    checkWindow(`${label}[${index}]`, entry, errors);
    for (let j = index + 1; j < series.length; j += 1) {
      if (windowsOverlap(entry, series[j])) {
        errors.push(`${label}: threshold windows ${index} and ${j} overlap`);
      }
    }
  });
}

function checkDimensions(pack: JurisdictionPack, errors: string[]): void {
  for (const dimension of PACK_DIMENSIONS) {
    const coverage = pack.dimensions[dimension];
    if (!coverage) {
      errors.push(`dimension ${dimension}: missing; say unresearched rather than nothing`);
      continue;
    }
    if (coverage.status === 'unresearched') continue;
    if (!coverage.authority || coverage.authority.length === 0) {
      errors.push(`dimension ${dimension}: ${coverage.status} without an authority`);
    }
    if (!isIsoDate(coverage.verifiedAt)) errors.push(`dimension ${dimension}: verifiedAt missing`);
    if (!coverage.verifiedBy?.trim()) errors.push(`dimension ${dimension}: verifiedBy missing`);
    if (coverage.status === 'covered' && !isIsoDate(coverage.reviewBy)) {
      errors.push(`dimension ${dimension}: covered without a reviewBy date`);
    } else if (coverage.status === 'covered' && coverage.reviewBy <= coverage.verifiedAt) {
      errors.push(
        `dimension ${dimension}: reviewBy ${coverage.reviewBy} is not after verifiedAt ${coverage.verifiedAt}`,
      );
    }
  }
}

function checkPublishedClause(
  pack: JurisdictionPack,
  clause: ClauseVersion,
  label: string,
  errors: string[],
): void {
  const coverage = pack.dimensions[clause.dimension];
  if (!coverage || coverage.status === 'unresearched') {
    errors.push(`${label}: published in dimension ${clause.dimension} the pack has not researched`);
  }
  checkWindow(label, clause, errors);
  if (!isIsoDate(clause.verifiedAt)) errors.push(`${label}: verifiedAt missing`);
  if (!clause.verifiedBy?.trim())
    errors.push(`${label}: verifiedBy missing; a person confirms a clause`);
  if (!isIsoDate(clause.reviewBy)) errors.push(`${label}: reviewBy missing`);
  else if (isIsoDate(clause.verifiedAt) && clause.reviewBy <= clause.verifiedAt) {
    // A review date is a plan for the future. The US-FL pack shipped with
    // reviewBy 2026-08-01 against verifiedAt 2026-09-14, so every Florida
    // citation read "review overdue" from the day it was published; nobody
    // chose that, and a date already past at verification cannot be a plan.
    errors.push(
      `${label}: reviewBy ${clause.reviewBy} is not after verifiedAt ${clause.verifiedAt}`,
    );
  }
  if (!isIsoDate(clause.source?.retrievedAt)) errors.push(`${label}: source.retrievedAt missing`);
  if (!clause.source?.quotedText?.trim()) errors.push(`${label}: source.quotedText is empty`);
  if (!clause.authority?.citation?.trim()) errors.push(`${label}: authority.citation is empty`);
  if (clause.supersedes !== null) {
    if (!clause.changeReason?.trim())
      errors.push(`${label}: supersedes v${clause.supersedes} without a changeReason`);
    if (!clause.changeKind)
      errors.push(`${label}: supersedes v${clause.supersedes} without a changeKind`);
    if (clause.supersedes >= clause.version) {
      errors.push(`${label}: supersedes v${clause.supersedes}, which is not an earlier version`);
    }
  }
  if (clause.when.kind === 'amount_at_least')
    checkSeries(`${label}.when`, clause.when.threshold, errors);
  if (pack.disabledVerbs.some((entry) => entry.verb === clause.verb)) {
    errors.push(`${label}: binds verb ${clause.verb} that this pack also disables`);
  }
}

function checkClauseChains(pack: JurisdictionPack, errors: string[]): void {
  const byId = new Map<string, ClauseVersion[]>();
  for (const clause of pack.clauses) {
    if (clause.status !== 'published') continue;
    const list = byId.get(clause.clauseId) ?? [];
    list.push(clause);
    byId.set(clause.clauseId, list);
  }
  for (const [clauseId, versions] of byId) {
    const sorted = [...versions].sort((a, b) => a.version - b.version);
    sorted.forEach((clause, index) => {
      const label = `${clauseId}@${clause.version}`;
      if (clause.supersedes !== null && !sorted.some((v) => v.version === clause.supersedes)) {
        errors.push(`${label}: supersedes v${clause.supersedes}, which is not published`);
      }
      const later = sorted[index + 1];
      if (later && clause.effectiveTo === null) {
        errors.push(`${label}: still open (effectiveTo null) while v${later.version} exists`);
      }
      for (let j = index + 1; j < sorted.length; j += 1) {
        if (windowsOverlap(clause, sorted[j])) {
          errors.push(`${label}: effective window overlaps v${sorted[j].version}`);
        }
      }
    });
  }
}

/** Every honesty rule a pack must satisfy before the evaluator may read it. */
export function validatePack(pack: JurisdictionPack): PackValidation {
  const errors: string[] = [];
  if (!CODE.test(pack.code)) errors.push(`code ${pack.code}: not an ISO 3166 code`);
  if (pack.parent === null) {
    if (pack.code.includes('-'))
      errors.push(`code ${pack.code}: a subdivision pack needs a parent`);
  } else if (pack.parent !== pack.code.split('-')[0]) {
    errors.push(`code ${pack.code}: parent must be ${pack.code.split('-')[0]}, got ${pack.parent}`);
  }
  if (!SEMVER.test(pack.version)) errors.push(`version ${pack.version}: not semver`);
  if (!pack.name?.trim()) errors.push('name is empty');
  if (pack.subdivisionPattern !== null) {
    try {
      new RegExp(pack.subdivisionPattern);
    } catch {
      errors.push(`subdivisionPattern ${pack.subdivisionPattern}: not a valid regex`);
    }
  }
  checkDimensions(pack, errors);

  const seen = new Set<string>();
  for (const clause of pack.clauses) {
    const label = `${clause.clauseId}@${clause.version}`;
    if (!CLAUSE_ID.test(clause.clauseId))
      errors.push(`${label}: clauseId is not <dimension>.<snake_case>`);
    if (clause.clauseId.split('.')[0] !== clause.dimension) {
      errors.push(`${label}: clauseId prefix must equal dimension ${clause.dimension}`);
    }
    if (!Number.isInteger(clause.version) || clause.version < 1)
      errors.push(`${label}: version must be a positive integer`);
    if (seen.has(label)) errors.push(`${label}: duplicate version`);
    seen.add(label);
    if (!GOVERNED_VERBS.includes(clause.verb)) errors.push(`${label}: unknown verb ${clause.verb}`);
    if (clause.status === 'published') checkPublishedClause(pack, clause, label, errors);
  }
  checkClauseChains(pack, errors);
  for (const disabled of pack.disabledVerbs) {
    if (!disabled.reason?.trim() || !disabled.authority?.citation?.trim()) {
      errors.push(`disabledVerbs.${disabled.verb}: needs a reason and an authority`);
    }
  }
  return { ok: errors.length === 0, errors };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

/** Validate, throw on the first dishonest pack, freeze. The factory data packs use. */
export function definePack(pack: JurisdictionPack): JurisdictionPack {
  const result = validatePack(pack);
  if (!result.ok) {
    throw new Error(`jurisdiction pack ${pack.code} is invalid:\n  ${result.errors.join('\n  ')}`);
  }
  return deepFreeze(pack);
}

/** Every published clause of one pack for one dimension, for surfaces that list obligations. */
export function publishedClauses(
  pack: JurisdictionPack,
  dimension?: PackDimension,
): ClauseVersion[] {
  return pack.clauses.filter(
    (clause) =>
      clause.status === 'published' && (dimension === undefined || clause.dimension === dimension),
  );
}
