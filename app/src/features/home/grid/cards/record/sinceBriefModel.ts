/**
 * Pure attribution, discipline color, team-impact, and Phil summary builders for
 * Home's "Since you last looked" (`since`) card. Filters out raw runtime turn/memory
 * telemetry so Executive Directors only see real workspace record changes and drafts.
 */
import type { OrgActivityRow } from '@api';
import type { FeedSplitSegment } from '@features/widgets';
import { workspaceAccent } from '@styles/tokens';

export interface SinceDiscipline {
  readonly key: string;
  readonly label: string;
  readonly color: string;
}

export interface SinceActorAttribution {
  readonly actorName: string;
  readonly avatarUrl: string | null;
  readonly actorRole: string | null;
  readonly agentName: string | null;
  readonly isAgent: boolean;
}

const DISCIPLINES = {
  grants: { key: 'grants', label: 'Grants', color: workspaceAccent.grants },
  donors: { key: 'donors', label: 'Donors', color: workspaceAccent.donors },
  finances: { key: 'finances', label: 'Finances', color: workspaceAccent.financials },
  volunteers: { key: 'volunteers', label: 'Volunteers', color: workspaceAccent.volunteers },
  events: { key: 'events', label: 'Events', color: workspaceAccent.events },
  campaigns: { key: 'campaigns', label: 'Campaigns', color: workspaceAccent.campaigns },
  programs: { key: 'programs', label: 'Programs', color: workspaceAccent.programs },
  team: { key: 'team', label: 'Team', color: workspaceAccent.team },
  workspace: { key: 'workspace', label: 'Workspace', color: workspaceAccent.home },
} as const satisfies Record<string, SinceDiscipline>;

/** Drops internal chat-turn and memory-capture audit rows that do not mutate the org record. */
export function isInternalTelemetryActivity(row: OrgActivityRow): boolean {
  const combined = `${row.actionName ?? ''} ${row.targetType ?? ''} ${row.capabilityKey ?? ''}`
    .trim()
    .toLowerCase();
  if (!combined) return false;
  return (
    /(?:^|[._:\s-])v\d+[._:\s-]turn(?:\b|$)/.test(combined) ||
    /memory[._:\s-]turn[._:\s-]capture/.test(combined) ||
    /phil[._:\s-]memory[._:\s-]entries/.test(combined) ||
    /^(?:session\.heartbeat|auth\.token_refresh)$/.test(combined)
  );
}

/** Canonical Mind Light discipline label and accent color for an activity row. */
export function disciplineForActivity(
  raw: OrgActivityRow | undefined,
  fallbackTitle = '',
): SinceDiscipline {
  const text =
    `${raw?.targetType ?? ''} ${raw?.actionName ?? ''} ${raw?.capabilityKey ?? ''} ${fallbackTitle}`.toLowerCase();
  if (/(grant|funder|application|obligation|deadline|loi)/.test(text)) return DISCIPLINES.grants;
  if (/(campaign)/.test(text)) return DISCIPLINES.campaigns;
  if (/(donor|gift|donation|pledge|receipt|thank|steward)/.test(text)) return DISCIPLINES.donors;
  if (/(invoice|bill|charge|bank|expense|budget|fund|payout|financial)/.test(text)) {
    return DISCIPLINES.finances;
  }
  if (/(volunteer|shift)/.test(text)) return DISCIPLINES.volunteers;
  if (/(event|ticket|rsvp|auction)/.test(text)) return DISCIPLINES.events;
  if (/(program|beneficiar|enroll|attend|intake)/.test(text)) return DISCIPLINES.programs;
  if (/(team|member|role)/.test(text)) return DISCIPLINES.team;
  return DISCIPLINES.workspace;
}

function detectAgentName(row: OrgActivityRow): string | null {
  const kind = (row.actorKind ?? '').toLowerCase();
  const sig = `${row.actionName ?? ''} ${row.capabilityKey ?? ''} ${kind}`.toLowerCase();
  if (kind.includes('scout') || sig.includes('scout')) return 'Scout';
  if (/imessage|sms|channel_turn|by_text/.test(sig)) return 'Phil SMS';
  if (
    row.isAgent ||
    !row.actor ||
    row.source === 'governance' ||
    Boolean(row.capabilityKey) ||
    /^phil[.:/_-]/i.test(row.actionName ?? '') ||
    kind.includes('phil')
  ) {
    return 'Phil';
  }
  return null;
}

