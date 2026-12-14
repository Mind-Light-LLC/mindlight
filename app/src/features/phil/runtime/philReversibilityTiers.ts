import {
  PHIL_CAPABILITY_INDEX,
  PHIL_SKILL_CATALOG,
  PHIL_SURFACE_WRITES,
} from './philManifest.generated';

/**
 * Reversibility tiers, as declared truth.
 *
 * What Phil may do to this organization's records falls into four tiers, and
 * every tier is DERIVED from the generated Phil manifest rather than typed
 * here, so the table a person reads in Settings cannot drift from the surface
 * the runtime actually offers. The pin lives in the test beside this file: it
 * asserts the ledger set by name, so a new money or PII verb that appears in
 * the manifest without being classified fails the build instead of quietly
 * rendering as a draft.
 *
 *   read    Free. Phil reads the workspace; nothing changes. Every read
 *           capability and every read_only skill.
 *   draft   Staged for review. Phil writes a proposal (a card, a work item, a
 *           staged commit) that a person approves or discards; the record is
 *           untouched until then. Surface writes at level `approve` or `confirm`
 *           whose object is not money or personal data.
 *   ledger  Money and personal data. The same staged path, but the approver
 *           must be a NAMED human with authority over finances or donors, and
 *           the row that finally moves is a ledger row: an expense category, a
 *           grant allocation, an awarded grant, a payroll split, a donor record.
 *   never   Phil cannot do this at all. Surface writes at level `none`: the
 *           person does it in the product (billing, roles, deletions).
 *
 * Structural, so it tracks the manifest: money is any write whose surface is
 * the finance workspace, plus the grant money verbs; personal data is any write
 * on the donors workspace. Nothing is enforced here. Enforcement is the
 * autonomy level in Settings > Team (read per turn by the runner) and the
 * server-side approval spine; this module only says what is true about it.
 */

export type PhilReversibilityTier = 'read' | 'draft' | 'ledger' | 'never';

export interface PhilReversibilityEntry {
  /** The action id as the manifest keys it (`expense_categorize`, `team-invite`). */
  id: string;
  /** Plain-language name, derived from the id. */
  label: string;
  tier: PhilReversibilityTier;
  /** The workspace surface the write belongs to; null for reads. */
  surface: string | null;
  /** The manifest governance level for writes; null for reads. */
  level: string | null;
  /** For `never`, the honest sentence the manifest gives; else null. */
  reason: string | null;
}

/** Surfaces whose writes touch money (the finance workspace and its sections). */
const MONEY_SURFACE_PREFIX = 'financials';
/** Surfaces whose writes touch personal data (the donor directory). */
const PII_SURFACE_PREFIX = 'donors';
/**
 * Grant verbs that move or decide money without living on the finance surface:
 * recording an award, allocating it, deciding an outcome. These are the ledger
 * rows the operating loop turns on (docs/engineering/PHIL_STATE_EVAL.md).
 */
const GRANT_MONEY_VERBS: readonly string[] = [
  'record_awarded_grant',
  'propose_grant_allocation',
  'grant_outcome',
];

function humanize(id: string): string {
  return id
    .replace(/^sid-/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

function surfaceRoot(surface: string): string {
  return surface.split(':')[0] ?? surface;
}

/** Classify one surface write by its manifest level and surface. */
export function tierForWrite(id: string, level: string, surface: string): PhilReversibilityTier {
  if (level === 'none') return 'never';
  const root = surfaceRoot(surface);
  if (root === MONEY_SURFACE_PREFIX || root === PII_SURFACE_PREFIX) return 'ledger';
  if (GRANT_MONEY_VERBS.includes(id)) return 'ledger';
  return 'draft';
}

/** Every declared action with its tier, reads first, then writes in manifest order. */
export function buildPhilReversibilityTable(): PhilReversibilityEntry[] {
  const reads: PhilReversibilityEntry[] = [];
  const seen = new Set<string>();
  for (const cap of PHIL_CAPABILITY_INDEX) {
    if (cap.access !== 'read' || cap.scope !== 'workspace' || seen.has(cap.name)) continue;
    seen.add(cap.name);
    reads.push({
      id: cap.name,
      label: cap.label || humanize(cap.name),
      tier: 'read',
      surface: null,
      level: null,
      reason: null,
    });
  }
  for (const skill of PHIL_SKILL_CATALOG) {
    if (skill.approvalClass !== 'read_only' || seen.has(skill.name)) continue;
    seen.add(skill.name);
    reads.push({
      id: skill.name,
      label: skill.label || humanize(skill.name),
      tier: 'read',
      surface: null,
      level: null,
      reason: null,
    });
  }
  const writes: PhilReversibilityEntry[] = Object.entries(PHIL_SURFACE_WRITES).map(
    ([id, write]) => ({
      id,
      label: humanize(id),
      tier: tierForWrite(id, write.level, write.surface),
      surface: write.surface,
      level: write.level,
      reason: write.reason,
    }),
  );
  return [...reads, ...writes];
}

/** The ids in one tier, sorted, for the pin test and the summary line. */
export function idsInTier(
  table: readonly PhilReversibilityEntry[],
  tier: PhilReversibilityTier,
): string[] {
  return table
    .filter((entry) => entry.tier === tier)
    .map((entry) => entry.id)
    .sort();
}

export const PHIL_REVERSIBILITY_TIER_COPY: Record<
  PhilReversibilityTier,
  { title: string; sentence: string }
> = {
  read: {
    title: 'Reads, free',
    sentence: 'Phil reads the workspace to answer. Nothing changes.',
  },
  draft: {
    title: 'Drafts, staged for review',
    sentence:
      'Phil writes a proposal you approve or discard. The record is untouched until you do.',
  },
  ledger: {
    title: 'Money and people, named approver',
    sentence:
      'The same staged path, and the approver must be a named person with authority over ' +
      'finances or donors. The row that moves is a ledger row.',
  },
  never: {
    title: 'Never Phil',
    sentence: 'A person does these in the product. Phil can point you there and no more.',
  },
};
