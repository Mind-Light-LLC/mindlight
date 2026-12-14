/**
 * Map an audit row to an EntityChip deep link (pattern from
 * `src/features/team/utils/teamSystemEvents.ts`). Labels are generic
 * descriptors, never payload text, so no PII can enter a chip. Chips navigate
 * via the host's `setActiveTab` callback; the target tab comes from the chip
 * kind.
 */
import type { EntityChip, EntityKind } from '@features/team';
import type { OrgActivityRow } from '@api';

/** Governance target_type to chip kind + label. */
const GOVERNANCE_TARGET_CHIPS: Record<string, { kind: EntityKind; label: string }> = {
  phil_work_items: { kind: 'task', label: 'Work item' },
};

/** Audit action (exact or prefix) to chip kind + label. */
const AUDIT_ACTION_CHIPS: Array<{ prefix: string; kind: EntityKind; label: string }> = [
  { prefix: 'grant', kind: 'grant', label: 'Grant application' },
  { prefix: 'phil.v3.grant_', kind: 'grant', label: 'Grant application' },
  { prefix: 'mission', kind: 'nonprofit', label: 'Organization mission' },
  { prefix: 'phil.v3.mission_', kind: 'nonprofit', label: 'Organization mission' },
  { prefix: 'program-', kind: 'program', label: 'Program' },
  { prefix: 'donor-', kind: 'donation', label: 'Donor record' },
  { prefix: 'member-task-assign', kind: 'task', label: 'Team task' },
];

/** Which workspace tab a chip kind opens (host `setActiveTab` target). */
export const CHIP_KIND_TAB: Partial<Record<EntityKind, string>> = {
  grant: 'grants',
  program: 'programs',
  donation: 'donors',
  campaign: 'campaigns',
  event: 'events',
  task: 'home',
  member: 'team',
  nonprofit: 'home',
};

/** Resolve a chip for the row, or null when there is nothing to point at. */
export function resolveAuditEntityChip(row: OrgActivityRow): EntityChip | null {
  if (row.source === 'governance') {
    if (!row.targetType || !row.targetId) return null;
    const mapped = GOVERNANCE_TARGET_CHIPS[row.targetType];
    if (!mapped) return null;
    return { kind: mapped.kind, label: mapped.label, id: row.targetId };
  }
  for (const candidate of AUDIT_ACTION_CHIPS) {
    if (row.actionName.startsWith(candidate.prefix)) {
      return { kind: candidate.kind, label: candidate.label };
    }
  }
  return null;
}