/** Resolves who acted (staff, volunteer, board, or autonomous agent) and which agent assisted. */
export function actorAndAgentForRow(row: OrgActivityRow): SinceActorAttribution {
  const humanName = row.actor?.fullName?.trim() || null;
  const agent = detectAgentName(row);
  if (humanName) {
    return {
      actorName: humanName,
      avatarUrl: row.actor?.avatarUrl ?? null,
      actorRole: row.actor?.role ?? null,
      agentName: row.isAgent ? (agent ?? 'Phil') : agent,
      isAgent: false,
    };
  }
  if (row.actor && !row.isAgent) {
    return {
      actorName: 'Teammate',
      avatarUrl: row.actor.avatarUrl ?? null,
      actorRole: row.actor.role ?? null,
      agentName: agent,
      isAgent: false,
    };
  }
  const autonomousName = agent ?? 'Phil';
  return {
    actorName: autonomousName,
    avatarUrl: null,
    actorRole: 'Agent',
    agentName: null,
    isAgent: true,
  };
}

function formatDetailAmount(row: OrgActivityRow): string | null {
  const rawAmt = row.details?.amount;
  if (typeof rawAmt !== 'number' || !Number.isFinite(rawAmt) || rawAmt <= 0) return null;
  return `$${Math.round(rawAmt).toLocaleString('en-US')}`;
}

/** Grounded 1-line explanation of how an activity affected the team or record. */
export function teamImpactForRow(row: OrgActivityRow, discipline: SinceDiscipline): string {
  const status = (row.status ?? '').toLowerCase();
  if (status === 'pending' || status === 'needs_approval' || status === 'staged') {
    return 'Waiting for Executive Director review and sign-off';
  }
  const amount = formatDetailAmount(row);
  const named =
    typeof row.details?.name === 'string' && row.details.name.trim()
      ? row.details.name.trim()
      : typeof row.details?.title === 'string' && row.details.title.trim()
        ? row.details.title.trim()
        : null;

  switch (discipline.key) {
    case 'grants':
      return /draft/i.test(row.actionName ?? '')
        ? 'Draft ready on Grants for team review'
        : 'Updates Grants pipeline for leadership';
    case 'donors':
      return amount
        ? `Records ${amount} on Donors for stewardship`
        : 'Updates giving record and donor stewardship';
    case 'finances':
      return 'Updates Finance balances and board figures';
    case 'volunteers':
      return 'Updates volunteer shift coverage for the team';
    case 'events':
      return 'Updates event capacity and guest tracking';
    case 'campaigns':
      return named ? `Updates ${named} campaign progress` : 'Updates campaign progress';
    case 'programs':
      return named ? `Updates ${named} program record` : 'Updates program roster and deliverables';
    case 'team':
      return 'Updates workspace roles for the team';
    default:
      return 'Recorded on the shared organization ledger';
  }
}

/** Proportional discipline segments for Card C's 6px split bar. */
export function buildSinceSplit(
  rows: readonly { disciplineKey: string; disciplineLabel: string; disciplineColor: string }[],
): FeedSplitSegment[] {
  const byKey = new Map<string, FeedSplitSegment>();
  for (const row of rows) {
    const existing = byKey.get(row.disciplineKey);
    if (existing) {
      byKey.set(row.disciplineKey, { ...existing, count: existing.count + 1 });
    } else {
      byKey.set(row.disciplineKey, {
        key: row.disciplineKey,
        label: row.disciplineLabel,
        count: 1,
        color: row.disciplineColor,
      });
    }
  }
  return [...byKey.values()];
}

function joinLabels(labels: readonly string[]): string {
  if (labels.length === 0) return 'your workspace';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, 2).join(', ')}, and ${labels.length - 2} more`;
}

/** Deterministic 1-sentence Phil summary for Card C, grounded strictly in verified counts. */
export function buildSincePhilBrief(
  rows: readonly { actorName: string; isAgent: boolean; status?: string | null }[],
  split: readonly FeedSplitSegment[],
  pendingApprovalsCount = 0,
): string {
  if (rows.length === 0) return 'Nothing changed on the record since your last visit.';
  const total = rows.length;
  const word = total === 1 ? 'update' : 'updates';
  const areas = joinLabels(split.map((s) => s.label));
  const pendingRows = rows.filter((r) => {
    const st = (r.status ?? '').toLowerCase();
    return st === 'pending' || st === 'needs_approval' || st === 'staged';
  }).length;
  const waiting = Math.max(pendingApprovalsCount, pendingRows);

  const humans = [...new Set(rows.filter((r) => !r.isAgent).map((r) => r.actorName))];
  const hasAgent = rows.some((r) => r.isAgent);
  const whoClause =
    humans.length === 1 && hasAgent
      ? ` by ${humans[0]} and Phil`
      : humans.length === 1
        ? ` by ${humans[0]}`
        : humans.length > 1
          ? ` by ${humans.length} teammates${hasAgent ? ' with Phil' : ''}`
          : ' by Phil';

  if (waiting > 0) {
    const draftWord = waiting === 1 ? '1 item awaits' : `${waiting} items await`;
    return `${total} ${word}${whoClause} across ${areas} · ${draftWord} your sign-off.`;
  }
  return `${total} ${word}${whoClause} across ${areas}.`;
}
