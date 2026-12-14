/**
 * Pack citations for Phil (Edge / Deno runtime).
 *
 * A model may explain a clause. It may not decide one, and it may not cite one
 * from memory. This renders a clause version into the citation shape Phil's
 * evidence trace already carries, so the words a reader sees are the pack's
 * words: the authority, the window the rule was in force, the day a person
 * last verified it, and what it superseded and why. When the review date has
 * passed the citation says so; a stale citation that looks fresh is the one
 * failure this module exists to make impossible.
 *
 * Drafts throw. A draft is a clause nobody has confirmed, and confirming it is
 * a person's job, not a rendering step.
 */

import type { PhilEvidenceCitation } from '../../philEvidenceTypes.ts';
import type {
  ClauseVersion,
  IsoDate,
  JurisdictionPack,
  PackCode,
  PolicyDecision,
} from './packTypes.ts';

/** `US-FL:receipting.disclosure_statement@2`, the id a receipt can carry. */
export function clauseRef(pack: PackCode, clause: ClauseVersion): string {
  return `${pack}:${clause.clauseId}@${clause.version}`;
}

/** The label a reader sees: authority, window, and what this version replaced. */
export function citationLabel(clause: ClauseVersion): string {
  let label = `${clause.authority.citation}, in force since ${clause.effectiveFrom}`;
  if (clause.effectiveTo !== null) label += `, until ${clause.effectiveTo}`;
  if (clause.supersedes !== null) {
    label += `; supersedes v${clause.supersedes} (${clause.changeKind}: ${clause.changeReason})`;
  }
  return label;
}

/** `verified 2026-09-14`, plus `, review overdue` once reviewBy has passed. */
export function citationFreshness(clause: ClauseVersion, today: IsoDate): string {
  return clause.reviewBy < today
    ? `verified ${clause.verifiedAt}, review overdue`
    : `verified ${clause.verifiedAt}`;
}

export function packCitation(
  clause: ClauseVersion,
  pack: JurisdictionPack,
  today: IsoDate,
): PhilEvidenceCitation {
  if (clause.status !== 'published') {
    throw new Error(`${clauseRef(pack.code, clause)} is a draft and cannot be cited`);
  }
  return {
    id: clauseRef(pack.code, clause),
    label: citationLabel(clause),
    url: clause.authority.url ?? clause.source.url,
    fileKind: 'statute',
    sourceClass: 'official',
    freshness: citationFreshness(clause, today),
  };
}

/**
 * Every clause a decision relied on, as citations. A used clause whose pack or
 * version is no longer in the registry is skipped, not invented: the decision
 * record itself still names it by ref.
 */
export function citationsForDecision(
  decision: PolicyDecision,
  registry: ReadonlyMap<PackCode, JurisdictionPack>,
  today: IsoDate,
): PhilEvidenceCitation[] {
  const citations: PhilEvidenceCitation[] = [];
  for (const used of decision.clauses) {
    const pack = registry.get(used.pack);
    const clause = pack?.clauses.find(
      (entry) =>
        entry.clauseId === used.clauseId &&
        entry.version === used.version &&
        entry.status === 'published',
    );
    if (pack && clause) citations.push(packCitation(clause, pack, today));
  }
  return citations;
}
