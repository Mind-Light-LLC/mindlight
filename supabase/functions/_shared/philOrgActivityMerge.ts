/**
 * Row mapping and page merge for the org activity feed.
 * Kept out of philOrgActivityFeed.ts so that file stays under the Edge line cap.
 */
import type {
  ActorMaps,
  AuditRowRaw,
  GovRowRaw,
  OrgActivityActor,
  OrgActivityCursor,
  OrgActivityListResult,
  OrgActivityRow,
  TeamViewRow,
  WorkItemJoinRow,
} from './philOrgActivityFeed.ts';

export function actorFromTeamRow(
  row: TeamViewRow | undefined,
  profileId: string | null,
): OrgActivityActor | null {
  if (row) {
    return {
      profileId: row.profile_id ?? profileId,
      teamMemberId: row.id ?? null,
      fullName: row.full_name ?? null,
      avatarUrl: row.avatar_url ?? null,
      role: row.role ?? null,
    };
  }
  if (!profileId) return null;
  // Departed member: id survives, profile no longer in the team view.
  return { profileId, teamMemberId: null, fullName: null, avatarUrl: null, role: null };
}

export function mapGovernanceRow(
  raw: GovRowRaw,
  actors: ActorMaps,
  workItems: Map<string, WorkItemJoinRow>,
): OrgActivityRow {
  const teamRow =
    (raw.actor_team_member_id ? actors.byTeamMemberId.get(raw.actor_team_member_id) : undefined) ??
    (raw.actor_id ? actors.byProfileId.get(raw.actor_id) : undefined);
  const linked =
    raw.target_type === 'phil_work_items' && raw.target_id
      ? workItems.get(raw.target_id)
      : undefined;
  return {
    id: raw.id,
    source: 'governance',
    occurredAt: raw.created_at,
    actionName: raw.action_name,
    targetType: raw.target_type ?? null,
    targetId: raw.target_id ?? null,
    status: linked?.status ?? null,
    capabilityKey: linked?.capability_key ?? null,
    actor: actorFromTeamRow(teamRow, raw.actor_id),
    isAgent: false,
  };
}

export function mapAuditRow(raw: AuditRowRaw, actors: ActorMaps): OrgActivityRow {
  const teamRow = raw.user_id ? actors.byProfileId.get(raw.user_id) : undefined;
  return {
    id: raw.id,
    source: 'audit',
    occurredAt: raw.created_at,
    actionName: raw.action,
    targetType: null,
    targetId: null,
    status: raw.status ?? null,
    capabilityKey: null,
    actor: actorFromTeamRow(teamRow, raw.user_id),
    isAgent: raw.action.startsWith('phil.') && raw.user_id === null,
  };
}

/** Newer-first comparison with id-desc tiebreak for identical timestamps. */
function isNewer(
  a: { occurredAt: string; id: string },
  b: { occurredAt: string; id: string },
): boolean {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt > b.occurredAt;
  return a.id > b.id;
}

export interface MergeInput {
  governance: { row: OrgActivityRow; includable: boolean }[];
  audit: OrgActivityRow[];
  /** OPTIONAL third source. Absent behaves exactly as before the Trail existed. */
  trail?: OrgActivityRow[];
  limit: number;
  previousCursor: OrgActivityCursor | null;
  governanceFetchLimit: number;
  auditFetchLimit: number;
  trailFetchLimit?: number;
}

/**
 * Two-pointer merge by occurredAt desc with per-source keyset cursors.
 * Filter-dropped governance rows (pendingOnly mismatches) are consumed without
 * being emitted, so their timestamps still advance the cursor and pagination
 * never stalls. `nextCursor` is null only when both sources are exhausted.
 */
export function mergeActivityPages(input: MergeInput): OrgActivityListResult {
  const rows: OrgActivityRow[] = [];
  const trailRows = input.trail ?? [];
  let ig = 0;
  let ia = 0;
  let io = 0;

  while (rows.length < input.limit) {
    // Consume filter-dropped governance rows eagerly.
    while (ig < input.governance.length && !input.governance[ig].includable) ig += 1;
    const g = ig < input.governance.length ? input.governance[ig].row : null;
    const a = ia < input.audit.length ? input.audit[ia] : null;
    const o = io < trailRows.length ? trailRows[io] : null;
    if (!g && !a && !o) break;
    // Pick the newest head across the three sources. Ties break the same way
    // isNewer already breaks them, by id, so ordering stays total and stable.
    let pick: 'g' | 'a' | 'o' | null = null;
    let best: OrgActivityRow | null = null;
    if (g) {
      pick = 'g';
      best = g;
    }
    if (a && (!best || isNewer(a, best))) {
      pick = 'a';
      best = a;
    }
    if (o && (!best || isNewer(o, best))) {
      pick = 'o';
      best = o;
    }
    if (!best || !pick) break;
    rows.push(best);
    if (pick === 'g') ig += 1;
    else if (pick === 'a') ia += 1;
    else io += 1;
  }

  const lastGov = ig > 0 ? input.governance[ig - 1].row : null;
  const lastAudit = ia > 0 ? input.audit[ia - 1] : null;
  const lastTrail = io > 0 ? trailRows[io - 1] : null;
  // A fetch limit of 0 means the source was deliberately not queried (e.g. the
  // audit source under pendingOnly), so it is exhausted by definition.
  const govExhausted =
    input.governanceFetchLimit === 0 ||
    (input.governance.length < input.governanceFetchLimit && ig === input.governance.length);
  const auditExhausted =
    input.auditFetchLimit === 0 ||
    (input.audit.length < input.auditFetchLimit && ia === input.audit.length);
  // A caller that never passes `trail` has a fetch limit of 0 and is exhausted
  // by definition, which is what keeps pre-Trail behaviour identical.
  const trailFetchLimit = input.trailFetchLimit ?? 0;
  const trailExhausted =
    trailFetchLimit === 0 || (trailRows.length < trailFetchLimit && io === trailRows.length);

  const nextCursor: OrgActivityCursor | null =
    govExhausted && auditExhausted && trailExhausted
      ? null
      : {
          g: lastGov?.occurredAt ?? input.previousCursor?.g ?? null,
          a: lastAudit?.occurredAt ?? input.previousCursor?.a ?? null,
          o: lastTrail?.occurredAt ?? input.previousCursor?.o ?? null,
        };

  return { rows, nextCursor };
}
